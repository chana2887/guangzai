"""Coordinates care, serial motion, SQLite and dialogue for all display clients."""

import time
import re
import fireflies
import journey
from random import Random
from threading import Lock

from conversation import GREETING, PLAY_RECALL, RECALL, SAD, ChatProvider, learn, offline_reply
from notebook import Notebook, day_of
from pastimes import GREETINGS, JOKES, RIDDLES
from pet import PASTIME_ACTIONS, SCENE_SECONDS
from quotes import QUOTES

ACTIONS = {"trip", "echo", "room", "outfit", "pat", "feed", "play", "sleep", "focus"} | PASTIME_ACTIONS
FOCUS_MINUTES = {5, 15, 25, 45}
NUDGE_SECONDS = 75
NUDGE_COOLDOWN = 4 * 60
DEMO_NUDGE_SECONDS = 25
DEMO_NUDGE_COOLDOWN = 90
IDLE_INTERVALS = {"awake": 60, "focus": 120, "sleep": 150}
DEMO_IDLE_INTERVALS = {"awake": 18, "focus": 45, "sleep": 55}


class Companion:
    day = staticmethod(day_of)

    def __init__(self, path, hardware, provider=None, clock=time.time, *, demo=False, rng=None):
        self.notebook = Notebook(path)
        self.hardware = hardware
        self.provider = provider or ChatProvider()
        self.clock = clock
        self.rng = rng if rng is not None else Random(0 if demo else None)
        self.idle_intervals = DEMO_IDLE_INTERVALS if demo else IDLE_INTERVALS
        self.nudge_interval = DEMO_NUDGE_SECONDS if demo else NUDGE_SECONDS
        self.chat_lock = Lock()
        self.gesture_lock = Lock()
        self.last_event = 0
        self.hardware.on_key = self.physical_key
        with self.notebook.transaction(write=True) as db:
            now = self.clock()
            self.demo_nudge_at = now if demo else None
            self.demo_has_nudged = False
            pet = self.notebook.pet(db, now)
            pet.idle_motion = ""
            if demo:
                pet.message_until = 0
                if pet.menu_proactive:
                    pet.close_menu()
            if pet.play_event_id:
                pet.play_event_id = 0
                pet.scene_until = pet.message_until = 0
            self.advance(db, pet, now)
            self.notebook.save(db, pet)

    def milestone(self, db, pet, previous, now):
        current = pet.progress()
        stage = current["stage"]
        if stage != previous["stage"]:
            self.notebook.add_event(db, "level", f"小白狐成长为{stage}。", now)
        if current["bond"]["rank"] != previous["bond"]["rank"]:
            self.notebook.add_event(db, "bond_level", f"你和小白狐成了「{current['bond']['rank']}」。", now)
        rewards = {reward: label for reward, label in pet.rewards_at(pet.xp).items()
                   if reward not in previous["unlocked"]}
        if rewards:
            names = "、".join(rewards.values())
            self.notebook.add_event(db, "unlock", f"小白狐解锁了{names}。", now, rewards=list(rewards))

    def reward_variety(self, db, pet, now):
        progress = self.notebook.variety(db, now)
        if not progress["claimed"] and len(progress["activities"]) >= progress["target"]:
            pet.grow(12, 10)
            self.notebook.add_event(db, "variety", "今天一起做了三种不同的事。获得 12 经验和 10 亲密度。", now)

    def advance(self, db, pet, now):
        if pet.play_is_due(now):
            completed_at = pet.scene_until
            previous = pet.progress()
            pet.grow(10 if pet.echo_best >= 3 else 8, 7, "curiosity", 4)
            self.notebook.add_event(db, "play_done", "和小白狐一起玩完了一轮。", completed_at,
                                    play_event_id=pet.play_event_id)
            pet.play_event_id = 0
            self.reward_variety(db, pet, completed_at)
            self.milestone(db, pet, previous, completed_at)
        previous = pet.progress()
        for kind, finished_at, minutes in pet.advance(now):
            self.notebook.add_event(db, kind, f"一起自习了 {minutes} 分钟。", finished_at,
                                    minutes=minutes)
            self.reward_variety(db, pet, finished_at)
            self.milestone(db, pet, previous, finished_at)

    def tick(self):
        """Finish play even while no browser is polling."""
        now = self.clock()
        with self.notebook.transaction() as db:
            if not self.notebook.pet(db, now).play_is_due(now):
                return
        with self.notebook.transaction(write=True) as db:
            pet = self.notebook.pet(db, now)
            if pet.play_is_due(now):
                self.advance(db, pet, now)
                self.notebook.save(db, pet)

    def receive_gesture(self, db, pet, report, now):
        direction = report["target"]
        if report["eventAgeMs"] is None or report["eventAgeMs"] >= 1500 or direction not in {"left", "right"}:
            return
        event_time = now - report["eventAgeMs"] / 1000
        if pet.menu_kind == "trip_track":
            if event_time >= pet.last_interaction:
                pet.menu_index = journey.SIDES.index(direction)
                journey.confirm(self, db, pet, event_time)
            return
        if pet.menu_kind == "echo":
            if event_time >= pet.last_interaction:
                fireflies.respond(self, db, pet, event_time, direction)
            return
        if event_time >= pet.last_interaction:
            pet.gesture(direction, event_time)
        label = "左侧" if direction == "left" else "右侧"
        self.notebook.add_event(db, "gesture", f"有人从{label}和小白狐打招呼。", event_time,
                                direction=direction, source=report["mode"])

    def can_nudge(self, pet, now):
        if pet.mode != "awake" or pet.focus_phase or not pet.is_quiet(now) or self.chat_lock.locked():
            return False
        if self.demo_nudge_at is not None:
            delay = DEMO_NUDGE_COOLDOWN if self.demo_has_nudged else self.nudge_interval
            return now - max(pet.last_interaction, self.demo_nudge_at) >= delay
        return (now - pet.last_interaction >= self.nudge_interval
                and now - pet.last_nudge_at >= (NUDGE_COOLDOWN if pet.greeting_cursor else self.nudge_interval)
                and (pet.nudge_day != day_of(now) or pet.nudge_count < 3))

    def can_move_idly(self, pet, now):
        quiet_since = max(pet.last_interaction, pet.last_idle_at, pet.message_until,
                          pet.scene_until, self.demo_nudge_at or 0)
        return (pet.is_quiet(now) and not self.chat_lock.locked()
                and now - quiet_since >= self.idle_intervals[pet.idle_mode()])

    def nudge(self, db, pet, now):
        if not self.can_nudge(pet, now):
            return False
        mood = pet.mood(now)
        menu = "greeting"
        if mood in {"lonely", "bored", "calm", "happy"}:
            affection, playfulness = pet.traits["affection"], pet.traits["curiosity"]
            if pet.has_reward("study_invite") and (self.demo_nudge_at is not None or self.rng.random() < 0.5):
                menu = "study_invite"
            elif affection >= 55 and affection > playfulness:
                menu = "pat_invite"
            elif playfulness >= 55 or self.notebook.has_completed_play(db):
                menu = "invite"
        line = GREETINGS[pet.greeting_cursor % len(GREETINGS)]
        if pet.bond >= 75 and pet.greeting_cursor % 3 == 0:
            line = f"老朋友，{line}"
        facts = self.notebook.facts(db)
        name = next((item["value"] for item in facts if item["kind"] == "name"), "")
        if pet.echo_best and pet.greeting_cursor % 2 == 0 and menu == "greeting":
            line = f"上回你接住了 {pet.echo_best} 只萤火。要再试试吗？"
            menu = "echo_invite"
        elif facts and pet.greeting_cursor % 2 == 1:
            like = next((x for x in facts if x["kind"] == "like" and x["value"] == "喜欢"), None)
            if like:
                line = f"我还记得{like['display']}。最近有新发现吗？"
        if journey.route(pet) and pet.greeting_cursor % 3 == 0:
            menu, line = "trip_invite", journey.invitation(pet)
        if name:
            line = name + "，" + line
        pet.greeting_cursor += 1
        pet.open_menu(menu, now, proactive=True, note=line)
        if self.demo_nudge_at is not None:
            self.demo_nudge_at = now
            self.demo_has_nudged = True
            return True
        pet.last_nudge_at = now
        day = day_of(now)
        if pet.nudge_day != day:
            pet.nudge_day = day
            pet.nudge_count = 0
        pet.nudge_count += 1
        return True

    def view(self, db, pet, report, now):
        view = pet.view(now)
        if pet.menu_kind == "invite" and self.notebook.has_completed_play(db):
            recall = "上次一起玩得很开心。今天还玩吗？"
            view["menu"]["prompt"] = f"{pet.menu_note}\n{recall}" if pet.menu_note else recall
        fireflies.overlay(pet, now, view)
        journey.overlay(pet, view, now)
        return {
            **view,
            "serverTime": now,
            "hardware": report,
            "today": self.notebook.goal_progress(db, now),
            "variety": self.notebook.variety(db, now),
            "aiAvailable": self.provider.enabled,
        }

    def state_needs_write(self, pet, new_gesture, now):
        return (new_gesture or (pet.focus_phase and now >= pet.focus_until) or
                pet.play_is_due(now) or (pet.menu_kind and now >= pet.menu_until) or
                now - pet.updated_at >= 300 or self.can_nudge(pet, now) or self.can_move_idly(pet, now))

    def state(self):
        with self.gesture_lock:
            report = self.hardware.snapshot()
            new_gesture = report["event"] > self.last_event
            now = self.clock()
            with self.notebook.transaction() as db:
                pet = self.notebook.pet(db, now)
                if not self.state_needs_write(pet, new_gesture, now):
                    pet.advance(now)
                    return self.view(db, pet, report, now)
            with self.notebook.transaction(write=True) as db:
                now = self.clock()
                pet = self.notebook.pet(db, now)
                self.advance(db, pet, now)
                if new_gesture:
                    self.receive_gesture(db, pet, report, now)
                if not self.nudge(db, pet, now) and self.can_move_idly(pet, now):
                    pet.idle_motion = pet.choose_idle_motion(self.rng)
                    pet.last_idle_at = now
                self.notebook.save(db, pet)
                result = self.view(db, pet, report, now)
            self.last_event = report["event"]
            return result

    def apply_care(self, db, pet, action, now, minutes=25, dialogue_revision=None):
        previous = pet.progress()
        accepted, kind, message = pet.care(action, now, minutes)
        if accepted:
            if kind == "play":
                pet.play_event_id = self.notebook.add_event(
                    db, kind, message, now, dialogue_revision=dialogue_revision,
                )
            else:
                self.notebook.add_event(db, kind, message, now)
            self.reward_variety(db, pet, now)
            self.milestone(db, pet, previous, now)
        if accepted and kind == "focus_start":
            plan = db.execute("SELECT value FROM fact WHERE current=1 AND kind='plan' ORDER BY updated_at DESC, id DESC LIMIT 1").fetchone()
            if plan:
                message = f"还在准备「{plan[0]}」吗？这 {minutes} 分钟我陪你。"
        pet.speak(message, now, 5)
        return accepted

    def challenge(self, pet, action, now):
        if pet.mode == "sleep" or pet.focus_phase == "work" or pet.play_event_id:
            pet.speak("等我醒来、自习结束或玩完这一轮，再一起找萤火吧。", now)
            return False
        fireflies.begin(pet, now, self.rng, size=2 if action == "easy" else None, repeat=action == "retry")
        return True

    def pastime(self, db, pet, action, now):
        if pet.mode == "sleep" or pet.focus_phase == "work":
            pet.speak("等我醒了或我们休息时，再一起玩吧。", now)
            return False
        pet.last_interaction = now
        if action == "quote":
            index = pet.quote_cursor % len(QUOTES)
            quote = QUOTES[index]
            pet.quote_cursor += 1
            pet.open_menu("quote_card", now, note=f"{quote.language} · {index + 1}/{len(QUOTES)}\n{quote.text}")
            self.notebook.add_event(db, "quote", quote.text, now, work=quote.work)
            return True
        if action == "quote_info":
            quote = QUOTES[(pet.quote_cursor - 1) % len(QUOTES)]
            label = "白话" if quote.language == "中文" else "译意"
            pet.open_menu("quote_detail", now, note=f"{label} · {quote.translation}\n出处 · {quote.work}\n{quote.explanation}")
            return True
        previous = pet.progress()
        if action == "quiz":
            pet.open_menu("riddle", now)
            if not pet.play_event_id:
                pet.react("think", now, 4)
            pet.active_riddle = pet.quiz_cursor % len(RIDDLES)
            pet.quiz_cursor += 1
            return True
        if action == "joke":
            index = pet.joke_cursor % len(JOKES)
            line = JOKES[index]
            if pet.joke_cursor < len(JOKES):
                pet.grow(2, 2, "affection", 1)
            pet.joke_cursor += 1
            pet.open_menu("joke_result", now, note=line)
            self.notebook.add_event(db, "joke", line, now, joke=index, edition=pet.joke_edition)
            if not pet.play_event_id and now >= pet.scene_until:
                pet.react("happy", now)
        else:
            index = pet.active_riddle
            question, options, answer, explanation = RIDDLES[index]
            choice = int(action.removeprefix("answer-"))
            correct = choice == answer
            if index not in pet.answered_riddles:
                pet.answered_riddles.append(index)
            first_correct = correct and index not in pet.solved_riddles
            if first_correct:
                pet.solved_riddles.append(index)
                pet.grow(6, 5, "curiosity", 2)
            lead = "猜对啦！" if correct else "这次没猜中。"
            reward = "\n首次猜对 · +6 经验 / +5 亲密度" if first_correct else ""
            pet.open_menu("quiz_result", now, note=f"{lead}答案是 {options[answer]}。{explanation}{reward}")
            pet.active_riddle = -1
            if not pet.play_event_id:
                pet.react("happy" if correct else "sad", now)
            self.notebook.add_event(db, "riddle", question, now, question=index, correct=correct)
        self.reward_variety(db, pet, now)
        self.milestone(db, pet, previous, now)
        return True

    def calibrate(self, values):
        intervals = {"scale": (50, 140), "x": (-30, 30), "y": (-30, 30), "rotation": (0, 270)}
        flags = ("flipX", "flipY", "grid")
        if set(values) != set(intervals).union(flags):
            return False
        if any(type(values[k]) is not bool for k in flags):
            return False
        for key, (low, high) in intervals.items():
            if type(values[key]) is not int or not low <= values[key] <= high:
                return False
        if values["rotation"] % 90:
            return False
        with self.notebook.transaction(write=True) as db:
            pet = self.notebook.pet(db, self.clock())
            pet.optics = dict(values)
            self.notebook.save(db, pet)
        return True

    def physical_key(self, key):
        # Consume keys in arrival order even if no browser is polling.
        with self.notebook.transaction() as db:
            revision = self.notebook.pet(db, self.clock()).menu_revision
        return self.button(key, revision)

    def button(self, key, revision, choice=None):
        with self.notebook.transaction(write=True) as db:
            now = self.clock()
            pet = self.notebook.pet(db, now)
            self.advance(db, pet, now)
            accepted = revision == pet.menu_revision
            if choice is not None:
                accepted = accepted and key == "center" and 0 <= choice < len(pet.menu_content()[1])
                if accepted:
                    pet.menu_index = choice
            if accepted and key == "center" and journey.active(pet):
                accepted = journey.confirm(self, db, pet, now)
            elif accepted and pet.menu_kind == "echo":
                accepted = fireflies.respond(self, db, pet, now, key, choice)
            elif accepted:
                action = pet.press(key, now)
                if action == "trip":
                    accepted = journey.open_stop(self, pet, now)
                elif action in {"echo", "retry", "easy"}:
                    accepted = self.challenge(pet, action, now)
                elif action and (action in PASTIME_ACTIONS or action == "quote_info" or action.startswith("answer-")):
                    accepted = self.pastime(db, pet, action, now)
                elif action:
                    accepted = self.apply_care(db, pet, action, now, dialogue_revision=revision)
            self.notebook.save(db, pet)
            result = self.view(db, pet, self.hardware.snapshot(), now)
        return {"accepted": accepted, "state": result}

    def interact(self, action, minutes=25):
        with self.notebook.transaction(write=True) as db:
            now = self.clock()
            pet = self.notebook.pet(db, now)
            self.advance(db, pet, now)
            pet.close_menu()
            if action == "trip":
                accepted = journey.open_stop(self, pet, now)
            elif action == "echo":
                accepted = self.challenge(pet, action, now)
            elif action in {"room", "outfit"}:
                pet.open_menu(action, now)
                pet.last_interaction = now
                accepted = True
            elif action in PASTIME_ACTIONS:
                accepted = self.pastime(db, pet, action, now)
            else:
                accepted = self.apply_care(db, pet, action, now, minutes)
            self.notebook.save(db, pet)
            result = self.view(db, pet, self.hardware.snapshot(), now)
        return {"accepted": accepted, "state": result}

    def chat(self, text):
        if not self.chat_lock.acquire(blocking=False):
            return None
        try:
            assertions = learn(text)
            # Explicit facts, recalls and brief greetings also work offline.
            play_recall = PLAY_RECALL.search(text)
            trip_query = journey.matches(text) and not assertions
            record_query = trip_query or re.search(r"萤火|最高纪录|最高记录|上次.*自习|上回.*自习", text) and not assertions
            use_provider = self.provider.enabled and not (
                assertions or record_query or RECALL.search(text) or play_recall or GREETING.fullmatch(text)
            )
            with self.notebook.transaction(write=True) as db:
                now = self.clock()
                pet = self.notebook.pet(db, now)
                self.advance(db, pet, now)
                if use_provider and not pet.play_event_id and pet.mode == "awake" and pet.focus_phase != "work":
                    pet.react("think", now, 10)
                pet.last_interaction = now
                facts = self.notebook.facts(db)
                played_before = bool(play_recall and self.notebook.has_completed_play(db))
                pet.close_menu()
                recent = []
                for event in self.notebook.events(db, 60):
                    if event["kind"] == "archive":
                        break
                    if event["kind"] == "chat" and not learn(event["text"]) and not RECALL.search(event["text"]):
                        recent.append(event)
                        if len(recent) == 4:
                            break
                local = ""
                if trip_query:
                    local = journey.recall(pet, text)
                elif record_query:
                    if "自习" in text:
                        row = db.execute("SELECT json_extract(data, '$.minutes') FROM event WHERE kind='focus_done' ORDER BY id DESC LIMIT 1").fetchone()
                        local = f"上次我们一起专注了 {row[0]} 分钟。" if row else "还没有一起完成过自习呢。"
                    else:
                        local = (f"我们的萤火纪录是 {pet.echo_best} 只，一共成功了 {pet.echo_wins} 次。"
                                 if pet.echo_best else "萤火草地还等着我们第一次挑战呢。")
                self.notebook.save(db, pet)
            relevant = self.notebook.find(text, facts, "display", limit=5)
            chosen = relevant + [item for item in facts if item not in relevant][:3]
            remote = self.provider.reply(text, pet.view(now), chosen, recent) if use_provider else None
            reply = local or remote or offline_reply(text, assertions, pet, facts, recent, played_before)
            source = "ai" if remote else "local"
            with self.notebook.transaction(write=True) as db:
                now = self.clock()
                pet = self.notebook.pet(db, now)
                self.advance(db, pet, now)
                previous = pet.progress()
                last = db.execute("SELECT text,time FROM event WHERE kind='chat' ORDER BY id DESC LIMIT 1").fetchone()
                if not last or (last[0] != text and now - last[1] >= 2):
                    pet.grow(3, 3, "affection", 1.5)
                pet.company = min(100, pet.company + 8)
                pet.last_interaction = now
                if (pet.mode == "awake" and pet.focus_phase != "work"
                        and not pet.play_event_id and not pet.menu_kind):
                    scene = ("sad" if SAD.search(text) else "idle_lean" if RECALL.search(text) or record_query
                             else "wave" if GREETING.fullmatch(text) else "pat" if assertions else "happy")
                    if scene == "wave":
                        pet.direction = "right"
                    pet.react(scene, now, SCENE_SECONDS.get(scene, 3.6))
                pet.speak(reply, now, seconds=max(8, min(75, 5 + len(reply) / 4)))
                for learned in assertions:
                    self.notebook.save_fact(db, learned, now)
                self.notebook.add_event(db, "chat", text, now, reply=reply, source=source)
                self.reward_variety(db, pet, now)
                self.milestone(db, pet, previous, now)
                self.notebook.save(db, pet)
                view = self.view(db, pet, self.hardware.snapshot(), now)
            return {"reply": reply, "source": source, "state": view}
        finally:
            self.chat_lock.release()

    def archive(self, fact_id):
        # Preserve the record for the owner, exclude it from future prompts and recall.
        with self.chat_lock, self.notebook.transaction(write=True) as db:
            changed = db.execute("UPDATE fact SET current=0 WHERE id=? AND current=1", (fact_id,)).rowcount
            if changed:
                now = self.clock()
                pet = self.notebook.pet(db, now)
                if pet.menu_proactive:
                    pet.close_menu()
                pet.message_until = 0
                self.notebook.save(db, pet)
                self.notebook.add_event(db, "archive", "一条记忆已收起。", now)
            return bool(changed)

    def history(self, collection, query="", include_history=False):
        with self.notebook.transaction() as db:
            if collection == "facts":
                records = self.notebook.facts(db, include_history)
                return self.notebook.find(query, records, "display", 60)
            if collection == "diary":
                return self.notebook.find(query, self.notebook.diary(db), "text", 30)
            records = self.notebook.events(db, None if query else 100)
            return self.notebook.find(query, records, "text", 60)

    def export(self):
        with self.notebook.transaction() as db:
            return {
                "version": 1,
                "exportedAt": self.clock(),
                "pet": self.notebook.pet(db, self.clock()).export(),
                "facts": self.notebook.facts(db, include_history=True),
                "events": self.notebook.events(db, limit=None),
            }
