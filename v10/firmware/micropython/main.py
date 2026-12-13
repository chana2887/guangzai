"""Guangzai alternative for a classic ESP32 that already runs MicroPython.
Copy this one file as main.py. UART0/USB console, 115200 baud.
"""
BOOT = "GZK1,0,BOOT"
LEFT_US, CENTRE_US, RIGHT_US = 1300, 1500, 1700


class Controller:
    def __init__(self):
        self.raw = self.zone = "N"
        self.target = "C"
        self.armed = False
        self.stable = self.clear = self.settle = self.report = self.slew = 0
        self.seq = self.key_seq = 0
        self.pulse = CENTRE_US
        self.keys = [False] * 3
        self.down = [False] * 3
        self.age = [0] * 3

    def step(self, dt, left, right, keys, emit):
        # Elapsed milliseconds come from ticks_diff, so the clock may wrap.
        dt = max(0, min(1000, dt))
        for i in range(3):
            if keys[i] != self.keys[i]:
                self.keys[i] = keys[i]
                self.age[i] = 0
            else:
                self.age[i] = min(35, self.age[i] + dt)
            if self.age[i] >= 35 and self.down[i] != self.keys[i]:
                self.down[i] = self.keys[i]
                if self.down[i]:
                    self.key_seq = (self.key_seq + 1) & 0xffffffff
                    emit("GZK1,%d,%s" % (self.key_seq, "LCR"[i]))

        sample = ("B" if right else "L") if left else ("R" if right else "N")
        self.clear = min(140, self.clear + dt) if sample == self.raw == "N" else 0
        self.settle = min(650, self.settle + dt)
        self.stable = min(80, self.stable + dt) if self.raw == sample else 0
        self.raw = sample
        old = self.zone
        if self.stable >= 80:
            self.zone = sample
        if self.zone == "B":
            self.armed = False
        if self.zone == "N" and self.clear >= 140 and self.settle >= 650:
            self.armed = True
        moved = self.armed and self.zone in ("L", "R") and sample == self.zone
        if moved:
            self.target = self.zone
            self.seq = (self.seq + 1) & 0xffffffff
            self.armed = False
            self.settle = 0
        self.report += dt
        if moved or old != self.zone or self.report >= 200:
            emit("GZ1,%d,%s,%s" % (self.seq, self.zone, self.target))
            self.report = 0
        self.slew = min(20, self.slew + dt)
        target = LEFT_US if self.target == "L" else RIGHT_US if self.target == "R" else CENTRE_US
        if self.slew >= 20 and self.pulse != target:
            self.pulse += max(-20, min(20, target - self.pulse))
            self.slew = 0
        return self.pulse


def run():
    from machine import Pin, PWM
    from time import ticks_diff, ticks_ms, sleep_ms
    pins = [Pin(n, Pin.IN, Pin.PULL_UP) for n in (32, 33, 25, 26, 27)]
    control = Controller()
    pulse = control.pulse
    servo = PWM(Pin(18), freq=50, duty_ns=pulse * 1000)
    try:
        print(BOOT)
        last = ticks_ms()
        while True:
            now = ticks_ms()
            dt = ticks_diff(now, last)
            last = now
            a, b, l, c, r = [not pin.value() for pin in pins]
            value = control.step(dt, a, b, (l, c, r), print)
            if value != pulse:
                servo.duty_ns(value * 1000)
                pulse = value
            sleep_ms(5)
    finally:
        servo.deinit()


if __name__ == "__main__":
    run()
