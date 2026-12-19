"""Target only the tagged, separate Windows projection popup on this desktop."""
import ctypes as c
from ctypes import wintypes as w
import re
import sys
import time


def set_projection(tag, action):
    if (sys.platform != 'win32' or not isinstance(tag, str)
            or not re.fullmatch('[0-9a-f]{32}', tag) or action not in ('open', 'enter', 'exit', 'move')):
        return False
    u = c.WinDLL('user32', use_last_error=True)
    u.MonitorFromWindow.argtypes = [w.HWND, w.DWORD]
    u.MonitorFromWindow.restype = w.HANDLE
    u.SetThreadDpiAwarenessContext.restype = w.HANDLE
    previous = u.SetThreadDpiAwarenessContext(c.c_void_p(-4))
    try:
        return _apply(u, tag, action)
    finally:
        if previous:
            u.SetThreadDpiAwarenessContext(w.HANDLE(previous))


def _apply(u, tag, action):
    # Require two different top-level browser windows from the same process.
    desk_title = '光崽 · 控制台 ' + tag
    stage_title = '光崽 · 展示屏 ' + tag
    windows = {}

    def title(hwnd):
        text = c.create_unicode_buffer(512)
        u.GetWindowTextW(w.HWND(hwnd), text, len(text))
        return text.value

    @c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def collect(hwnd, _):
        if not u.IsWindowVisible(w.HWND(hwnd)):
            return True
        text = title(hwnd)
        for prefix in (desk_title, stage_title):
            if not text.startswith(prefix):
                continue
            cls = c.create_unicode_buffer(128)
            u.GetClassNameW(w.HWND(hwnd), cls, len(cls))
            if cls.value != 'Chrome_WidgetWin_1':
                continue
            pid = w.DWORD()
            u.GetWindowThreadProcessId(w.HWND(hwnd), c.byref(pid))
            windows[prefix] = hwnd, pid.value
        return True

    for _ in range(16):
        windows.clear()
        u.EnumWindows(collect, 0)
        if len(windows) == 2:
            break
        time.sleep(.04)
    if len(windows) != 2:
        return False
    desk, owner = windows[desk_title]
    popup, pid = windows[stage_title]
    if not owner or owner != pid or desk == popup:
        return False
    hwnd = w.HWND(popup)
    screens = {}

    @c.WINFUNCTYPE(w.BOOL, w.HANDLE, w.HDC, c.POINTER(w.RECT), w.LPARAM)
    def monitor(handle, dc, rect, data):
        r = rect.contents
        screens[handle] = (r.left, r.top, r.right-r.left, r.bottom-r.top)
        return True

    u.EnumDisplayMonitors(None, None, monitor, 0)
    host = u.MonitorFromWindow(desk, 2)
    current = u.MonitorFromWindow(popup, 2)
    if current not in screens:
        return False
    other = [m for m in screens if m != host]
    target = current
    if action in ('open', 'move') and current == host and other:
        target = min(other, key=lambda m: screens[m][2] * screens[m][3])
    if action == 'move' and not other:
        return False

    def matches():
        return title(popup).startswith(stage_title) and title(desk).startswith(desk_title)

    def fullscreen():
        r = w.RECT()
        if not u.GetWindowRect(hwnd, c.byref(r)):
            return False
        return (r.left, r.top, r.right-r.left, r.bottom-r.top) in screens.values()

    def toggle():
        # F11 is addressed to this HWND only, never the active desktop or keyboard.
        return (matches() and u.PostMessageW(hwnd, 0x100, 0x7A, 0x570001)
                and u.PostMessageW(hwnd, 0x101, 0x7A, 0xC0570001))

    if target != current:
        if fullscreen():
            if not toggle():
                return False
            for _ in range(25):
                time.sleep(.04)
                if not fullscreen():
                    break
            if fullscreen():
                return False
        x, y, width, height = screens[target]
        if not matches() or not u.SetWindowPos(hwnd, None, x, y, min(960, width-16),
                                               min(600, height-16), 0x0014):
            return False
        time.sleep(.12)
        if u.MonitorFromWindow(popup, 2) != target:
            return False
    desired = action != 'exit'
    if fullscreen() != desired and not toggle():
        return False
    for _ in range(20):
        time.sleep(.04)
        if fullscreen() == desired:
            return True
    return False

