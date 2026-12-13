# 小白狐投影与 ESP32 联调

## 识别两块板

照片中的蓝板印有 HDMI TO LVDS 和 LVDS OUTPUT，已能显示电脑画面。保留其 HDMI 输入、屏线和原配供电。画面由电脑或树莓派持续输出。不要把播放文件或 ESP32 程序写进这块屏幕驱动板。

下表只适用于假定的经典 ESP32 Dev Module（例如 ESP32-WROOM-32 开发板）。照片没有给出这块板的型号。实际拿到后核对芯片、引脚丝印及模块规格。S3、C3、STM32 等需单独适配。两个数字红外输入只能判断左右区域，无法测量眼球注视点。

## 接线

先断电，再按开发板上的 GPIO 号核对。最小测试只接一块 ESP32 和 USB 数据线，先验证按键。可分阶段增加红外和舵机。

| 用途 | ESP32 引脚 | 默认接法 |
| --- | --- | --- |
| 左、中、右三键 | GPIO25、26、27 | 常开按钮各接对应 GPIO 与 GND，内部上拉 |
| 左、右红外 | GPIO32、33 | 数字信号 DO，低电平触发，仅接 3.3 V 兼容信号 |
| 位置舵机 | GPIO18 | 50 Hz PWM 信号，先空载试方向和行程 |
| 主机串口 | 开发板 USB | 数据线接播放主机，115200，8N1 |

开发板由 USB 单路供电。显示器电源不得接到 ESP32 或舵机。舵机用符合其额定电压和电流的独立电源，信号地与 ESP32 共地，避免从开发板 3V3 取电。未确认红外输出电平前不要直连。连续旋转舵机不适用本例的位置控制。

## 任选一种控制程序

**Arduino IDE** 安装 Espressif 的 esp32 3.x 开发板包，打开 `firmware/guangzai_ir/guangzai_ir.ino`，并保持同目录的 gesture.h。确认实际为经典 ESP32 后，选择 ESP32 Dev Module 和插拔 USB 时对应的串口。备份板上需要的程序后，点「验证」，成功再「上传」。接收程序和串口监视器不能同时占用串口。

**PlatformIO** 与上面使用同一份源码。进入 firmware，运行 `pio run -e esp32dev` 只编译。也可双击 firmware  目录的「编译固件.bat」。确认实际端口并备份后，可运行 `pio run -e esp32dev -t upload --upload-port COM7`。COM7 仅为示例。上传请使用 IDE 或上面的上传命令，由工具处理引导和分区。

**MicroPython 传输工具** 适用于已装 MicroPython、带 PWM.duty_ns 接口的经典 ESP32。若还没有装 MicroPython，可以走上面的 Arduino 路线。只有确认芯片和闪存容量后，才适合按照 [MicroPython 经典 ESP32 官方页面](https://micropython.org/download/ESP32_GENERIC/) 选择基础固件。基础固件刷写可能清空板上原有数据。这里的传输工具只负责应用脚本。

1. 关闭串口监视器和互动服务。断开舵机电源，接 USB 数据线。确认插拔时变化的端口，以下以 COM7 为例。连接会打断板上当前程序。
2. 在本版本目录下运行以下两条命令。第一条安装串口和传输依赖，第二条只检查板型和 PWM 接口。Windows 使用 py 启动器时，可将 python 换成 py -3。

```shell
python -m pip install mpremote pyserial
python firmware/micropython/deploy.py --port COM7 --check
```

3. 双击 **firmware/传输到ESP32.bat**，输入实际串口，核对后按提示确认。也可运行 `python firmware/micropython/deploy.py --port COM7`。在同一次连接中，工具检查板型、在板端编译脚本、写临时文件并读回。校验通过后才把旧 main.py 改名备份，再换上新脚本并再次读回。文件相同会跳过。若识别出其他芯片或不支持的接口会停止。
4. 看到成功提示后，保持舵机断电，按 EN / RESET 启动。启动后用同一端口联调。仅在需要恢复原程序时，先用 `mpremote connect COM7 fs ls` 核对文件。若备份名为 gz-backup-00.py，可用 `mpremote connect COM7 fs cp :gz-backup-00.py saved-main.py` 先保存到电脑的空目录，再用 `mpremote connect COM7 fs cp saved-main.py :main.py` 恢复并复位。按实际备份名替换。
5. 串口断开或意外掉电时，先检查板上 main.py、gz-backup 和 gz-stage.tmp。已有临时文件会让工具暂停写入，避免覆盖上次中断时留下的文件。需要保留的文件应先复制到电脑。

## 开始联调

回到包含 server.py 的版本目录，关闭占用该端口的监视器，安装 pyserial 并指定实际串口。使用安装了 pyserial 的同一个 Python 解释器。

```shell
python -m pip install pyserial
python server.py --hdmi --serial COM7
```

树莓派使用系统的 python3-serial 或在虚拟环境安装 pyserial，按实际端口运行 `bash kiosk.sh --serial /dev/ttyUSB0`。不指定串口且未设置 GUANGZAI_SERIAL 时运行模拟模式。

1. 在控制台点「设备」。应能看到串口状态，按中键开菜单，左右移动，中键确定。按住不应连跳。
2. 传感器无遮挡启动，等约一秒。只遮挡左侧时，狐狸向观众左侧转头，转台向左缓动。完全移开后等一秒再试右侧。两侧同时触发保持上次目标。若画面文字反了，先调画面校准。只有舵机方向相反时，互换程序中的左右目标值。
3. 先单独验证舵机，不装屏测试。初值为 1500 微秒，左右暂定 1300 与 1700 微秒，每 20 毫秒最多变化 20 微秒。根据舵机和机构实际行程校准，留出线缆活动余量。出现堵转或抖动应停机检查。
4. 每约 200 毫秒发送一行 `GZ1,序号,区域,目标`。区域为 N/L/R/B，目标为 C/L/R。稳定 80 毫秒后判断，动作间隔至少 650 毫秒，须先清空约 140 毫秒。双侧同时触发后要先撤开。启动标识为 `GZK1,0,BOOT`，按键事件例如 `GZK1,1,C`。按键消抖 35 毫秒。主机忽略重复的按键序号，超过 1.5 秒没有心跳会显示断连。

## 交付时的验证范围

主机接口、模拟传感器、按键序号、记忆、动画资源和校准已做自动测试。Arduino 源码通过本机 Xtensa C++ 前端语法检查。Windows 启动完整工具链时返回错误 623，包内未附烧录镜像。MicroPython 逻辑和安装程序的备份、读回校验、异常恢复已通过主机模拟测试。没有接入实体板执行传输。还需在实际主机、控制板和转台上完成屏幕、按键及机械运动验收。

参考 [Espressif 开发板说明](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html) · [MicroPython ESP32](https://docs.micropython.org/en/latest/esp32/quickref.html) · [mpremote](https://docs.micropython.org/en/latest/reference/mpremote.html) · [树莓派显示输出](https://www.raspberrypi.com/documentation/computers/getting-started.html)
