# Ready-made routines (E4-S18): plans anyone can switch to from the Plan
# page, in both builds. Each one is written for Fitness OS (Nov 2026) in
# the same shape as content/starter_plan.json, then built into the app's
# session format by gym_program.build_program(). Gym moves must be in
# content/gym_exercises.py; the home routine uses bodyweight moves only.
#
# Coaching rules (coach review, COA-08..10): beginners at RIR 2-3 and
# sessions of about 45 minutes; intermediates at RIR 1-3. Nothing to
# failure.

import json
from pathlib import Path

from content.gym_program import SESSION_FOCUS, SESSION_LABELS, build_program, load_plan

DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]


def ex(name, sets, reps, rest, group, rir="2-3", note=None, warm_up=False):
    item = {"name": name, "sets": sets, "reps": reps, "rest": rest, "rir": rir, "type": "normal", "group": group}
    if warm_up:
        item.update({"warm_up_sets": "2", "warm_up_reps": "8", "warm_up_rest": "1m", "warm_up_pct": "50-80"})
    if note:
        item["note"] = note
    return item


def body(name, sets, reps, group, rest="45s", note=None):
    """A bodyweight move: reps only, no weight."""
    item = {"name": name, "sets": sets, "reps": reps, "rest": rest, "type": "normal", "group": group, "bodyweight": True}
    if note:
        item["note"] = note
    return item


GYM_WARM_UP = [
    {"name": "Glute Bridge", "sets": 1, "reps": "12", "rest": "20s"},
    {"name": "Dead Bug", "sets": 1, "reps": "8 per side", "rest": "20s"},
    {"name": "Push-up", "sets": 1, "reps": "8", "rest": "30s", "note": "From the knees is fine."},
]
HOME_WARM_UP = [
    {"name": "Jog in place", "sets": 1, "reps": "1 min", "rest": "15s"},
    {"name": "Arm circles", "sets": 1, "reps": "10 each way", "rest": "15s"},
    {"name": "Bodyweight Squat", "sets": 1, "reps": "10", "rest": "20s"},
]


def session(items, warm_up=GYM_WARM_UP, pre="5 min easy walk or bike"):
    return {"pre_cardio": pre, "blocks": [{"phase": "warm_up", "items": warm_up}, {"phase": "rest", "rest": "1m"}, {"phase": "work", "items": items}]}


def week(plan):
    """{'sunday': 'push', ...} -> the 7-day schedule, rest on the others."""
    return [{"day": d, "plan_day": i + 1, "session": plan.get(d, "rest"), "cardio_after": None} for i, d in enumerate(DAYS)]


def routine(rid, name, about, level, place, labels, focus, plan, sessions, rir_note):
    return {
        "id": rid,
        "name": name,
        "about": about,
        "level": level,
        "place": place,
        "days": sum(1 for s in plan.values() if s != "rest"),
        "source": "A general plan written for Fitness OS (2026-11).",
        "week_starts": "sunday",
        "session_time": "07:00",
        "tempo": "2010",
        "tempo_note": "Every exercise: 2 s down, no pause, 1 s up, no pause at the top.",
        "glossary": {
            "RIR": "How many more good reps you could still do when you stop a set. " + rir_note,
            "tempo": "Seconds for each part of a rep: down, pause, up, pause.",
        },
        "general_notes": ["Warm up with light weights first.", "Add weight when every set reaches the top of the rep range."],
        "labels": labels,
        "focus": focus,
        "schedule": week(plan),
        "cardio": {},
        "sessions": sessions,
    }


UPPER_LOWER = routine(
    "upper-lower-4", "Upper / lower, 4 days",
    "Upper body and lower body twice a week each. For people who have trained for a few months.",
    "intermediate", "gym",
    {"upper_a": "Upper A", "lower_a": "Lower A", "upper_b": "Upper B", "lower_b": "Lower B"},
    {"upper_a": "Bench press, rows, shoulders, arms", "lower_a": "Squat, hamstrings, calves, core",
     "upper_b": "Incline press, pull-ups, side delts, arms", "lower_b": "Deadlift, leg press, calves, core"},
    {"sunday": "upper_a", "monday": "lower_a", "wednesday": "upper_b", "thursday": "lower_b"},
    {
        "upper_a": session([
            ex("Bench Press", 3, "6-8", "2-3m", "Chest", "1-3", warm_up=True),
            ex("Seated Cable Row", 3, "8-10", "2m", "Back", "1-3"),
            ex("Overhead Press", 2, "8-10", "2m", "Shoulders", "1-3"),
            ex("Lat Pulldown", 2, "10-12", "1.5m", "Back", "1-3"),
            ex("Dumbbell Curl", 2, "10-12", "1m", "Arms", "1-2"),
            ex("Triceps Pushdown", 2, "10-12", "1m", "Arms", "1-2"),
        ]),
        "lower_a": session([
            ex("Back Squat", 3, "6-8", "2-3m", "Legs", "1-3", warm_up=True),
            ex("Romanian Deadlift", 3, "8-10", "2m", "Legs", "1-3"),
            ex("Leg Curl", 2, "10-12", "1.5m", "Legs", "1-2"),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs", "1-2"),
            ex("Plank", 2, "30-45s", "45s", "Core"),
        ]),
        "upper_b": session([
            ex("Incline Dumbbell Press", 3, "8-10", "2m", "Chest", "1-3", warm_up=True),
            ex("Pull-up", 3, "6-10", "2m", "Back", "1-3", note="Use the assisted machine or a band if you need to."),
            ex("Bent-over Row", 3, "8-10", "2m", "Back", "1-3"),
            ex("Lateral Raise", 3, "12-15", "1m", "Shoulders", "1-2"),
            ex("Hammer Curl", 2, "10-12", "1m", "Arms", "1-2"),
            ex("1-Arm Overhead Cable Extension", 2, "10-12", "1m", "Arms", "1-2"),
        ]),
        "lower_b": session([
            ex("Deadlift", 3, "5", "3m", "Legs", "2-3", warm_up=True),
            ex("Leg Press", 3, "10-12", "2m", "Legs", "1-3"),
            ex("Leg Extension", 2, "12-15", "1m", "Legs", "1-2"),
            ex("Seated Calf Raise", 3, "12-15", "1m", "Legs", "1-2"),
            ex("Cable Crunch", 2, "12-15", "1m", "Core", "1-2"),
        ]),
    },
    "Stop each set with 1-3 left.",
)

PPL = routine(
    "ppl-3", "Push / pull / legs, 3 days",
    "Pushing muscles, pulling muscles and legs on their own days. Run it twice a week with My week when you want 6 days.",
    "beginner", "gym",
    {"push": "Push", "pull": "Pull", "legs": "Legs"},
    {"push": "Chest, shoulders, triceps", "pull": "Back, rear delts, biceps", "legs": "Quads, hamstrings, glutes, calves"},
    {"sunday": "push", "tuesday": "pull", "thursday": "legs"},
    {
        "push": session([
            ex("Bench Press", 3, "6-8", "2-3m", "Chest", warm_up=True),
            ex("Overhead Press", 3, "8-10", "2m", "Shoulders"),
            ex("Incline Dumbbell Press", 2, "8-12", "1.5m", "Chest"),
            ex("Lateral Raise", 3, "12-15", "1m", "Shoulders"),
            ex("Triceps Pushdown", 3, "10-12", "1m", "Arms"),
        ]),
        "pull": session([
            ex("Lat Pulldown", 3, "8-10", "2m", "Back", warm_up=True),
            ex("Seated Cable Row", 3, "8-12", "2m", "Back"),
            ex("Face Pull", 3, "12-15", "1m", "Shoulders"),
            ex("Dumbbell Curl", 3, "10-12", "1m", "Arms"),
            ex("Hammer Curl", 2, "10-12", "1m", "Arms"),
        ]),
        "legs": session([
            ex("Back Squat", 3, "6-8", "2-3m", "Legs", warm_up=True),
            ex("Romanian Deadlift", 3, "8-10", "2m", "Legs"),
            ex("Leg Press", 2, "10-12", "2m", "Legs"),
            ex("Leg Curl", 2, "10-12", "1.5m", "Legs"),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs"),
        ]),
    },
    "Stop each set with 2-3 left.",
)

BODY_PART = routine(
    "body-part-5", "One muscle a day, 5 days",
    "A body-part split: chest, back, legs, shoulders and arms each get their own day.",
    "intermediate", "gym",
    {"chest": "Chest", "back": "Back", "legs": "Legs", "shoulders": "Shoulders", "arms": "Arms"},
    {"chest": "Flat and incline presses, flyes", "back": "Pulldowns, rows, lower back",
     "legs": "Squat, hinge, quads, hamstrings, calves", "shoulders": "Overhead press, side and rear delts, core",
     "arms": "Biceps, triceps, forearms"},
    {"sunday": "chest", "monday": "back", "tuesday": "legs", "thursday": "shoulders", "friday": "arms"},
    {
        "chest": session([
            ex("Bench Press", 4, "6-8", "2-3m", "Chest", "1-3", warm_up=True),
            ex("Incline Dumbbell Press", 3, "8-10", "2m", "Chest", "1-3"),
            ex("Fly Machine", 3, "10-12", "1.5m", "Chest", "1-2"),
            ex("Push-up", 2, "10-15", "1m", "Chest", "1-2"),
        ]),
        "back": session([
            ex("Lat Pulldown", 4, "8-10", "2m", "Back", "1-3", warm_up=True),
            ex("Seated Cable Row", 3, "8-12", "2m", "Back", "1-3"),
            ex("Bent-over Row", 3, "8-10", "2m", "Back", "1-3"),
            ex("45° Hip Extension", 2, "10-12", "1.5m", "Back", "2-3"),
        ]),
        "legs": session([
            ex("Back Squat", 4, "6-8", "2-3m", "Legs", "1-3", warm_up=True),
            ex("Romanian Deadlift", 3, "8-10", "2m", "Legs", "1-3"),
            ex("Leg Extension", 3, "12-15", "1m", "Legs", "1-2"),
            ex("Leg Curl", 3, "10-12", "1m", "Legs", "1-2"),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs", "1-2"),
        ]),
        "shoulders": session([
            ex("Overhead Press", 4, "6-8", "2-3m", "Shoulders", "1-3", warm_up=True),
            ex("Lateral Raise", 4, "12-15", "1m", "Shoulders", "1-2"),
            ex("Kneeling Cable Lateral Raise", 2, "12-15", "1m", "Shoulders", "1-2"),
            ex("Face Pull", 3, "12-15", "1m", "Shoulders", "1-2"),
            ex("Cable Crunch", 3, "12-15", "1m", "Core", "1-2"),
        ]),
        "arms": session([
            ex("Dumbbell Curl", 3, "10-12", "1m", "Arms", "1-2", warm_up=True),
            ex("Triceps Pushdown", 3, "10-12", "1m", "Arms", "1-2"),
            ex("Hammer Curl", 3, "10-12", "1m", "Arms", "1-2"),
            ex("1-Arm Overhead Cable Extension", 3, "10-12", "1m", "Arms", "1-2"),
            ex("Preacher Curl Machine", 2, "12-15", "1m", "Arms", "1-2"),
        ]),
    },
    "Stop each set with 1-3 left.",
)

FULL_BODY_3 = routine(
    "full-body-3", "Full body, 3 days",
    "Your whole body three times a week, with heavier main lifts. Each muscle gets work 3 times a week. For people who have trained before.",
    "intermediate", "gym",
    {"fb_a": "Full body A", "fb_b": "Full body B", "fb_c": "Full body C"},
    {"fb_a": "Squat, bench press, rows, hamstrings", "fb_b": "Romanian deadlift, overhead press, pulldown, arms",
     "fb_c": "Deadlift, incline press, pull-ups, calves"},
    {"sunday": "fb_a", "tuesday": "fb_b", "thursday": "fb_c"},
    {
        "fb_a": session([
            ex("Back Squat", 3, "6-8", "2-3m", "Legs", "1-3", warm_up=True),
            ex("Bench Press", 3, "6-8", "2-3m", "Chest", "1-3"),
            ex("Seated Cable Row", 3, "8-10", "2m", "Back", "1-3"),
            ex("Lateral Raise", 2, "12-15", "1m", "Shoulders", "1-2"),
            ex("Leg Curl", 2, "10-12", "1m", "Legs", "1-2"),
            ex("Plank", 2, "30-45s", "45s", "Core"),
        ]),
        "fb_b": session([
            ex("Romanian Deadlift", 3, "8-10", "2m", "Legs", "1-3", warm_up=True),
            ex("Overhead Press", 3, "8-10", "2m", "Shoulders", "1-3"),
            ex("Lat Pulldown", 3, "8-10", "2m", "Back", "1-3"),
            ex("Leg Press", 2, "10-12", "2m", "Legs", "1-3"),
            ex("Dumbbell Curl", 2, "10-12", "1m", "Arms", "1-2"),
            ex("Triceps Pushdown", 2, "10-12", "1m", "Arms", "1-2"),
        ]),
        "fb_c": session([
            ex("Deadlift", 3, "5", "3m", "Legs", "2-3", warm_up=True),
            ex("Incline Dumbbell Press", 3, "8-10", "2m", "Chest", "1-3"),
            ex("Pull-up", 3, "6-10", "2m", "Back", "1-3", note="Use the assisted machine or a band if you need to."),
            ex("Leg Extension", 2, "12-15", "1m", "Legs", "1-2"),
            ex("Face Pull", 2, "12-15", "1m", "Shoulders", "1-2"),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs", "1-2"),
        ]),
    },
    "Stop each set with 1-3 left.",
)

FULL_BODY_2 = {
    **FULL_BODY_3,
    "id": "full-body-2", "name": "Full body, 2 days",
    "about": "Your whole body twice a week: the best use of 2 days. For people who have trained before.",
    "labels": {k: v for k, v in FULL_BODY_3["labels"].items() if k != "fb_c"},
    "focus": {k: v for k, v in FULL_BODY_3["focus"].items() if k != "fb_c"},
    "schedule": week({"sunday": "fb_a", "wednesday": "fb_b"}),
    "sessions": {k: v for k, v in FULL_BODY_3["sessions"].items() if k != "fb_c"},
    "days": 2,
}

UL_PPL = routine(
    "ul-ppl-5", "Upper / lower / push / pull / legs, 5 days",
    "Upper and lower body early in the week, then push, pull and legs. Each muscle about twice a week. For people who have trained for a few months.",
    "intermediate", "gym",
    {"upper": "Upper", "lower": "Lower", "push": "Push", "pull": "Pull", "legs": "Legs"},
    {"upper": UPPER_LOWER["focus"]["upper_a"], "lower": UPPER_LOWER["focus"]["lower_a"],
     "push": PPL["focus"]["push"], "pull": PPL["focus"]["pull"], "legs": PPL["focus"]["legs"]},
    {"sunday": "upper", "monday": "lower", "wednesday": "push", "thursday": "pull", "friday": "legs"},
    {
        "upper": UPPER_LOWER["sessions"]["upper_a"],
        "lower": UPPER_LOWER["sessions"]["lower_a"],
        "push": PPL["sessions"]["push"],
        "pull": PPL["sessions"]["pull"],
        "legs": PPL["sessions"]["legs"],
    },
    "Stop each set with 1-3 left.",
)

HOME = routine(
    "home-3", "Home, no equipment, 3 days",
    "Full body with your own body weight. No gym and no weights needed.",
    "beginner", "home",
    {"home_a": "Home A", "home_b": "Home B", "home_c": "Home C"},
    {"home_a": "Push-ups, squats, back, core", "home_b": "Lunges, hinge, shoulders, core", "home_c": "Split squats, push-ups, glutes, core"},
    {"sunday": "home_a", "tuesday": "home_b", "thursday": "home_c"},
    {
        "home_a": session([
            body("Push-up", 3, "8-15", "Chest", note="From the knees is fine."),
            body("Bodyweight Squat", 3, "15-20", "Legs"),
            body("Superman Row", 3, "12-15", "Back"),
            body("Glute Bridge", 3, "12-15", "Legs"),
            body("Plank", 2, "30-45s", "Core"),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
        "home_b": session([
            body("Walking Lunge", 3, "10 per leg", "Legs"),
            body("Pike Push-up", 3, "6-10", "Shoulders"),
            body("Single-leg Romanian Deadlift", 3, "8-10 per leg", "Legs"),
            body("Reverse Snow Angel", 3, "12-15", "Back"),
            body("Side Plank", 2, "20-30s per side", "Core"),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
        "home_c": session([
            body("Bulgarian Split Squat", 3, "8-12 per leg", "Legs", note="Back foot on a chair or sofa."),
            body("Decline Push-up", 3, "6-12", "Chest", note="Feet on a chair."),
            body("Glute Bridge March", 3, "10 per side", "Legs"),
            body("Calf Raise", 3, "15-20", "Legs"),
            body("Dead Bug", 2, "8 per side", "Core"),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
    },
    "Stop each set with 2-3 left.",
)

_STARTER = json.loads(Path(__file__).with_name("starter_plan.json").read_text(encoding="utf-8"))
FULL_BODY = {
    **_STARTER,
    "about": "Your whole body three times a week. The best start if you are new to the gym.",
    "level": "beginner",
    "place": "gym",
    "days": sum(1 for d in _STARTER["schedule"] if d["session"] != "rest"),
}
# Two days: full body A and B, three days apart.
_TWO = {"sunday": "full_a", "wednesday": "full_b"}
STARTER_2 = {
    **FULL_BODY,
    "id": "starter-2",
    "name": "Starter full body, 2 days",
    "about": "Your whole body twice a week. The best start if you are new to the gym and have 2 days.",
    "schedule": [{**d, "session": _TWO.get(d["day"], "rest"), "cardio_after": None} for d in _STARTER["schedule"]],
    "labels": {k: v for k, v in _STARTER["labels"].items() if k in _TWO.values()},
    "focus": {k: v for k, v in _STARTER["focus"].items() if k in _TWO.values()},
    "sessions": {k: v for k, v in _STARTER["sessions"].items() if k in _TWO.values()},
    "days": 2,
}

# The Upper / Lower / Push / Pull / Leg plan from content/trainer_plan.json:
# slow tempo, warm-up ramps and 10 min cycling after four of the sessions.
# Its id stays "ul-ppl" so plans already started from it still find it.
_ULPPL_FILE = load_plan("trainer_plan.json")
UL_PPL_TEMPO = {
    **_ULPPL_FILE,
    "id": "ul-ppl",
    "name": "Upper / lower / push / pull / leg, 5 days, slow tempo",
    "about": "Upper and lower body early in the week, then push, pull and legs, at a slow 3-0-1-0 tempo with warm-up sets and 10 min cycling after most sessions. For people who have trained for a few months.",
    "level": "intermediate",
    "place": "gym",
    "labels": SESSION_LABELS,
    "focus": SESSION_FOCUS,
    "days": sum(1 for d in _ULPPL_FILE["schedule"] if d["session"] != "rest"),
}

# ── More ready-made routines (RT-2, Nov 2026) ─────────────────────────────
# Well-known kinds of plan, written for Tafra in our own words and named
# by what they are (no programme brand names). Sets, reps and rest only.

def timed(name, sets, secs, rest, group, note=None):
    """A timed bodyweight or cardio bout: '60s' plays as a hold, the rest
    after it is the walk or easy part."""
    return body(name, sets, secs, group, rest=rest, note=note)


STRENGTH_5X5 = routine(
    "strength-5x5", "Barbell strength 5x5, 3 days",
    "Three big barbell lifts a session, five sets of five, more weight each time every set gets all five reps. Day A comes twice a week and Day B once; swap them with Move on Plan to even it out. Sessions run about an hour.",
    "beginner", "gym",
    {"five_a": "Day A", "five_b": "Day B"},
    {"five_a": "Squat, bench press, row", "five_b": "Squat, overhead press, deadlift"},
    {"sunday": "five_a", "tuesday": "five_b", "thursday": "five_a"},
    {
        "five_a": session([
            ex("Back Squat", 5, "5", "3m", "Legs", warm_up=True, note="Add 2.5 kg next time when all 5 sets get 5 reps."),
            ex("Bench Press", 5, "5", "3m", "Chest", warm_up=True),
            ex("Bent-over Row", 5, "5", "2m", "Back"),
        ]),
        "five_b": session([
            ex("Back Squat", 5, "5", "3m", "Legs", warm_up=True),
            ex("Overhead Press", 5, "5", "3m", "Shoulders", warm_up=True),
            ex("Deadlift", 1, "5", "3m", "Legs", warm_up=True, note="One hard set of 5 after the warm-up sets."),
        ]),
    },
    "Stop each set with 2-3 good reps left; a slow, grinding rep means stop.",
)

STRENGTH_SIZE = routine(
    "strength-size-4", "Strength and size, 4 days",
    "Two heavy days for strength and two lighter days with more reps for muscle, upper and lower body each.",
    "intermediate", "gym",
    {"heavy_upper": "Heavy upper", "heavy_lower": "Heavy lower", "size_upper": "Size upper", "size_lower": "Size lower"},
    {"heavy_upper": "Bench, row, press, pull-ups", "heavy_lower": "Squat, deadlift, leg press, calves",
     "size_upper": "Incline press, pulldown, raises, arms", "size_lower": "Leg press, lunges, curls, calves"},
    {"sunday": "heavy_upper", "monday": "heavy_lower", "wednesday": "size_upper", "thursday": "size_lower"},
    {
        "heavy_upper": session([
            ex("Bench Press", 4, "4-6", "3m", "Chest", warm_up=True),
            ex("Bent-over Row", 4, "4-6", "3m", "Back"),
            ex("Overhead Press", 3, "5-8", "2-3m", "Shoulders"),
            ex("Pull-up", 3, "5-8", "2m", "Back", note="Use the assisted machine or a band if you need to."),
            ex("Dumbbell Curl", 2, "8-10", "1m", "Arms", "1-2"),
        ]),
        "heavy_lower": session([
            ex("Back Squat", 4, "4-6", "3m", "Legs", warm_up=True),
            ex("Deadlift", 3, "4-6", "3m", "Legs", "2-3", warm_up=True),
            ex("Leg Press", 3, "8-10", "2m", "Legs"),
            ex("Standing Calf Raise", 3, "8-10", "1m", "Legs", "1-2"),
        ]),
        "size_upper": session([
            ex("Incline Dumbbell Press", 3, "8-12", "1.5m", "Chest", "1-2", warm_up=True),
            ex("Lat Pulldown", 3, "8-12", "1.5m", "Back", "1-2"),
            ex("Seated Cable Row", 3, "10-12", "1.5m", "Back", "1-2"),
            ex("Lateral Raise", 3, "12-15", "1m", "Shoulders", "1-2"),
            ex("Hammer Curl", 2, "10-12", "1m", "Arms", "1-2"),
            ex("Triceps Pushdown", 2, "10-12", "1m", "Arms", "1-2"),
        ]),
        "size_lower": session([
            ex("Leg Press", 3, "10-15", "2m", "Legs", "1-2", warm_up=True),
            ex("Walking Lunge", 3, "10 per leg", "1.5m", "Legs", "1-2"),
            ex("Romanian Deadlift", 3, "8-12", "2m", "Legs", "1-3"),
            ex("Leg Curl", 3, "10-15", "1m", "Legs", "1-2"),
            ex("Seated Calf Raise", 3, "12-15", "1m", "Legs", "1-2"),
        ]),
    },
    "Heavy days stop with 2-3 left; size days can go to 1-2.",
)

THREE_TIER = routine(
    "three-tier-4", "Three-tier strength, 4 days",
    "Each day starts with one heavy lift for a few reps, then a second lift for medium reps, then light work for high reps. A common next step after 5x5.",
    "intermediate", "gym",
    {"tier_a1": "Squat day", "tier_b1": "Press day", "tier_a2": "Bench day", "tier_b2": "Deadlift day"},
    {"tier_a1": "Heavy squat, bench, pulldown", "tier_b1": "Heavy press, Romanian deadlift, row",
     "tier_a2": "Heavy bench, leg press, pulldown", "tier_b2": "Heavy deadlift, press, row"},
    {"sunday": "tier_a1", "monday": "tier_b1", "wednesday": "tier_a2", "friday": "tier_b2"},
    {
        "tier_a1": session([
            ex("Back Squat", 5, "3", "3m", "Legs", "2-3", warm_up=True, note="Heavy: 5 sets of 3."),
            ex("Bench Press", 3, "10", "2m", "Chest", "1-3", note="Medium: 3 sets of 10."),
            ex("Lat Pulldown", 3, "15", "1m", "Back", "1-2", note="Light: 3 sets of 15."),
        ]),
        "tier_b1": session([
            ex("Overhead Press", 5, "3", "3m", "Shoulders", "2-3", warm_up=True),
            ex("Romanian Deadlift", 3, "10", "2m", "Legs", "1-3", warm_up=True),
            ex("Seated Cable Row", 3, "15", "1m", "Back", "1-2"),
        ]),
        "tier_a2": session([
            ex("Bench Press", 5, "3", "3m", "Chest", "2-3", warm_up=True),
            ex("Leg Press", 3, "10", "2m", "Legs", "1-3"),
            ex("Lat Pulldown", 3, "15", "1m", "Back", "1-2"),
        ]),
        "tier_b2": session([
            ex("Deadlift", 5, "3", "3m", "Legs", "2-3", warm_up=True),
            ex("Overhead Press", 3, "10", "2m", "Shoulders", "1-3"),
            ex("Seated Cable Row", 3, "15", "1m", "Back", "1-2"),
        ]),
    },
    "Heavy sets stop with 2-3 left; the light ones can go to 1-2.",
)

BAR_AND_FLOOR = routine(
    "bar-floor-3", "Pull-up bar and floor, 3 days",
    "Bodyweight strength with a pull-up bar: pulling, pushing, legs and core, each move with an easier and a harder version.",
    "beginner", "home",
    {"bar_a": "Bar A", "bar_b": "Bar B", "bar_c": "Bar C"},
    {"bar_a": "Pull-ups, push-ups, squats, core", "bar_b": "Rows, dips, lunges, hanging core",
     "bar_c": "Chin-ups, pike push-ups, split squats, hinge"},
    {"sunday": "bar_a", "tuesday": "bar_b", "thursday": "bar_c"},
    {
        "bar_a": session([
            body("Pull-up", 3, "3-8", "Back", rest="2m", note="Can't do one yet? Step up on a box and lower slowly over 5 seconds."),
            body("Push-up", 3, "8-15", "Chest", rest="1.5m", note="From the knees is fine."),
            body("Bodyweight Squat", 3, "15-20", "Legs", rest="1m"),
            body("Hollow Hold", 3, "20-30s", "Core", rest="45s"),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
        "bar_b": session([
            body("Inverted Row", 3, "6-12", "Back", rest="1.5m", note="Under a low bar or a sturdy table, body stiff."),
            body("Chair Dip", 3, "6-12", "Arms", rest="1.5m", note="Hands on a chair behind you, knees bent to make it easier."),
            body("Walking Lunge", 3, "10 per leg", "Legs", rest="1m"),
            body("Hanging Knee Raise", 3, "6-12", "Core", rest="1m", note="No swinging: lift the knees, lower slowly."),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
        "bar_c": session([
            body("Chin-up", 3, "3-8", "Back", rest="2m", note="Palms towards you. Lower slowly if you can't pull up yet."),
            body("Pike Push-up", 3, "6-10", "Shoulders", rest="1.5m"),
            body("Bulgarian Split Squat", 3, "8-12 per leg", "Legs", rest="1m", note="Back foot on a chair or sofa."),
            body("Single-leg Romanian Deadlift", 3, "8-10 per leg", "Legs", rest="1m"),
            body("Side Plank", 2, "20-30s per side", "Core", rest="30s"),
        ], HOME_WARM_UP, "5 min brisk walk or jog in place"),
    },
    "Stop each set with 2-3 left.",
)

CIRCUIT_20 = routine(
    "circuit-20", "20-minute circuit, 3 days",
    "Short and sweaty, no equipment: 40 seconds on, 20 seconds off, three rounds of each move. For busy days and travel.",
    "beginner", "home",
    {"circuit_a": "Circuit A", "circuit_b": "Circuit B", "circuit_c": "Circuit C"},
    {"circuit_a": "Squats, push-ups, climbers, plank", "circuit_b": "Lunges, star jumps, rows, glutes",
     "circuit_c": "Jump squats, push-ups, bridges, core"},
    {"sunday": "circuit_a", "tuesday": "circuit_b", "thursday": "circuit_c"},
    {
        "circuit_a": session([
            timed("Bodyweight Squat", 3, "40s", "20s", "Legs"),
            timed("Push-up", 3, "40s", "20s", "Chest", note="Keep moving for the 40 s; knees down is fine."),
            timed("Mountain Climbers", 3, "40s", "20s", "Core"),
            timed("Superman Row", 3, "40s", "20s", "Back"),
            timed("Plank", 3, "40s", "20s", "Core"),
        ], HOME_WARM_UP, "3 min jog in place"),
        "circuit_b": session([
            timed("Walking Lunge", 3, "40s", "20s", "Legs"),
            timed("Star Jump", 3, "40s", "20s", "Legs", note="Step it out instead of jumping if you need to."),
            timed("Reverse Snow Angel", 3, "40s", "20s", "Back"),
            timed("Glute Bridge", 3, "40s", "20s", "Legs"),
            timed("Dead Bug", 3, "40s", "20s", "Core"),
        ], HOME_WARM_UP, "3 min jog in place"),
        "circuit_c": session([
            timed("Jump Squat", 3, "40s", "20s", "Legs", note="Land softly; plain squats are fine."),
            timed("Push-up", 3, "40s", "20s", "Chest"),
            timed("Glute Bridge March", 3, "40s", "20s", "Legs"),
            timed("Mountain Climbers", 3, "40s", "20s", "Core"),
            timed("Side Plank", 3, "20s per side", "20s", "Core"),
        ], HOME_WARM_UP, "3 min jog in place"),
    },
    "Keep a pace you could hold for all three rounds.",
)

WALK_TO_RUN = routine(
    "walk-to-run-3", "Walk to run, 3 days",
    "From walking toward running non-stop. Each run is a timed bout and the rest between is a brisk walk. When you finish every run, the next ones are 5 seconds longer, so it builds slowly, over months.",
    "beginner", "home",
    {"run_a": "Run A", "run_b": "Run B", "run_c": "Run C"},
    {"run_a": "Short runs, walk between", "run_b": "Medium runs, walk between", "run_c": "Longer runs, walk between"},
    {"sunday": "run_a", "tuesday": "run_b", "thursday": "run_c"},
    {
        "run_a": session([
            timed("Easy Run", 8, "60-120s", "90s", "Legs", note="Walk briskly during the rest. Run slow enough to talk."),
        ], HOME_WARM_UP, "5 min brisk walk"),
        "run_b": session([
            timed("Easy Run", 6, "90-180s", "2m", "Legs", note="Walk briskly during the rest."),
        ], HOME_WARM_UP, "5 min brisk walk"),
        "run_c": session([
            timed("Easy Run", 5, "120-300s", "2m", "Legs", note="Walk briskly during the rest. Once these reach 5 min, try 20 min without stopping."),
        ], HOME_WARM_UP, "5 min brisk walk"),
    },
    "Easy pace: you can still talk in short sentences.",
)

CARDIO_FITNESS = routine(
    "cardio-fitness-3", "Cardio fitness, 3 days",
    "Two easy days at a pace you can talk at, for the heart, and one short day of hard intervals on a bike or rower.",
    "beginner", "gym",
    {"easy_a": "Easy cardio A", "hard": "Intervals", "easy_b": "Easy cardio B"},
    {"easy_a": "25 min easy, bike or brisk walk", "hard": "Bike or rower, 30 s hard", "easy_b": "25 min easy, rower or incline walk"},
    {"sunday": "easy_a", "tuesday": "hard", "thursday": "easy_b"},
    {
        "easy_a": session([
            timed("Easy Bike", 5, "300s", "15s", "Legs", note="Keep pedalling through the rest. You can talk in full sentences."),
        ], HOME_WARM_UP, "3 min easy pace"),
        "hard": session([
            timed("Bike Sprint", 8, "30s", "90s", "Legs", note="Hard for 30 s, then pedal easy. A rower works the same way."),
        ], HOME_WARM_UP, "5 min easy pace"),
        "easy_b": session([
            timed("Easy Row", 5, "300s", "15s", "Back", note="Easy pace through the rest. An incline walk works too."),
        ], HOME_WARM_UP, "3 min easy pace"),
    },
    "Easy days stay easy; only the intervals are hard.",
)

PADEL_STRENGTH = routine(
    "padel-2", "Padel player, 2 days",
    "Two short strength days for padel or tennis: legs for quick steps, core for turning, and shoulder care. Play on the other days.",
    "beginner", "gym",
    {"padel_a": "Footwork", "padel_b": "Power"},
    {"padel_a": "Lunges, single-leg work, core turns", "padel_b": "Squats, hinge, shoulder care, calves"},
    {"sunday": "padel_a", "wednesday": "padel_b"},
    {
        "padel_a": session([
            ex("Walking Lunge", 3, "8 per leg", "1.5m", "Legs", warm_up=True),
            ex("Bulgarian Split Squat", 3, "8 per leg", "1.5m", "Legs"),
            ex("Cable Woodchop", 3, "10 per side", "1m", "Core", note="Turn from the hips, arms long."),
            ex("Face Pull", 3, "12-15", "1m", "Shoulders", note="Shoulder care for the overhead shots."),
            ex("Side Plank", 2, "20-30s per side", "45s", "Core"),
        ]),
        "padel_b": session([
            ex("Goblet Squat", 3, "8-12", "1.5m", "Legs", warm_up=True),
            ex("Romanian Deadlift", 3, "8-10", "2m", "Legs"),
            ex("Cable External Rotation", 2, "12-15 per side", "1m", "Shoulders", note="Elbow at your side, light weight."),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs"),
            ex("Dead Bug", 2, "8 per side", "45s", "Core"),
        ]),
    },
    "Stop each set with 2-3 left so your legs are fresh to play.",
)

FOOTBALL_STRENGTH = routine(
    "football-2", "Football player, 2 days",
    "Two strength days for football: hamstrings and groin to lower the injury risk, single-leg power for sprints and core. Train and play on the other days.",
    "beginner", "gym",
    {"foot_a": "Strength", "foot_b": "Speed"},
    {"foot_a": "Squat, hamstrings, groin, core", "foot_b": "Single-leg, hinge, jumps, calves"},
    {"monday": "foot_a", "thursday": "foot_b"},
    {
        "foot_a": session([
            ex("Back Squat", 3, "5-8", "2-3m", "Legs", warm_up=True),
            ex("Nordic Curl", 2, "3-5", "2m", "Legs", note="Lower as slowly as you can, push back up with your hands."),
            ex("Copenhagen Plank", 2, "15-25s per side", "1m", "Legs", note="Top knee on a bench; from the knee is the easy version."),
            ex("Pallof Press", 3, "10 per side", "1m", "Core"),
        ]),
        "foot_b": session([
            ex("Bulgarian Split Squat", 3, "6-10 per leg", "1.5m", "Legs", warm_up=True),
            ex("Romanian Deadlift", 3, "6-10", "2m", "Legs"),
            ex("Box Jump", 3, "5", "1.5m", "Legs", note="Step down, don't jump down."),
            ex("Standing Calf Raise", 3, "12-15", "1m", "Legs"),
            ex("Side Plank", 2, "20-30s per side", "45s", "Core"),
        ]),
    },
    "Stop each set with 2-3 left; never train legs hard the day before a match.",
)

RUNNER_STRENGTH = routine(
    "runner-2", "Runner's strength, 2 days",
    "Two short bodyweight days for runners: calves, hips and single-leg strength, the parts that keep knees and shins happy. Run on the other days.",
    "beginner", "home",
    {"runner_a": "Legs and calves", "runner_b": "Hips and glutes"},
    {"runner_a": "Split squats, calves, hips, core", "runner_b": "Single-leg hinge, step-ups, glutes, core"},
    {"monday": "runner_a", "thursday": "runner_b"},
    {
        "runner_a": session([
            body("Bulgarian Split Squat", 3, "8-12 per leg", "Legs", rest="1m", note="Back foot on a chair or sofa."),
            body("1-Leg Standing Calf Raise", 3, "12-15 per leg", "Legs", rest="45s", note="On a step, all the way down and up."),
            body("Side-lying Leg Raise", 3, "12-15 per side", "Legs", rest="45s"),
            body("Plank", 2, "30-45s", "Core", rest="45s"),
        ], HOME_WARM_UP, "5 min brisk walk"),
        "runner_b": session([
            body("Single-leg Romanian Deadlift", 3, "8-10 per leg", "Legs", rest="1m"),
            body("Step-up", 3, "10 per leg", "Legs", rest="1m", note="On a sturdy chair or step, push through the top foot."),
            body("Single-leg Glute Bridge", 3, "10-12 per leg", "Legs", rest="45s"),
            body("Dead Bug", 2, "8 per side", "Core", rest="45s"),
        ], HOME_WARM_UP, "5 min brisk walk"),
    },
    "Stop each set with 2-3 left.",
)


# Moves in the gym routines that aren't in the seed library
# (content/gym_exercises.py). The seed list stays as it is, because a new
# seed would change every phone's saved exercise list on restore; instead
# each routine item carries its equipment and the app adds the move to the
# Library when someone starts the routine (mobile/src/lib/routines.js).
# Cardio bouts (Easy Bike, Bike Sprint, Easy Row) are timed bodyweight
# items, so the app never asks for a kg on them.
EXTRA_KIT = {
    "Walking Lunge": "Bodyweight",
    "Bulgarian Split Squat": "Bodyweight",
    "Side Plank": "Bodyweight",
    "Box Jump": "Bodyweight",
    "Nordic Curl": "Bodyweight",
    "Copenhagen Plank": "Bodyweight",
    "Goblet Squat": "Dumbbell",
    "Cable External Rotation": "Cable",
    "Cable Woodchop": "Cable",
}


def _with_kit(plan: dict) -> dict:
    for sess in plan["sessions"].values():
        for block in sess["blocks"]:
            for item in block.get("items", []):
                if block["phase"] == "work" and item["name"] in EXTRA_KIT:
                    item["equipment"] = EXTRA_KIT[item["name"]]
    return plan


TEMPLATES = [
    FULL_BODY, STARTER_2, FULL_BODY_3, FULL_BODY_2, UPPER_LOWER, PPL, UL_PPL, UL_PPL_TEMPO, BODY_PART, HOME,
    STRENGTH_5X5, STRENGTH_SIZE, THREE_TIER, BAR_AND_FLOOR, CIRCUIT_20, WALK_TO_RUN, CARDIO_FITNESS,
    PADEL_STRENGTH, FOOTBALL_STRENGTH, RUNNER_STRENGTH,
]


# Where a routine sits on the Routines page (T-27): Gym, Home, Sport or
# Cardio. Anything not listed goes by its place (gym or home).
SHELVES = {
    "padel-2": "sport",
    "football-2": "sport",
    "runner-2": "sport",
    "walk-to-run-3": "cardio",
    "cardio-fitness-3": "cardio",
}


def _built(plan: dict) -> dict:
    return {
        "id": plan["id"],
        "name": plan["name"],
        "about": plan["about"],
        "level": plan["level"],
        "place": plan["place"],
        "shelf": SHELVES.get(plan["id"], "home" if plan["place"] == "home" else "gym"),
        "days": plan["days"],
        "schedule": plan["schedule"],
        "program": build_program(plan),
        # The plan's own tempo and words, so Plan and Workout show them
        # while it runs (not the starting plan's).
        "tempo": plan.get("tempo"),
        "glossary": plan.get("glossary"),
    }


ROUTINES = [_built(_with_kit(p)) for p in TEMPLATES]
