"""End-to-end trip tests using the public companion API and a disposable save."""
import unittest
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from companion import Companion
from hardware import HardwareBridge
from test_companion import Clock, LocalProvider
from journey import STOPS


class TripTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'test.sqlite3'
        self.clock = Clock()
        self.restart()

    def restart(self):
        self.app = Companion(self.path, HardwareBridge(), LocalProvider(), self.clock, rng=Random(42))

    def choose(self, index):
        state = self.app.state()
        if isinstance(index, str):
            index = state["menu"]["choices"].index(index)
        self.clock.step(0.3)
        response = self.app.button("center", state["menu"]["revision"], index)
        self.assertTrue(response["accepted"])
        return response["state"]

    def enter(self):
        return self.app.interact("trip")["state"]

    def finish(self, branch):
        if self.enter()["menu"]["kind"] == "trip_end":
            self.choose("再走一遍")
        for i, stop in enumerate(STOPS):
            state = self.app.state()
            self.assertEqual(state["appearance"]["room"], stop.room)
            if state["menu"]["kind"] == "trip_track":
                self.choose(int(state["guide"] == "right") ^ int(i == 3))
            elif state["menu"]["kind"] == "trip_memory":
                self.choose(STOPS[0 if i == 6 else i - 1].gifts[branch])
            self.assertEqual(self.app.state()["menu"]["kind"], "trip_choice")
            state = self.choose(branch)
            self.assertEqual(state["trip"]["completed"], i + 1)
            self.assertEqual(state["trip"]["stops"][i]["gift"], stop.gifts[branch])
            self.assertEqual(state["menu"]["kind"], "trip_stamp")
            self.choose(0)
        return self.app.state()

    def test_two_endings_and_unique_rewards(self):
        first = self.finish(0)
        self.assertIn("逐风旅伴", first["menu"]["prompt"])
        self.assertEqual(first["trip"]["count"], 7)
        self.assertEqual(first["growth"]["xp"], 7 * 16 + 18)
        repeated = self.finish(0)
        self.assertEqual(repeated["growth"]["xp"], first["growth"]["xp"])
        self.restart()
        other = self.finish(1)
        self.assertIn("守灯旅伴", other["menu"]["prompt"])
        self.assertEqual(other["trip"]["count"], 14)
        self.assertEqual(other["trip"]["endings"], ["逐风旅伴", "守灯旅伴"])
        self.assertEqual(other["trip"]["trips"], 3)
        self.assertEqual(self.choose("回家")["appearance"]["room"], "plain")
        self.assertIn("苇草灯", self.app.chat("在萤火草地捡到了什么？")["reply"])
        self.assertIn("21 站", self.app.history("diary")[0]["text"])

    def test_stale_click_timeout_hint_and_resume(self):
        before = self.enter()
        self.choose(1)
        self.assertFalse(self.app.button("center", before["menu"]["revision"], 0)["accepted"])
        self.assertEqual(len(self.app.history("events", "苇草灯")), 1)
        self.choose("回家")
        self.restart()
        guide = self.enter()["guide"]
        failed = self.choose(int(guide == "left"))
        self.assertEqual(failed["menu"]["kind"], "trip_track")
        self.assertEqual(failed["trip"]["count"], 1)
        self.choose(int(guide == "right"))
        self.choose(1)
        self.choose(0)
        self.assertIn("橡果印章", self.choose("给个提示")["menu"]["prompt"])
        self.clock.step(76)
        self.assertFalse(self.app.state()["trip"]["visiting"])
        self.assertEqual(self.enter()["menu"]["kind"], "trip_memory")
        self.assertEqual(self.choose("橡果印章")["menu"]["kind"], "trip_choice")
        self.assertEqual(self.app.state()["trip"]["count"], 2)

    def test_menu_sleep_and_focus(self):
        self.app.button("center", self.app.state()["menu"]["revision"])
        self.assertEqual(self.choose("七站来信")["menu"]["kind"], "trip_choice")
        self.app.interact("sleep")
        self.assertFalse(self.app.interact("trip")["accepted"])
        self.app.interact("focus")
        self.assertFalse(self.app.interact("trip")["accepted"])
        self.assertFalse(self.app.state()["trip"]["completed"])
