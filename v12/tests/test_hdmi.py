import unittest
from pathlib import Path

from firmware.micropython.main import Controller, BOOT
from hardware import HardwareBridge
from hdmi import pick_screen, command


class Screen(unittest.TestCase):
    def test_kiosk(self):
        main = (0, 0, 1920, 1080)
        small = (-1024, 40, 1024, 600)
        self.assertIsNone(pick_screen([main]))
        self.assertEqual(pick_screen([main, small, (1920, 0, 1600, 900)]), small)
        url = 'http://127.0.0.1:8811/?projection=1'
        args = command(Path('msedge.exe'), Path('local profile'), url, small)
        self.assertIn('--window-position=-1024,40', args)
        self.assertIn('--window-size=1024,600', args)
        self.assertIn('--edge-kiosk-type=fullscreen', args)
        self.assertEqual(args[-2:], ['--kiosk', url])
        self.assertNotIn('--edge-kiosk-type=fullscreen', command(Path('chrome.exe'), Path('data'), url, None))


class Board(unittest.TestCase):
    def setUp(self):
        self.ctrl = Controller()
        self.bridge = HardwareBridge("test")
        self.presses = []
        self.bridge.on_key = self.presses.append
        self.t = 0
        self.send(BOOT)

    def send(self, frame):
        self.assertTrue(self.bridge.ingest(frame.encode(), now=self.t / 1000), frame)

    def run_for(self, ms, zone='N', keys=''):
        for _ in range(ms // 5):
            self.t += 5
            before = self.ctrl.pulse
            value = self.ctrl.step(5, zone in ('L','B'), zone in ('R','B'),
                                   tuple(k in keys for k in 'LCR'), self.send)
            self.assertLessEqual(abs(before - value),20)
            self.assertTrue(1300 <= value <= 1700)
        return self.bridge.snapshot(now=self.t/1000)

    def test_ir_filter_and_target(self):
        self.assertEqual(self.run_for(700)['event'],0)
        self.run_for(50,'L')
        self.assertEqual(self.run_for(160)['event'],0)
        self.assertEqual(self.run_for(100,'L')['target'],'left')
        self.assertEqual(self.run_for(1400,'L')['event'],1)
        self.assertEqual(self.ctrl.pulse,1300)
        self.assertEqual(self.run_for(850,'R')['event'],1)
        self.run_for(300)
        self.run_for(200,'B')
        self.assertEqual(self.run_for(800,'R')['event'],1)
        self.run_for(240)
        self.assertEqual(self.run_for(600,'R')['event'],2)
        self.assertEqual(self.ctrl.pulse,1700)

    def test_debounce_and_reboot(self):
        self.run_for(20,keys='C')
        self.run_for(15)
        self.run_for(800,keys='C')
        self.assertEqual(self.presses,['center'])
        self.assertFalse(self.bridge.ingest(b'GZK1,1,C'))
        self.run_for(50)
        self.run_for(50,keys='L')
        self.run_for(50)
        self.run_for(50,keys='R')
        self.assertFalse(self.bridge.ingest(b'GZK1,2,L'))
        self.send(BOOT)
        self.send('GZK1,4294967295,C')
        self.send('GZK1,0,R')
        self.assertEqual(self.presses,['center','left','right','center','right'])
