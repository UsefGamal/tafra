"""Export the plan content in content/ to one JSON file for the phone app.

    python scripts/export_content.py mobile/src/content.json

content/ stays the single source of truth (see CLAUDE.md). The phone app
reads this generated file and never keeps a hand-copied duplicate. Re-run
it whenever content/ changes; tests/test_export_content.py checks that the
output is complete and plain JSON."""

import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from content import (  # noqa: E402
    bonus_tasks,
    cardio_program,
    challenges,
    cooldown_stretches,
    eating_out_guide,
    exercise_photos,
    exercise_targets,
    fitness_test,
    food_items,
    generator_pool,
    guided_sessions,
    gym_exercises,
    gym_program,
    home_program,
    ingredients,
    interval_program,
    maintenance_plan,
    meal_library,
    meal_plan,
    milestones,
    move_clips,
    move_photos,
    progressions,
    recovery_program,
    routines,
    safety_swaps,
    warmup_drills,
)
from content.tdee import ACTIVITY_LEVELS, ACTIVITY_MULTIPLIERS, GENDERS  # noqa: E402

CONTENT_FORMAT = "fitness-os-content"
CONTENT_VERSION = 1
MEAL_CYCLE_DAYS = 14
TRANSLATIONS = Path(__file__).resolve().parent.parent / "content" / "i18n"


def _plain(value):
    """Dates to ISO strings, tuples to lists, so json.dumps never chokes."""
    if isinstance(value, dict):
        return {str(k): _plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_plain(v) for v in value]
    if isinstance(value, date):
        return value.isoformat()
    return value


def _reviewed_in_arabic() -> dict:
    """Arabic name -> English name for every move safety_swaps.py reviewed, so
    a move typed by the Arabic name the app shows keeps the reviewed answer."""
    arabic = json.loads((TRANSLATIONS / "ar.json").read_text(encoding="utf-8"))
    reviewed = [n for table in (*safety_swaps.SWAPS.values(), *safety_swaps.FINE.values()) for n in table]
    also = {"سكوات خلفي": "Back Squat", "باك سكوات": "Back Squat"}  # as people type them
    return {arabic[n]: n for n in sorted(reviewed + generator_pool.NOT_AFTER_BIRTH) if n in arabic} | also


def build_content() -> dict:
    LIB_FOODS, LIB_NAMES, LIB_CATEGORIES = meal_library.item_foods()
    return _plain(
        {
            "format": CONTENT_FORMAT,
            "version": CONTENT_VERSION,
            "training": {
                # The plan a new install starts on (key name kept from v1).
                "trainer_plan": gym_program.DEFAULT_PLAN,
                "program": gym_program.PROGRAM,
                "routines": routines.ROUTINES,
                "session_time": gym_program.SESSION_TIME,
                "progression_note": gym_program.PROGRESSION_NOTE,
                "exercise_library": gym_exercises.SEED_EXERCISES,
                "home_program": home_program.PROGRAM,
                "home_alternates": home_program.ALTERNATE_EXERCISES,
                "recovery": {
                    "lengths": recovery_program.RECOVERY_LENGTHS,
                    "default": recovery_program.RECOVERY_DEFAULT,
                    "all_over": recovery_program.RECOVERY_ALL_OVER,
                    "lines": recovery_program.RECOVERY_LINES,
                },
                "cardio_session": cardio_program.CARDIO_SESSION,
                "cardio_alternatives": cardio_program.ALTERNATIVES,
                "guided": guided_sessions.GUIDED_SESSIONS,
                "other_sports": guided_sessions.OTHER_SPORTS,
                "intervals": {
                    "moves": interval_program.INTERVAL_MOVES,
                    "preset_moves": interval_program.PRESET_MOVES,
                },
                "session_muscles": [
                    {"words": words, "main": main, "helpers": helpers}
                    for words, main, helpers in interval_program.SESSION_MUSCLES
                ],
                "progressions": progressions.LADDERS,
                "fitness_test": {"every_days": fitness_test.EVERY_DAYS, "items": fitness_test.ITEMS, "mobility": fitness_test.MOBILITY, "guide": fitness_test.GUIDE, "norms": fitness_test.NORMS, "levels": fitness_test.LEVELS},
                "exercise_photos": {**move_photos.MOVE_DB_PHOTOS, **guided_sessions.GUIDED_PHOTOS, **exercise_photos.EXERCISE_PHOTOS},
                # Real photos for every other move (content/move_photos.py).
                "move_photos": move_photos.MOVE_PHOTOS,
                "move_photographers": move_photos.PHOTOGRAPHERS,
                "timed_photos": move_photos.TIMED_LINE_PHOTOS,
                # Looping clips that win over the photo (content/move_clips.py).
                "move_clips": move_clips.MOVE_CLIP_KEYS,
                "move_videographers": move_clips.VIDEOGRAPHERS,
                "clip_credits": move_clips.WGER_CREDITS,
                "cooldown": {
                    "max": cooldown_stretches.COOLDOWN_MAX,
                    "stretches": [
                        {"name": name, "hold": hold, "floor": floor, "muscles": muscles, "note": note}
                        for name, (hold, floor, muscles, note) in cooldown_stretches.COOLDOWN_STRETCHES.items()
                    ],
                },
                "warmup": {
                    "max": warmup_drills.WARMUP_MAX,
                    "opener": warmup_drills.WARMUP_OPENER,
                    "drills": [
                        {"name": name, "amount": amount, "floor": floor, "muscles": muscles}
                        for name, (amount, floor, muscles) in warmup_drills.WARMUP_DRILLS.items()
                    ],
                },
                "safety_swaps": {"areas": safety_swaps.AREAS, "swaps": safety_swaps.SWAPS, "fine": safety_swaps.FINE, "after_birth": generator_pool.NOT_AFTER_BIRTH, "arabic": _reviewed_in_arabic()},
                # The moves "Build a workout for me" picks from.
                "maker": {
                    # The warm-up every made workout gets: the gym routines' own.
                    "session": {"pre_cardio": "5 min easy walk or bike", "warmup_items": routines.GYM_WARM_UP},
                    "pool": generator_pool.GENERATOR_POOL,
                    "bench_kinds": generator_pool.BENCH_KINDS,
                    "bar_kinds": generator_pool.BAR_KINDS,
                    "not_when_limited": generator_pool.NOT_WHEN_LIMITED,
                    "limited_hold": generator_pool.LIMITED_HOLD,
                    "not_after_birth": generator_pool.NOT_AFTER_BIRTH,
                    "never_together": generator_pool.NEVER_TOGETHER,
                },
                "exercise_targets": {
                    name: {"main": main, "helpers": helpers, "angle": angle}
                    for name, (main, helpers, angle) in exercise_targets.EXERCISE_TARGETS.items()
                },
            },
            "nutrition": {
                "plan_start_date": meal_plan.PLAN_START_DATE,
                "meal_slots": meal_plan.MEAL_SLOTS,
                "meal_slot_windows": meal_plan.MEAL_SLOT_WINDOWS,
                "pre_workout_note": meal_plan.PRE_WORKOUT_NOTE,
                "macro_targets": meal_plan.MACRO_TARGETS,
                # Rule A (E3-S13): a deficit is at most 25% of TDEE, for
                # everyone (Yusuf chose one limit for all, 20 Nov 2026).
                "max_deficit_share": 0.25,
                "drink_options": meal_plan.DRINK_OPTIONS,
                "drinks": food_items.DRINKS,
                "days": [meal_plan.get_day(n) for n in range(1, MEAL_CYCLE_DAYS + 1)],
                # The meal library (content/meal_library.py): every meal a slot
                # can be swapped to, and which plan slots each kind suits.
                "library": [meal_library.meal_option(m) for m in meal_library.MEALS],
                "slot_kinds": meal_library.SLOT_KINDS,
                "ramadan_slot_kinds": meal_library.RAMADAN_SLOT_KINDS,
                "library_tags": meal_library.TAGS,
                "library_proteins": meal_library.PROTEINS,
                "nutrition_source": ingredients.USDA_SOURCE,
                "foods": {**food_items.FOODS, **LIB_FOODS},
                "food_categories": {**food_items.FOOD_CATEGORIES, **LIB_CATEGORIES},
                "food_names": {**{k: v[0] for k, v in food_items.FOOD_NAMES.items()}, **LIB_NAMES},
                "category_order": food_items.CATEGORY_ORDER,
                "eating_out_tips": eating_out_guide.EATING_OUT_TIPS,
                "maintenance_intro": maintenance_plan.MAINTENANCE_INTRO,
                "maintenance_steps": maintenance_plan.MAINTENANCE_STEPS,
                "tdee": {"genders": GENDERS, "activity_levels": ACTIVITY_LEVELS, "multipliers": ACTIVITY_MULTIPLIERS},
            },
            "quests": {"bonus_tasks": bonus_tasks.BONUS_TASKS, "milestones": milestones.MILESTONES},
            "challenges": challenges.CHALLENGES,
        }
    )


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "content.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(build_content(), indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    # The plan text in other languages, {English: translation}, one file each.
    for source in sorted(TRANSLATIONS.glob("*.json")):
        words = json.loads(source.read_text(encoding="utf-8"))
        target = out.with_name(f"{out.stem}.{source.stem}.json")
        target.write_text(json.dumps(words, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
