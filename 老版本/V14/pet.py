"""The companion's care, growth and animation rules."""

import journey
from dataclasses import asdict, dataclass, field

from pastimes import GREETINGS, JOKE_EDITION, JOKES, RIDDLES
from quotes import QUOTES


NEEDS = {"fullness": "饱腹", "energy": "精神", "company": "陪伴"}
TRAITS = {
    "affection": "亲人",
    "curiosity": "好奇",
    "energy": "活泼",
    "concentration": "专注",
}
MOODS = {
    "calm": "平静", "happy": "开心", "curious": "好奇", "bored": "发呆",
    "lonely": "想找人玩", "hungry": "有点饿", "tired": "有点困", "sleep": "睡着了",
    "focus": "陪你自习",
}
STAGES = [(0, "幼体"), (60, "幼崽"), (180, "成长期"), (400, "成熟期")]
BOND_LIMIT = 1000
BOND_LEVELS = (
    (0, "初次见面"), (25, "混个脸熟"), (75, "桌边朋友"),
    (160, "默契搭档"), (320, "知心伙伴"), (600, "金牌同桌"), (1000, "星光挚友"),
)
OUTFIT_REWARDS = {
    60: (("scarf", "红披风"), ("forest", "绿衣")),
    180: (("navy", "深蓝斗篷"), ("mint", "薄荷绿背带裤")),
    400: (("moon", "银白月纹斗篷"), ("cloud", "白纱云纹礼服")),
}
SCENE_REWARDS = (
    ("study", "书房"),
    ("meadow", "萤火草地"),
    ("woods", "幽光森林"),
    ("maple", "秋枫小径"),
    ("snow", "雪山神社"),
    ("crystal", "极光冰洞"),
    ("cloudscape", "云端遗迹"),
)
REWARDS = {
    60: (("wave", "挥手"), *OUTFIT_REWARDS[60]),
    180: (("study_invite", "主动邀约自习"), *SCENE_REWARDS, *OUTFIT_REWARDS[180]),
    400: OUTFIT_REWARDS[400],
}
APPEARANCE = {
    "room": (("plain", "默认场景"), *SCENE_REWARDS),
    "outfit": (("plain", "默认服装"),) + tuple(
        outfit for rewards in OUTFIT_REWARDS.values() for outfit in rewards
    ),
}
COOLDOWNS = {"pat": 4, "feed": 6, "play": 20, "sleep": 1, "focus": 1}
SCENE_SECONDS = {
    "pat": 4.6, "feed": 4.8, "play": 4.8, "look": 3.6,
    "happy": 4.7, "sad": 4.7, "focus_invite": 5.3, "wake": 2.8,
}
WAVE_SECONDS = 3.6
IDLE_MOTION_SECONDS = {
    "idle_glance": 4.8, "idle_lean": 4.8, "idle_hop": 4.8,
    "sleep_shift": 4.8, "focus_stretch": 4.8, "doze": 4.8,
}
MAX_OFFLINE_SECONDS = 8 * 3600
MENU_TIMEOUT = 30
QUIZ_TIMEOUT = 75
PASTIMES = (("joke", "听笑话"), ("quiz", "猜一题"), ("quote", "读金句"))
PASTIME_ACTIONS = {action for action, _ in PASTIMES}
MENUS = {
    "activities": ("想一起做点什么？", (
        ("pat", "摸摸头"), ("feed", "投喂"), ("invite", "玩耍"),
        ("trip", "七站来信"), ("echo", "萤火回声"), ("room", "换场景"), ("outfit", "换装"), *PASTIMES, ("sleep", "睡觉 / 唤醒"), ("focus", "自习 / 结束"), ("back", "返回"),
    )),
    "echo": ("", (("left", "← 左边"), ("replay", "再看一次"), ("right", "右边 →"), ("back", "退出"))),
    "echo_invite": ("", (("echo", "一起挑战"), ("later", "晚点吧"))),
    "echo_win": ("", (("echo", "再挑战"), ("easy", "从两只开始"), ("back", "收好萤火"))),
    "echo_miss": ("", (("retry", "重试这组"), ("easy", "从两只开始"), ("back", "先歇一会"))),
    "invite": ("要不要一起玩？", (("play", "一起玩"), ("later", "晚点吧"))),
    "pat_invite": ("你忙完啦？可以摸摸我的头吗？", (("pat", "摸摸头"), ("later", "晚点吧"))),
    "study_invite": ("要不要一起自习？", (("focus", "一起自习"), ("later", "晚点吧"))),
    "greeting": ("你好呀。", (("later", "晚点吧"),)),
    "quote_card": ("", (("quote_info", "看译意"), ("quote", "下一句"), ("back", "先到这里"))),
    "quote_detail": ("", (("quote", "下一句"), ("back", "先到这里"))),
    "quiz_result": ("", (("quiz", "再来一题"), ("back", "先到这里"))),
    "joke_result": ("", (("joke", "再讲一个"), ("quiz", "猜一题"), ("back", "先到这里"))),
}


def bounded(value):
    return max(0, min(100, value))


@dataclass
class Pet:
    updated_at: float
    last_interaction: float
    energy: float = 82.0
    optics: dict = field(default_factory=lambda: dict(flipX=False, flipY=True, grid=False, rotation=0, scale=100, x=0, y=0))
    fullness: float = 72.0
    company: float = 60.0
    joy: float = 52.0
    xp: int = 0
    bond: float = 0.0
    traits: dict = field(default_factory=lambda: dict.fromkeys(TRAITS, 50.0))
    cooldowns: dict = field(default_factory=dict)
    mode: str = "awake"
    focus_phase: str = ""
    focus_until: float = 0.0
    focus_minutes: int = 25
    scene: str = ""
    scene_until: float = 0.0
    direction: str = ""
    motion_until: float = 0.0
    message: str = ""
    message_until: float = 0.0
    last_nudge_at: float = 0.0
    nudge_day: str = ""
    nudge_count: int = 0
    greeting_cursor: int = 0
    pastime_edition: int = 2
    quote_cursor: int = 0
    joke_edition: int = JOKE_EDITION
    joke_cursor: int = 0
    quiz_cursor: int = 0
    active_riddle: int = -1
    answered_riddles: list = field(default_factory=list)
    solved_riddles: list = field(default_factory=list)
    menu_kind: str = ""
    menu_proactive: bool = False
    menu_index: int = 0
    menu_revision: int = 0
    menu_until: float = 0.0
    menu_note: str = ""
    play_event_id: int = 0
    idle_motion: str = ""
    last_idle_at: float = 0.0
    journey: dict = field(default_factory=dict)
    echo: dict = field(default_factory=dict)
    echo_best: int = 0
    echo_day: str = ""
    echo_wins: int = 0
    scene_serial: int = 0
    room: str = "plain"
    outfit: str = "plain"

    @classmethod
    def new(cls, now):
        return cls(updated_at=now, last_interaction=now, last_nudge_at=now)

    def export(self):
        return asdict(self)

    def advance(self, now):
        if self.menu_kind and now >= self.menu_until:
            # End a game quietly before considering another invitation.
            if self.menu_kind == "echo" or self.menu_kind.startswith("trip_"):
                self.last_interaction = max(self.last_interaction, self.menu_until)
            self.close_menu()
            self.last_idle_at = now
            self.idle_motion = ""
        if now <= self.updated_at:
            return []
        hours = min(now - self.updated_at, MAX_OFFLINE_SECONDS) / 3600
        self.updated_at = now
        self.fullness = bounded(self.fullness - hours * 3)
        self.energy = bounded(self.energy + hours * (34 if self.mode == "sleep" else -2.5))
        self.company = bounded(self.company - hours * 3.5)
        self.joy += (50 - self.joy) * min(1, hours * 1.5)
        completed = []
        if self.focus_phase == "work" and now >= self.focus_until:
            finished_at = self.focus_until
            completed.append(("focus_done", finished_at, self.focus_minutes))
            self.grow(self.focus_minutes * 2, 3 + self.focus_minutes // 5 + (3 if self.echo_best >= 5 else 0), "concentration", 5)
            self.focus_phase = "break"
            self.focus_until += 300
            if now < self.focus_until:
                self.react("focus_stretch", now, 4.8)
                self.speak("自习时间到。我们一起伸个懒腰。", now)
        if self.focus_phase == "break" and now >= self.focus_until:
            self.focus_phase, self.focus_until = "", 0
        return completed

    def grow(self, xp, bond, trait=None, change=0):
        if self.menu_kind in APPEARANCE and self.rewards_at(self.xp) != self.rewards_at(self.xp + xp):
            self.close_menu()
        self.xp += xp
        self.bond = max(0, min(BOND_LIMIT, self.bond + bond))
        if trait:
            score = self.traits[trait]
            self.traits[trait] = bounded(score + change * (1 - score / 125))

    def mood(self, now):
        if self.mode == "sleep":
            return "sleep"
        if now < self.motion_until or (self.scene == "look" and now < self.scene_until):
            return "curious"
        if self.focus_phase == "work":
            return "focus"
        if self.fullness <= 30:
            return "hungry"
        if self.energy <= 28:
            return "tired"
        if now < self.scene_until and self.scene in ("pat", "feed", "play", "happy"):
            return "happy"
        if self.company <= 32:
            return "lonely"
        if now - self.last_interaction >= 45:
            return "bored"
        return "happy" if self.joy >= 65 else "calm"

    def animation(self, now):
        if (self.idle_motion and self.last_idle_at > self.last_interaction and self.is_quiet(now)
                and now < self.last_idle_at + IDLE_MOTION_SECONDS[self.idle_motion]):
            return self.idle_motion, ""
        if self.mode == "sleep":
            return "sleep", ""
        if self.focus_phase == "work":
            return "focus", ""
        if now < self.scene_until:
            if self.scene == "look":
                return ("look" if now < self.motion_until else "wave"), self.direction
            return self.scene, self.direction if self.scene == "wave" else ""
        mood = self.mood(now)
        return ("bored" if mood in {"bored", "lonely", "tired"} else "idle"), ""

    def is_quiet(self, now):
        return (not self.menu_kind and now >= self.scene_until
                and now >= self.message_until and now >= self.motion_until)

    def idle_mode(self):
        if self.mode == "sleep":
            return "sleep"
        return "focus" if self.focus_phase == "work" else "awake"

    def choose_idle_motion(self, rng):
        mode = self.idle_mode()
        if mode == "sleep":
            return "sleep_shift"
        if mode == "focus":
            return "focus_stretch"
        if self.energy <= 28 and self.outfit != "plain":
            return "doze"
        if self.energy <= 28 or self.fullness <= 30:
            return "idle_glance"
        lean = 1 + max(0, self.traits["affection"] - 50) * 0.35
        hop = 1 + max(0, self.traits["curiosity"] - 50) * 0.35
        return rng.choices(("idle_glance", "idle_lean", "idle_hop"), weights=(3, lean, hop))[0]

    def speak(self, text, now, seconds=8):
        self.message = text
        self.message_until = now + seconds

    def react(self, scene, now, seconds=None):
        self.play_event_id = 0
        self.scene_serial += 1
        self.scene = scene
        self.scene_until = now + (seconds or SCENE_SECONDS[scene])

    def play_is_due(self, now):
        return bool(self.play_event_id and now >= self.scene_until)

    def open_menu(self, kind, now, *, proactive=False, note=""):
        self.menu_kind = kind
        self.menu_proactive = proactive
        self.menu_index = 0
        self.menu_note = note
        self.message_until = 0
        self.refresh_menu(now)
        if kind == "study_invite":
            self.react("focus_invite", now)

    def refresh_menu(self, now):
        self.menu_revision += 1
        self.menu_until = now + (QUIZ_TIMEOUT if self.menu_kind in {"riddle", "echo"} or journey.active(self) else MENU_TIMEOUT)

    def close_menu(self):
        if self.menu_kind:
            self.menu_revision += 1
        if self.menu_kind == "study_invite" and self.scene == "focus_invite":
            self.scene_until = 0
        self.menu_kind = ""
        self.menu_note = ""
        self.active_riddle = -1
        self.menu_proactive = False
        self.menu_index = 0
        self.menu_until = 0

    def menu_content(self):
        if journey.active(self):
            return journey.menu(self)
        if self.menu_kind == "echo_win" and self.echo_best < 6:
            return self.menu_note, (("echo", f"挑战 {self.echo_best + 1} 只"), *MENUS["echo_win"][1][1:])
        if self.menu_kind == "riddle":
            question, options, _, _ = RIDDLES[self.active_riddle]
            choices = tuple((f"answer-{i}", f"{letter}. {text}")
                            for i, (letter, text) in enumerate(zip("ABC", options)))
            return question, (*choices, ("back", "先到这里"))
        if self.menu_kind in APPEARANCE:
            choices = APPEARANCE[self.menu_kind]
            name = dict(choices)[getattr(self, self.menu_kind)]
            options = tuple((value, label) for value, label in choices
                            if value == "plain" or self.has_reward(value))
            hint = ""
            if len(options) == 1:
                hint = " · 60 经验解锁新衣" if self.menu_kind == "outfit" else " · 180 经验解锁新场景"
            return f"当前搭配 · {name}{hint}", (*options, ("back", "返回"))
        prompt, options = MENUS.get(self.menu_kind, ("", ()))
        if self.menu_note and self.menu_kind in {"invite", "pat_invite", "study_invite", "greeting"}:
            options = (*options[:-1], *PASTIMES, options[-1])
        return self.menu_note or prompt, options

    def menu_view(self):
        prompt, options = self.menu_content()
        menu = {"kind": self.menu_kind, "revision": self.menu_revision, "prompt": prompt, "selected": self.menu_index,
                "choices": [label for _, label in options]}
        if self.menu_kind == "quote_detail":
            menu["source"] = QUOTES[(self.quote_cursor - 1) % len(QUOTES)].source
        return menu

    def press(self, key, now):
        """Advance the menu, returning an action only on confirmation."""
        self.last_interaction = now
        self.menu_proactive = False
        if not self.menu_kind:
            self.open_menu("activities", now)
        elif key == "center":
            action, label = self.menu_content()[1][self.menu_index]
            if action == "invite" or action in APPEARANCE:
                self.open_menu(action, now)
                return None
            if self.menu_kind in APPEARANCE:
                if action == "back":
                    self.open_menu("activities", now)
                    return None
                setattr(self, self.menu_kind, action)
                self.speak(f"换好啦，{label}。", now, 5)
            elif action == "later":
                self.speak("好呀，你忙。我在这里。", now, 5)
            if action == "quote_info" or action.startswith("answer-"):
                return action
            self.close_menu()
            return action if action in COOLDOWNS or action in PASTIME_ACTIONS or action in {"trip", "echo", "retry", "easy"} else None
        else:
            offset = -1 if key == "left" else 1
            self.menu_index = (self.menu_index + offset) % len(self.menu_content()[1])
            self.refresh_menu(now)
        return None

    def gesture(self, direction, now):
        self.last_interaction = now
        self.direction = direction
        self.motion_until = now + SCENE_SECONDS["look"]
        if self.menu_proactive:
            self.close_menu()
        if (self.mode != "sleep" and self.focus_phase != "work" and not self.menu_kind
                and (now >= self.scene_until or self.scene == "look") and not self.play_event_id):
            duration = SCENE_SECONDS["look"] + (WAVE_SECONDS if self.has_reward("wave") else 0)
            self.react("look", now, duration)
            self.speak(
                "左边有人挥手，我看到啦。" if direction == "left" else "嗨，右边有动静！",
                now, 3,
            )

    def care(self, action, now, minutes=25):
        """Return (accepted, event kind, line). Callers record accepted actions."""
        if action not in COOLDOWNS:
            return False, "", "这个动作还没学会。"
        if now - self.cooldowns.get(action, -100) < COOLDOWNS[action]:
            return False, "", "等我缓一缓。"
        if self.mode == "sleep" and action not in {"sleep", "focus"}:
            return False, "", "小白狐正在睡觉，叫醒它就能继续玩。"
        if self.focus_phase == "work" and action not in {"sleep", "focus"}:
            return False, "", "我陪你自习呢，休息了再玩。"
        if action == "feed" and self.fullness >= 96:
            return False, "", "肚子已经圆圆的了，留着下一口吧。"
        if action == "play" and self.energy <= 15:
            return False, "", "有点累，给我睡一小会儿？"

        self.cooldowns[action] = now
        self.last_interaction = now
        if action == "sleep":
            self.play_event_id = 0
            self.scene_until = 0
            self.focus_phase, self.focus_until = "", 0
            if self.mode == "sleep":
                self.mode = "awake"
                self.react("wake", now)
                return True, "wake", "醒啦！刚才梦到我会飞。"
            self.mode = "sleep"
            return True, "sleep", "我把眼睛闭一会儿，你忙你的。"

        if action == "focus":
            self.play_event_id = 0
            self.scene_until = 0
            self.mode = "awake"
            if self.focus_phase:
                self.focus_phase, self.focus_until = "", 0
                return True, "focus_stop", "好，计时暂停，我们休息一下。"
            self.focus_phase = "work"
            self.focus_minutes = minutes
            self.focus_until = now + minutes * 60
            return True, "focus_start", f"这 {minutes} 分钟，我在旁边陪你。"

        if action == "pat":
            self.company = bounded(self.company + 15)
            self.joy = bounded(self.joy + 12)
            self.grow(4, 3, "affection", 3)
            line = "嗯……这边也摸一下。" if self.bond >= 12 else "刚刚那下挺舒服，再轻一点点。"
        elif action == "feed":
            self.fullness = bounded(self.fullness + 26)
            self.joy = bounded(self.joy + 8)
            self.grow(6, 4, "energy", 2)
            line = "嚼完再说。嗯，好吃！"
        else:
            self.energy = bounded(self.energy - 12)
            self.fullness = bounded(self.fullness - 6)
            self.company = bounded(self.company + 22)
            self.joy = bounded(self.joy + 18)
            line = "看球！这回换你接住它。" if self.outfit != "plain" else "来比谁能先转回来！"
        self.react(action, now)
        return True, action, line

    @staticmethod
    def rewards_at(xp):
        return {reward: label for minimum, rewards in REWARDS.items() if xp >= minimum
                for reward, label in rewards}

    def has_reward(self, reward):
        return reward in self.rewards_at(self.xp)

    def progress(self):
        index = max(i for i, (xp, _) in enumerate(STAGES) if self.xp >= xp)
        base, stage = STAGES[index]
        goal = STAGES[index + 1][0] if index + 1 < len(STAGES) else None
        bond_index = max(i for i, (minimum, _) in enumerate(BOND_LEVELS) if self.bond >= minimum)
        next_bond = BOND_LEVELS[bond_index + 1] if bond_index + 1 < len(BOND_LEVELS) else None
        return {
            "stage": stage, "xp": self.xp, "next": goal,
            "percent": round(100 * (self.xp - base) / (goal - base)) if goal else 100,
            "unlocked": list(self.rewards_at(self.xp)),
            "rewards": [{"xp": minimum, "labels": [label for _, label in rewards]}
                        for minimum, rewards in REWARDS.items()],
            "bond": {
                "value": int(self.bond), "max": BOND_LIMIT, "rank": BOND_LEVELS[bond_index][1],
                "next": {"value": next_bond[0], "rank": next_bond[1]} if next_bond else None,
            },
            "collection": {
                "greetings": [min(self.greeting_cursor, len(GREETINGS)), len(GREETINGS)],
                "jokes": [min(self.joke_cursor, len(JOKES)), len(JOKES)],
                "answered": [len(self.answered_riddles), len(RIDDLES)],
                "solved": [len(self.solved_riddles), len(RIDDLES)],
                "quotes": [min(self.quote_cursor, len(QUOTES)), len(QUOTES)],
            },
        }

    def view(self, now):
        scene, direction = self.animation(now)
        trait = max(self.traits, key=self.traits.get)
        return {
            "needs": [{"key": k, "label": label, "value": round(getattr(self, k))}
                      for k, label in NEEDS.items()],
            "traits": [{"label": label, "value": round(self.traits[k])} for k, label in TRAITS.items()],
            "personality": TRAITS[trait] if self.traits[trait] >= 55 else "性格养成中",
            "bond": round(self.bond),
            "growth": self.progress(),
            "mood": MOODS[self.mood(now)],
            "mode": self.mode,
            "scene": scene,
            "optics": self.optics,
            "motion": self.scene_serial,
            "playElapsed": max(0, now - self.scene_until + SCENE_SECONDS["play"]) if scene == "play" else 0,
            "cooldowns": {key: round(start + COOLDOWNS[key] - now, 2)
                          for key, start in self.cooldowns.items() if key in COOLDOWNS and start + COOLDOWNS[key] > now},
            "menu": self.menu_view(),
            "appearance": {"room": self.room, "outfit": self.outfit},
            "direction": direction,
            "message": self.message if now < self.message_until else "",
            "focus": {
                "phase": self.focus_phase,
                "remaining": max(0, round(self.focus_until - now)),
                "minutes": self.focus_minutes,
            },
        }
