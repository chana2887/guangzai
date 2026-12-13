"""Run the exact staged board payload against an isolated virtual board."""
import io
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import patch

from firmware.micropython.deploy import device_code

PROGRAM = (Path(__file__).resolve().parents[1] / 'firmware/micropython/main.py').read_bytes()


class Store:
    def __init__(self):
        self.files = {}
        self.board = 'Generic ESP32 module with ESP32'
        self.corrupt = False
        self.fail = False

    def uname(self):
        return NS(machine=self.board)

    def listdir(self, root):
        return [n[1:] for n in self.files]

    def open(self, name, mode):
        if mode == 'rb':
            return io.BytesIO(self.files[name])
        store = self
        class Sink(io.BytesIO):
            def close(self):
                if not self.closed:
                    store.files[name] = self.getvalue() + (b'!' if store.corrupt else b'')
                super().close()
        return Sink()

    def rename(self, old, new):
        if self.fail and old == '/gz-stage.tmp':
            raise OSError('transfer failed')
        if new in self.files:
            raise OSError('would overwrite')
        self.files[new] = self.files.pop(old)

    def remove(self, name):
        del self.files[name]


class Transfer(unittest.TestCase):
    def setUp(self):
        self.fs = Store()

    def run_code(self, data=PROGRAM):
        modules = {'os': self.fs, 'sys': NS(platform='esp32',implementation=NS(name='micropython')),
                   'machine': NS(PWM=NS(duty_ns=True))}
        out = io.StringIO()
        with redirect_stdout(out), patch.dict('sys.modules', modules):
            exec(device_code(data), {'open':self.fs.open})
        return out.getvalue()

    def test_check_and_wrong_chip(self):
        self.assertIn('GZ_CHECK_OK', self.run_code(None))
        self.assertEqual(self.fs.files,{})
        for name in ('ESP32S3', 'ESP32-C3', 'ESP32S2', 'ESP32C6'):
            self.fs.board = 'Generic module with ' + name
            with self.assertRaises(RuntimeError):
                self.run_code()
        self.assertEqual(self.fs.files,{})

    def test_fresh_and_repeat(self):
        self.assertIn('GZ_INSTALLED',self.run_code())
        self.assertIn('GZ_UNCHANGED',self.run_code())
        self.assertEqual(self.fs.files,{'/main.py':PROGRAM})

    def test_backup_keeps_prior(self):
        self.fs.files = {'/main.py': b'old', '/gz-backup-00.py':b'older'}
        self.assertIn('GZ_BACKUP /gz-backup-01.py',self.run_code())
        self.assertEqual(self.fs.files,{'/main.py':PROGRAM, '/gz-backup-00.py':b'older',
                                        '/gz-backup-01.py':b'old'})

    def test_failed_transfer_restores(self):
        self.fs.files['/main.py'] = b'old'
        for attr in ('corrupt', 'fail'):
            setattr(self.fs,attr,True)
            with self.assertRaises(OSError):
                self.run_code()
            self.assertEqual(self.fs.files,{'/main.py':b'old'})
            setattr(self.fs,attr,False)

    def test_preserves_prior_incomplete(self):
        self.fs.files['/gz-stage.tmp'] = b'pending'
        with self.assertRaises(RuntimeError):
            self.run_code()
        self.assertEqual(self.fs.files,{'/gz-stage.tmp':b'pending'})

    def test_installed_program_sends_keys_and_steers(self):
        self.run_code()
        tick = [0]
        pulses = []
        class Pin:
            IN, PULL_UP = 0, 1
            def __init__(self, n, *args):
                self.n = n
            def value(self):
                return int(not (self.n == 26 and 120 <= tick[0] < 250 or
                                self.n == 32 and 860 <= tick[0] < 1200))
        class PWM:
            def __init__(self, pin, freq, duty_ns):
                pulses.append((pin.n, freq, duty_ns))
            def duty_ns(self, n):
                pulses.append(n)
            def deinit(self):
                pulses.append('off')
        def sleep(ms):
            tick[0] += ms
            if tick[0] >= 1400:
                raise KeyboardInterrupt
        timer = NS(ticks_ms=lambda:tick[0],ticks_diff=lambda a,b:a-b,sleep_ms=sleep)
        out = io.StringIO()
        with redirect_stdout(out), patch.dict('sys.modules',{'machine':NS(Pin=Pin,PWM=PWM),'time':timer}):
            with self.assertRaises(KeyboardInterrupt):
                exec(self.fs.files['/main.py'], {'__name__':'__main__'})
        lines = out.getvalue().splitlines()
        self.assertEqual(lines[0], 'GZK1,0,BOOT')
        self.assertEqual(lines.count('GZK1,1,C'), 1)
        self.assertIn('GZ1,1,L,L',lines)
        self.assertEqual(pulses[0],(18,50,1500000))
        self.assertEqual(pulses[1:-1],list(range(1480000,1299999,-20000)))
        self.assertEqual(pulses[-1],'off')
