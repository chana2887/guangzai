"""Seven stops. Store an itinerary separately from the souvenir collection.

The client gets the visible scene and choices only. The server resolves each
puzzle and commits the stamp, progress and event together with the pet.
"""
import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Stop:
    room: str
    name: str
    prompt: str
    options: tuple
    gifts: tuple
    outcomes: tuple
    scenes: tuple


STOPS = (
    Stop("meadow", "萤火草地", "风吹散了一小群萤火。我们怎么帮它们？",
         ("追光带路", "搭一盏草灯"), ("萤火星砂", "苇草灯"),
         ("你在前面跑，我用尾巴把落单的光扫回来。", "你把灯放得很低。最小的那只也飞进来了。"),
         ("idle_hop", "idle_lean")),
    Stop("woods", "幽光森林", "树梢挂着一封没有地址的信。",
         ("爬上树梢", "请松鼠帮忙"), ("松针信封", "橡果印章"),
         ("我跳了三次，终于叼住了那封信！", "你留了半颗果仁，松鼠替我们盖了章。"),
         ("idle_hop", "wave")),
    Stop("maple", "秋枫小径", "信上只写着「寄给冬天」。要夹点什么？",
         ("拓下爪印", "夹一片红叶"), ("爪印拓片", "红枫书签"),
         ("我的爪印沾了红泥，你说像一朵小花。", "你挑了最红的叶子。我把秋天夹在信里了。"),
         ("pat", "idle_lean")),
    Stop("snow", "雪山神社", "雪把路埋住了，听，屋檐下有铃声。",
         ("踏雪找铃", "给小鸟暖窝"), ("初雪铃", "绒羽护符"),
         ("我们踩出两行脚印，铃声越来越近。", "你把绒羽垫进窝里，鸟儿给我们指了路。"),
         ("play", "pat")),
    Stop("crystal", "极光冰洞", "冰壁里藏着一段回声。想留下什么声音？",
         ("喊出暗号", "听听心跳"), ("回声晶石", "心音石"),
         ("你喊一声，我应一声。整座洞都学会了。", "你安静下来，我第一次听清了两颗心跳。"),
         ("wave", "idle_lean")),
    Stop("cloudscape", "云端遗迹", "信纸变成了小船。把它送去哪儿？",
         ("追上晚霞", "点亮归途"), ("晚霞帆", "归航星"),
         ("我用尾巴鼓满了帆。晚霞把信染成金色。", "你把星星放在船头。我认出了回家的窗。"),
         ("idle_hop", "happy")),
    Stop("study", "月窗书房", "原来收信人是冬天的我们。最后添一句吧。",
         ("明天再出发", "今晚陪着你"), ("远行邮票", "月光信笺"),
         ("你画了一道弯弯的路线，我在终点添了两只脚印。", "你把信折好，放在我们常坐的那扇窗边。"),
         ("wave", "pat")),
)
TOTAL = len(STOPS)
SIDES = ("left", "right")
NAMES = ("左", "右")
QUIZ = {1, 3, 5}
RECALL = re.compile(r"旅程|旅行|远行|探险|探索|纪念品|明信片|足迹|上次.*(?:去了哪|去哪|带回)|七站|旅途|旅伴|邮戳|结局")


def active(pet):
    return pet.menu_kind.startswith("trip_")


def route(pet):
    return pet.journey.get("route", [])


def current(pet):
    n = len(route(pet))
    return n - 1 if pet.menu_kind == "trip_stamp" or n == TOTAL else n


def ending(choices):
    return "逐风旅伴" if choices.count(0) >= 4 else "守灯旅伴"


def souvenir(choices, index):
    return STOPS[index].gifts[choices[index]]


def entry(pet):
    if pet.mode == "sleep" or pet.focus_phase == "work" or pet.play_event_id:
        return "等我醒来、自习结束或玩完这一轮，再一起出发吧。"
    return ""


def recall(pet, text):
    choices = route(pet)
    if "结局" in text and pet.journey.get("endings"):
        return "我们读过的结局有「" + "」和「".join(pet.journey["endings"]) + "」。"
    for stop in STOPS:
        for index, gift in enumerate(stop.gifts):
            if gift in text:
                if gift in pet.journey.get("found", []):
                    return f"{gift}是我们在{stop.name}选「{stop.options[index]}」带回来的。{stop.outcomes[index]}"
                return f"纪念册里还没有{gift}。去{stop.name}找找吧。"
    if not choices:
        return "信还没寄出呢。一起从萤火草地出发吧！"
    names = [i for i, stop in enumerate(STOPS) if stop.name in text]
    i = names[0] if names else len(choices) - 1
    if i >= len(choices):
        return f"这趟还没到{STOPS[i].name}。下一站是{STOPS[len(choices)].name}。"
    stop, choice = STOPS[i], choices[i]
    note = f"在{stop.name}，我们选了「{stop.options[choice]}」，带回了{stop.gifts[choice]}。"
    if i == TOTAL - 1:
        return note + f"那封信里写着，我们是「{ending(choices)}」。"
    return note + stop.outcomes[choice]


def matches(text):
    return bool(RECALL.search(text) or any(s.name in text or any(g in text for g in s.gifts) for s in STOPS))


def invitation(pet):
    choices = route(pet)
    i = len(choices)
    if not i:
        return ""
    if i == TOTAL:
        return f"「{ending(choices)}」，窗边那封信还在呢。换条路线再走一次吗？"
    return f"上回的{souvenir(choices, i - 1)}我还带着。要去{STOPS[i].name}吗？"


def open_stop(companion, pet, now):
    block = entry(pet)
    if block:
        pet.speak(block, now)
        return False
    pet.last_interaction = now
    pet.motion_until = pet.scene_until = 0
    choices = route(pet)
    i = len(choices)
    if i == TOTAL:
        read_letter(pet, now)
        return True
    if i == 0:
        open_choice(pet, now)
    elif i in QUIZ:
        direction = companion.rng.randrange(2)
        pet.journey["side"] = direction
        pet.direction = SIDES[direction]
        pet.motion_until = now + 2.8
        pet.react("look", now, 2.8)
        tip = {1: "跟着我看的方向走。", 3: "风雪在我看的那边，往反方向走。", 5: "跟我看向同一边，找云梯。"}[i]
        pet.open_menu("trip_track", now, note=f"{STOPS[i].name} · {tip}")
    else:
        # The final question refers back to the beginning of this very trip.
        past = 0 if i == TOTAL - 1 else i - 1
        pet.journey["past"] = past
        pet.journey["swap"] = companion.rng.randrange(2)
        pet.react("think", now, 3.5)
        pet.open_menu("trip_memory", now, note=f"还记得我们从{STOPS[past].name}带走了什么吗？")
    return True


def open_choice(pet, now):
    i = len(route(pet))
    stop = STOPS[i]
    pet.motion_until = 0
    pet.react("idle_lean", now, 3.6)
    pet.open_menu("trip_choice", now, note=stop.prompt)


def menu(pet):
    kind = pet.menu_kind
    if kind == "trip_choice":
        labels = STOPS[len(route(pet))].options
    elif kind == "trip_track":
        labels = ("← 左边", "右边 →", "再看一次")
    elif kind == "trip_memory":
        labels = STOPS[pet.journey["past"]].gifts
        if pet.journey["swap"]:
            labels = labels[::-1]
        labels = (*labels, "给个提示")
    elif kind == "trip_stamp":
        labels = ("读回信",) if len(route(pet)) == TOTAL else ("去下一站",)
    elif kind == "trip_end":
        labels = ("再走一遍",)
    else:
        labels = ("继续旅程",)
    return pet.menu_note, tuple((str(i), text) for i, text in enumerate((*labels, "回家")))


def stamp(companion, db, pet, now, choice):
    previous = pet.progress()
    trip = pet.journey
    choices = trip.setdefault("route", [])
    i = len(choices)
    stop = STOPS[i]
    choices.append(choice)
    gift = stop.gifts[choice]
    found = trip.setdefault("found", [])
    fresh = gift not in found
    if fresh:
        found.append(gift)
    xp, bond = ((16, 8) if choice == 0 else (12, 12)) if fresh else (0, 0)
    line = f"{stop.name} · {stop.options[choice]}，收下{gift}。"
    final = len(choices) == TOTAL
    if final:
        rank = ending(choices)
        endings = trip.setdefault("endings", [])
        if rank not in endings:
            endings.append(rank)
            xp += 18
            bond += 12
        trip["trips"] = trip.get("trips", 0) + 1
        line += f"第 {trip['trips']} 次寄信，读到「{rank}」。"
    pet.grow(xp, bond, "curiosity" if choice == 0 else "affection", 5 if fresh else 0)
    pet.company = min(100, pet.company + (6 if fresh else 0))
    pet.direction = SIDES[choice]
    pet.motion_until = 0
    pet.react(stop.scenes[choice], now, 4.8)
    note = f"{stop.outcomes[choice]}\n{'收下' if fresh else '重温'} · {gift}"
    pet.open_menu("trip_stamp", now, note=note)
    companion.notebook.add_event(db, "trip", line, now, room=stop.room, gift=gift, xp=xp, bond=bond)
    companion.reward_variety(db, pet, now)
    companion.milestone(db, pet, previous, now)


def read_letter(pet, now):
    choices = route(pet)
    letter = ("下次去风还没吹到的地方，我先跑，你跟上。" if ending(choices) == "逐风旅伴"
              else "要是回来得晚了，看看窗边。我会为你留一盏灯。")
    pet.react("happy", now, 4.7)
    pet.open_menu("trip_end", now, note=f"致{ending(choices)}\n还记得那份{souvenir(choices, 0)}吗？{letter}")


def confirm(companion, db, pet, now):
    index = pet.menu_index
    kind = pet.menu_kind
    pet.last_interaction = now
    if index == len(menu(pet)[1]) - 1:
        pet.close_menu()
        pet.motion_until = pet.scene_until = 0
        pet.speak("我把走过的路标好了，下次接着走。", now, 4)
        return True
    if kind == "trip_choice":
        stamp(companion, db, pet, now, index)
    elif kind == "trip_track":
        side = pet.journey["side"]
        if index == (side ^ (len(route(pet)) == 3)):
            open_choice(pet, now)
        else:
            pet.direction = SIDES[side]
            pet.motion_until = now + 2.8
            pet.react("look", now, 2.8)
            hint = "雪在" if len(route(pet)) == 3 else "路在"
            suffix = "，换另一边走！" if len(route(pet)) == 3 else "，跟我走。"
            pet.open_menu(kind, now, note=f"{hint}{NAMES[side]}边{suffix}")
    elif kind == "trip_memory":
        past = pet.journey["past"]
        if index == (route(pet)[past] ^ pet.journey["swap"]):
            open_choice(pet, now)
        else:
            gift = souvenir(route(pet), past)
            pet.react("think", now, 3.5)
            pet.open_menu(kind, now, note=f"翻翻口袋……{gift}还在里面呢。")
    elif kind == "trip_stamp" and len(route(pet)) == TOTAL:
        read_letter(pet, now)
    else:
        if kind == "trip_end":
            pet.journey["route"] = []
        return open_stop(companion, pet, now)
    return True


def overlay(pet, view, now):
    trip, choices = pet.journey, route(pet)
    cursor = current(pet)
    visiting = active(pet) and pet.menu_kind != "trip_invite"
    if visiting:
        view["mood"] = f"{cursor + 1} / {TOTAL}"
        view["appearance"]["room"] = STOPS[cursor].room
        if pet.menu_kind == "trip_track":
            # Keep a visible cue for reduced-motion displays and late arrivals.
            view["guide"] = SIDES[trip["side"]]
    view["trip"] = {
        "index": cursor, "visiting": visiting, "completed": len(choices),
        "trips": trip.get("trips", 0), "endings": trip.get("endings", []),
        "count": len(trip.get("found", [])),
        "stops": [{"room": s.room, "name": s.name,
                   "found": [g for g in s.gifts if g in trip.get("found", [])],
                   "gift": s.gifts[choices[i]] if i < len(choices) else "",
                   "note": s.outcomes[choices[i]] if i < len(choices) else ""}
                  for i, s in enumerate(STOPS)],
    }
