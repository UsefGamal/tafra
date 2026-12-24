"""The workout generator's moves (content/generator_pool.py)."""

import re

from content.exercise_photos import EXERCISE_PHOTOS
from content.exercise_targets import EXERCISE_TARGETS
from content.generator_pool import (
    BAR_KINDS,
    BENCH_KINDS,
    GENERATOR_POOL,
    LIMITED_HOLD,
    NEVER_TOGETHER,
    NOT_AFTER_BIRTH,
    NOT_WHEN_LIMITED,
    PATTERNS,
)
from content.gym_exercises import SEED_EXERCISES
from content.move_photos import MOVE_DB_PHOTOS, MOVE_PHOTOS
from content.safety_swaps import JUMPS

# mobile/src/lib/equipment.js KINDS.
KINDS = {"Barbell", "Dumbbell", "Cable", "Machine", "Kettlebell & bands", "Other"}
BY_NAME = {m["name"]: m for m in GENERATOR_POOL}


def _fits(m, owned):
    def one(need):
        if need == "Bench":
            return bool(set(BENCH_KINDS) & owned)
        if need == "Bar":
            return bool(set(BAR_KINDS) & owned)
        return bool(set(need.split("|")) & owned)

    return all(one(n) for n in m["needs"])


def test_names_are_unique_and_every_pattern_is_used():
    assert len(BY_NAME) == len(GENERATOR_POOL)
    assert {m["pattern"] for m in GENERATOR_POOL} == set(PATTERNS)


def test_every_move_has_muscles_and_a_photo():
    for name in BY_NAME:
        assert name in EXERCISE_TARGETS, name
        assert name in EXERCISE_PHOTOS or name in MOVE_PHOTOS or name in MOVE_DB_PHOTOS, f"{name}: no photo"


def test_rows_are_well_formed():
    assert set(BENCH_KINDS) <= KINDS and set(BAR_KINDS) <= KINDS
    rep = re.compile(r"\d+-\d+s?( per (leg|side|arm))?")
    for m in GENERATOR_POOL:
        n = m["name"]
        assert m["tier"] in (1, 2) and m["level"] in ("beginner", "intermediate"), n
        assert m["group"] in {"Chest", "Back", "Legs", "Shoulders", "Arms", "Core"}, n
        assert {k for need in m["needs"] for k in need.split("|")} <= KINDS | {"Bench", "Bar"}, n
        assert rep.fullmatch(m["reps"]) and rep.fullmatch(m["reps_mid"]), n
        assert 60 <= m["rest"] <= m["rest_mid"] <= 150, n
        assert m["bodyweight"] or m["needs"], n


def test_no_jumps_and_no_moves_the_review_dropped():
    assert not set(BY_NAME) & set(JUMPS)
    assert not [n for n in BY_NAME if re.search(r"jump|\bhops?\b|snatch|clean|jerk|sprint", n, re.I)]
    assert not {"Band Row", "Dumbbell Split Squat", "Wall Slide"} & set(BY_NAME)


def test_coach_rules():
    assert {m["name"] for m in GENERATOR_POOL if m["heavy"]} == {"Back Squat", "Deadlift", "Bench Press", "Overhead Press"}
    assert all(m["rest_mid"] == 150 and m["level"] == "intermediate" for m in GENERATOR_POOL if m["heavy"])
    assert BY_NAME["Superman Row"]["family"] == BY_NAME["Reverse Snow Angel"]["family"]
    assert BY_NAME["45° Hip Extension"]["spine"]
    assert ["Back Squat", "Deadlift"] in NEVER_TOGETHER
    for n in [*NOT_WHEN_LIMITED, *NOT_AFTER_BIRTH, *(n for pair in NEVER_TOGETHER for n in pair)]:
        assert n in BY_NAME, n
    assert LIMITED_HOLD == "20-30s"


def test_a_beginner_can_train_every_main_part_with_no_equipment():
    have = {m["pattern"] for m in GENERATOR_POOL if m["level"] == "beginner" and _fits(m, set())}
    assert {"squat", "glute", "push_h", "pull_h", "core", "calf"} <= have


def test_the_pool_is_not_in_the_starting_library():
    """Never SEED_EXERCISES: that would change every phone's Library."""
    seeds = {name for _g, name, _e in SEED_EXERCISES}
    assert not {"Machine Chest Press", "One-Arm Dumbbell Row", "Band Pull-apart", "Incline Push-up"} & seeds


def test_exported_for_the_app():
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
    import export_content

    maker = export_content.build_content()["training"]["maker"]
    assert [m["name"] for m in maker["pool"]] == list(BY_NAME)
