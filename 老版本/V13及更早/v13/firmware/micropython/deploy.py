"""Transfer the bundled controller to a classic ESP32 with MicroPython over USB."""
import argparse
from importlib.util import find_spec
from pathlib import Path
import re
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
# mpremote runs this short program in RAM. Check the board in the same session
# as the write. Do not start the controller during transfer.
REMOTE = """
import os, sys, machine
def gz_install(payload):
    board = os.uname().machine
    if (sys.implementation.name != 'micropython' or sys.platform != 'esp32'
            or board.split()[-1].upper() != 'ESP32'):
        raise RuntimeError('Need classic ESP32 MicroPython')
    print('GZ_BOARD', board)
    if payload is None:
        print('GZ_CHECK_OK')
        return
    compile(payload.decode(), 'main.py', 'exec')
    def same(name):
        with open(name, 'rb') as f:
            return f.read(len(payload)+1) == payload
    active = '/main.py'
    stage = '/gz-stage.tmp'
    entries = os.listdir('/')
    if 'gz-stage.tmp' in entries:
        raise RuntimeError('Inspect existing /gz-stage.tmp before retry')
    prior = 'main.py' in entries
    if prior and same(active):
        print('GZ_UNCHANGED')
        return
    backup = None
    if prior:
        for n in range(100):
            name = 'gz-backup-%02d.py' % n
            if name not in entries:
                backup = '/' + name
                break
        if not backup:
            raise RuntimeError('No free backup slot')
    try:
        with open(stage, 'wb') as f:
            if f.write(payload) != len(payload):
                raise OSError('Incomplete upload')
        if not same(stage):
            raise OSError('Verification failed')
        if prior:
            os.rename(active, backup)
            print('GZ_BACKUP', backup)
        try:
            os.rename(stage, active)
            if not same(active):
                raise OSError('Readback mismatch')
        except Exception:
            if 'main.py' in os.listdir('/'):
                os.remove(active)
            if prior:
                os.rename(backup, active)
            raise
    finally:
        if 'gz-stage.tmp' in os.listdir('/'):
            os.remove(stage)
    print('GZ_INSTALLED', len(payload))
gz_install(GZ_PAYLOAD)
"""


def device_code(data):
    return REMOTE.replace("gz_install(GZ_PAYLOAD)", "gz_install(" + repr(data) + ")")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--port", help="COM7 or /dev/ttyUSB0")
    cli.add_argument("--check", action="store_true", help="identify the board without changing files")
    args = cli.parse_args()
    if find_spec("mpremote") is None:
        sys.exit('请先安装传输工具。运行 "' + sys.executable + '" -m pip install mpremote')
    print("仅支持已安装 MicroPython 的经典 ESP32。请关闭串口监视器和光崽服务，断开舵机电源。")
    print("连接会中断板上运行的程序。请核对 USB 端口，别选蓝牙串口。")
    port = args.port or input("输入实际串口号（例如 COM7），直接回车取消 > ").strip()
    if not re.fullmatch(r"COM[1-9][0-9]*|/dev/(?:ttyUSB|ttyACM)[0-9]+|/dev/cu\.[\w.-]+", port, re.I):
        sys.exit("未提供有效串口，未连接。")
    data = None
    if not args.check:
        data = (HERE / "main.py").read_bytes()
        compile(data, "main.py", "exec")
        print("将传输到", port, "并把原 main.py 留在板上作备份。")
        if input("输入 ESP32 确认，直接回车取消 > ").strip() != "ESP32":
            sys.exit("已取消，未连接。")
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "gz_install.py"
        path.write_bytes(device_code(data).encode("utf-8"))
        try:
            result = subprocess.run([sys.executable, "-m", "mpremote", "connect", port, "run", str(path)],
                                    capture_output=True, timeout=45)
        except subprocess.TimeoutExpired:
            sys.exit("传输超时。请重新连接并查看板上 main.py、gz-backup 和 gz-stage.tmp，再决定是否重试。")
    output = result.stdout.decode("utf-8", "replace")
    print(output, end="")
    for line in output.splitlines():
        if line.startswith("GZ_BACKUP "):
            print("板上原程序备份路径", line.split()[-1])
    marks = ("GZ_CHECK_OK",) if args.check else ("GZ_INSTALLED " + str(len(data)), "GZ_UNCHANGED")
    if result.returncode or not any(line in marks for line in output.splitlines()):
        print(result.stderr.decode("utf-8", "replace"))
        sys.exit("未能确认成功。检查串口号、板型、MicroPython 版本和板上文件。")
    if args.check:
        print("板型检查通过，未改文件。")
    else:
        print("main.py 已核对。保持舵机断电，按一次 EN / RESET，再用此串口启动互动版。")


if __name__ == "__main__":
    main()
