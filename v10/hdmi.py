"""Launch a dedicated local projection window on the smaller extended display."""
import os
import subprocess
import sys
import webbrowser
from pathlib import Path


def pick_screen(screens):
    # The primary monitor starts at (0,0). A secondary can be left of it.
    candidates = [s for s in screens if s[:2] != (0, 0)]
    return min(candidates, key=lambda s: s[2] * s[3]) if candidates else None


def monitors():
    if sys.platform != "win32":
        return []
    import ctypes
    from ctypes import wintypes as w
    user = ctypes.windll.user32
    user.SetProcessDPIAware()
    screens = []
    enum = ctypes.WINFUNCTYPE(w.BOOL, w.HANDLE, w.HDC, ctypes.POINTER(w.RECT), w.LPARAM)

    @enum
    def collect(handle, dc, bounds, data):
        rect = bounds.contents
        screens.append((rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top))
        return True

    user.EnumDisplayMonitors(None, None, collect, 0)
    return screens


def browser():
    for relative in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
        for location in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            if os.environ.get(location):
                exe = Path(os.environ[location]) / relative
                if exe.is_file():
                    return exe
    return None


def command(exe, profile, url, screen):
    args = [str(exe), "--user-data-dir=" + str(profile.resolve()), "--no-first-run",
            "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required"]
    if screen:
        x, y, width, height = screen
        args += [f"--window-position={x},{y}", f"--window-size={width},{height}"]
    if exe.name.lower() == "msedge.exe":
        args.append("--edge-kiosk-type=fullscreen")
    return args + ["--kiosk", url]


def launch(port, folder):
    console = f"http://127.0.0.1:{port}/"
    projection = console + "?projection=1"
    print("HDMI:", projection, "| Win+Shift+Arrow: move | Alt+F4: close", flush=True)
    try:
        screen = pick_screen(monitors())
        exe = browser()
        if screen:
            webbrowser.open(console)
        if exe:
            profile = folder / "projection-browser"
            profile.mkdir(parents=True, exist_ok=True)
            subprocess.Popen(command(exe, profile, projection, screen))
            return
    except OSError as error:
        print("Kiosk:", error, flush=True)
    print("Manual full screen: F11", flush=True)
    webbrowser.open(projection)
