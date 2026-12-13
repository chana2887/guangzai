"""Run the same game through buttons, direct taps and simulated sensors."""
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from random import Random

from companion import Companion
from hardware import HardwareBridge
from fireflies import LEAD, BEAT
from test_companion import Clock, LocalProvider


class EchoTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "game.sqlite3"
        self.time = Clock()
        self.restart()

    def restart(self):
        self.app = Companion(self.path, HardwareBridge(), LocalProvider(), self.time, rng=Random(7))

    def key(self, name, choice=None):
        revision = self.app.state()["menu"]["revision"]
        return self.app.button(name, revision, choice)

    def watch(self):
        game = self.app.state()["echo"]
        self.assertEqual(game["phase"], "watch")
        self.time.step(LEAD + 0.1)
        path = []
        for _ in range(game["size"]):
            state = self.app.state()
            self.assertEqual(state["scene"], "look")
            self.assertEqual(state["direction"], state["echo"]["side"])
            path.append(state["direction"])
            self.time.step(BEAT)
        self.assertEqual(self.app.state()["echo"]["phase"], "answer")
        return path

    def win(self, size):
        self.assertTrue(self.app.interact("echo")["accepted"])
        path = self.watch()
        self.assertEqual(len(path), size)
        for direction in path:
            state = self.key(direction)["state"]
        self.assertEqual(state["menu"]["kind"], "echo_win")
        return state

    def test_replay_retry_and_obsolete_input(self):
        state = self.app.interact("echo")["state"]
        self.assertFalse(self.key("left")["accepted"])
        path = self.watch()
        self.key("center")
        self.assertEqual(self.watch(), path)
        missed = self.key("right" if path[0] == "left" else "left")["state"]
        self.assertEqual(missed["menu"]["kind"], "echo_miss")
        self.assertEqual(missed["growth"]["xp"], 0)
        self.key("center", 0)
        self.assertEqual(self.watch(), path)
        self.assertFalse(self.app.button("left", state["menu"]["revision"])["accepted"])
        for side in path:
            result = self.key("center", 0 if side == "left" else 2)
        self.assertEqual(result["state"]["echo"]["wins"], 1)

    def test_growth_and_recall_after_restart(self):
        for count in range(2, 7):
            state = self.win(count)
        xp = state["growth"]["xp"]
        self.assertEqual(state["echo"]["best"], 6)
        self.assertEqual(self.win(6)["growth"]["xp"], xp)
        self.restart()
        self.assertIn("6 只", self.app.chat("萤火纪录是多少？")["reply"])
        self.assertIn("萤火", self.app.history("diary")[0]["text"])
        state = self.app.interact("play")["state"]
        self.time.step(5)
        self.app.tick()
        end = self.app.state()
        self.assertEqual(end["growth"]["xp"] - state["growth"]["xp"], 10 + (0 if state["variety"]["claimed"] else 12))
        self.app.interact("focus", 5)
        self.time.step(301)
        self.assertEqual(self.app.state()["bond"] - end["bond"], 7)

    def test_direction_sensor_instead_of_keyboard(self):
        self.app.interact("echo")
        path = self.watch()
        self.assertTrue(self.app.hardware.simulate(path[0]))
        self.time.step(.3)
        state = self.app.state()
        self.assertEqual(state["echo"]["step"], 1)
        self.assertEqual(self.app.state()["echo"]["step"], 1)
        self.assertEqual(self.key(path[1])["state"]["menu"]["kind"], "echo_win")

    def test_repeat_reward_resets_only_on_a_new_day(self):
        start = self.win(2)
        before = start["growth"]["xp"]
        for days, bonus in [(0,0),(1,6),(0,6)]:
            self.key("center", 1)
            if days:
                # Simulate the previous claim having occurred yesterday.
                with self.app.notebook.transaction(write=True) as db:
                    pet = self.app.notebook.pet(db, self.time())
                    pet.echo_day = self.app.day(self.time() - 86400)
                    self.app.notebook.save(db,pet)
            for direction in self.watch():
                state = self.key(direction)["state"]
            self.assertEqual(state["growth"]["xp"], before + bonus)

    def test_end_and_timeout(self):
        self.app.interact("echo")
        self.assertFalse(self.key("center", 3)["state"]["menu"]["kind"])
        self.app.interact("echo")
        self.time.step(76)
        self.assertFalse(self.app.state()["menu"]["kind"])
        self.app.interact("sleep")
        self.assertFalse(self.app.interact("echo")["accepted"])

    def test_chat_during_play_does_not_cancel_reward(self):
        self.app.interact("play")
        self.assertEqual(self.app.chat("你好")["state"]["scene"], "play")
        self.time.step(5)
        self.app.tick()
        self.assertEqual(len([e for e in self.app.history("events") if e["kind"] == "play_done"]), 1)

    def test_memory_privacy_and_spaced_care(self):
        self.app.chat("我叫小林")
        self.app.chat("我喜欢摄影")
        facts = self.app.history("facts")
        self.assertTrue(any(f["kind"] == "name" for f in facts))
        self.assertTrue(any(f["kind"] == "like" for f in facts))
        for fact in facts:
            self.assertTrue(self.app.archive(fact["id"]))
        self.assertFalse(self.app.history("facts"))
        first = self.app.interact("pat")["state"]
        self.assertFalse(self.app.interact("pat")["accepted"])
        self.time.step(4.1)
        second = self.app.interact("pat")["state"]
        self.assertGreater(second["motion"], first["motion"])
