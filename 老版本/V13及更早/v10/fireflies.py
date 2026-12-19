"""Two-sided memory game. One authoritative clock and one answer per menu revision."""

BEAT = 1.55
LEAD = 0.8
LIMIT = 6
SIDES = ("left", "right")
ARROW = {"left": "←", "right": "→"}


def begin(pet, now, rng, *, size=None, repeat=False):
    if repeat:
        path = pet.echo["path"]
    else:
        size = size or min(LIMIT, max(2, pet.echo_best + 1))
        path = [rng.choice(SIDES) for _ in range(size)]
        if size > 2 and len(set(path)) == 1:
            path[-1] = "right" if path[0] == "left" else "left"
    pet.open_menu("echo", now)
    pet.echo = {"start": now, "path": path, "step": 0}
    pet.scene_until = pet.motion_until = 0
    pet.last_interaction = now


def cue(pet, now):
    game = pet.echo
    return int((now - game["start"] - LEAD) // BEAT)


def overlay(pet, now, view):
    view["echo"] = {"best": pet.echo_best, "wins": pet.echo_wins, "limit": LIMIT}
    if pet.menu_kind != "echo":
        return
    game = pet.echo
    count, step, index = len(game["path"]), game["step"], cue(pet, now)
    watching = index < count
    side = game["path"][index] if 0 <= index < count else ""
    view["echo"].update(phase="watch" if watching else "answer", side=side,
                        index=index, step=step, size=count, start=game["start"])
    view["menu"].update(prompt="看萤火，记住左右顺序。" if watching else
                        f"轮到你啦！按顺序点左右。\n已接住 {step} / {count} 只",
                        selected=-1)
    view["mood"] = "记住顺序" if watching else "轮到你了"
    if watching:
        view["scene"], view["direction"] = ("look", side) if side else ("idle", "")


def respond(companion, db, pet, now, key, choice=None):
    """Left/right are direct answers here. The centre key replays the demonstration."""
    game = pet.echo
    if choice is not None:
        key = ("left", "center", "right", "exit")[choice]
    if key == "exit":
        pet.close_menu()
        pet.scene_until = 0
        pet.last_interaction = now
        pet.speak("萤火散开啦，等会儿再来。", now, 4)
        return True
    path, step = game["path"], game["step"]
    if cue(pet, now) < len(path):
        return False
    if key == "center":
        begin(pet, now, companion.rng, repeat=True)
        return True
    pet.last_interaction = now
    pet.refresh_menu(now)
    if path[step] != key:
        tip = "左边" if path[step] == "left" else "右边"
        pet.open_menu("echo_miss", now, note=f"第 {step + 1} 只往{tip}飞啦。\n顺序是 {'  '.join(ARROW[x] for x in path)}")
        pet.react("sad", now, 3)
        return True
    game["step"] += 1
    if game["step"] < len(path):
        pet.direction = key
        pet.motion_until = now + 0.95
        pet.react("look", now, 0.95)
        return True

    previous = pet.progress()
    size = len(path)
    day = companion.day(now)
    record = size > pet.echo_best
    xp, bond = (10 + 2 * size, 6 + size) if record else ((6, 4) if day != pet.echo_day else (0, 0))
    pet.echo_best = max(pet.echo_best, size)
    pet.echo_wins += 1
    pet.echo_day = day
    pet.grow(xp, bond, "concentration", 4 if xp else 0)
    pet.company = min(100, pet.company + 5)
    pet.joy = min(100, pet.joy + 10)
    pet.react("happy", now)
    reward = f"+{xp} 经验 · +{bond} 亲密" if xp else ("今日已领奖，刷新纪录还能再领" if size < LIMIT else "六只都接住啦，今天已领奖")
    skill = {3: "学会追光，玩耍完成多得 2 经验。", 5: "学会倾听，每次完成自习多得 3 亲密。"}.get(size)
    pet.open_menu("echo_win", now, note=f"{'新纪录！' if record else '接住啦！'}{size} 只萤火\n{reward}" +
                  (f"\n{skill}" if record and skill else ""))
    companion.notebook.add_event(db, "echo_win", f"和小白狐接住 {size} 只萤火。" + ("刷新了纪录！" if record else ""),
                                 now, size=size, record=record, xp=xp)
    companion.reward_variety(db, pet, now)
    companion.milestone(db, pet, previous, now)
    return True

