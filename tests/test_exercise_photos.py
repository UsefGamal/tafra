"""The photo mapping (content/exercise_photos.py) and the fetch script."""

import json
import re
import sys
from pathlib import Path

from content.exercise_photos import EXERCISE_DB_COMMIT, EXERCISE_PHOTOS
from content.guided_sessions import GUIDED_PHOTOS
from content.gym_exercises import SEED_EXERCISES

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_exercise_photos  # noqa: E402


def _our_names() -> set[str]:
    names = {name for _group, name, *_ in SEED_EXERCISES}

    def walk(value):
        if isinstance(value, dict):
            if isinstance(value.get("name"), str):
                names.add(value["name"])
            for v in value.values():
                walk(v)
        elif isinstance(value, list):
            for v in value:
                walk(v)

    walk(json.loads((ROOT / "content" / "trainer_plan.json").read_text(encoding="utf-8")))
    from content import home_program

    walk(home_program.PROGRAM)
    from content import interval_program

    names.update(interval_program.INTERVAL_MOVES)
    from content import cooldown_stretches

    names.update(cooldown_stretches.COOLDOWN_STRETCHES)
    from content import routines

    names.update(ex["name"] for r in routines.ROUTINES for day in r["program"] for ex in day["exercises"])
    names.update(plan_move_names())
    from content import generator_pool

    names.update(m["name"] for m in generator_pool.GENERATOR_POOL)
    return names


def move_name(line: str) -> str:
    """mobile/src/lib/followAlong.js moveName: a plan line without its amount."""
    line = re.sub(r"[,(].*$", "", line)
    line = re.sub(r"\s+\d.*$", "", line)
    line = re.sub(r"\s+x\d.*$", "", line, flags=re.I)
    return line.strip()


def plan_move_names() -> set[str]:
    """Every move Follow along can play, as a plan line spells it (warm-up and
    cool-down lines, drills, ladder steps, home swaps), with and without the
    note in brackets."""
    import export_content

    t = export_content.build_content()["training"]
    lines: set[str] = set()
    days = [*t["program"], *(d for r in t["routines"] for d in r["program"]), *t["home_program"]]
    for d in days:
        lines.update(x for x in d.get("warmup", []) + d.get("cooldown", []) if isinstance(x, str))
    lines.update(t["cardio_session"]["warmup"] + t["cardio_session"]["cooldown"])
    lines.update(dr["name"] for dr in t["warmup"]["drills"])
    lines.update(s["name"] for p in t["progressions"] for s in p["steps"])
    for k, v in t["home_alternates"].items():
        lines.add(k)
        lines.update(x for x in v if isinstance(x, str))
    return lines | {move_name(x) for x in lines}


def test_mapping_only_names_exercises_we_have():
    assert set(EXERCISE_PHOTOS) <= _our_names()


def test_commit_is_pinned():
    assert len(EXERCISE_DB_COMMIT) == 40


def test_build_writes_slim_index_and_photos(tmp_path, monkeypatch):
    # The fake rows below have no tags to correct (tests/test_catalogue_fixes.py).
    monkeypatch.setattr(fetch_exercise_photos, "apply_fixes", lambda rows: rows)
    src = tmp_path / "src"
    (src / "dist").mkdir(parents=True)
    from content.move_photos import MOVE_DB_PHOTOS, TIMED_LINE_PHOTOS

    ids = sorted(set(EXERCISE_PHOTOS.values()) | set(GUIDED_PHOTOS.values()) | set(MOVE_DB_PHOTOS.values()) | {i for _, i in TIMED_LINE_PHOTOS})
    exercises = []
    for i, ex_id in enumerate(ids):
        images = []
        if i == 0:
            (src / "exercises" / ex_id).mkdir(parents=True)
            for n in range(2):
                (src / "exercises" / ex_id / f"{n}.jpg").write_bytes(_tiny_jpg())
                images.append(f"{ex_id}/{n}.jpg")
        exercises.append(
            {
                "id": ex_id,
                "name": ex_id.replace("_", " "),
                "primaryMuscles": ["chest"],
                "secondaryMuscles": [],
                "instructions": ["Do it."],
                "images": images,
            }
        )
    (src / "dist" / "exercises.json").write_text(json.dumps(exercises))
    out = tmp_path / "out"
    out.mkdir()
    index = fetch_exercise_photos.build(src, out)
    assert index["commit"] == EXERCISE_DB_COMMIT
    first = next(e for e in index["exercises"] if e["id"] == ids[0])
    assert len(first["photos"]) == 2
    assert all((out / p).is_file() for p in first["photos"])
    if first["thumb"]:  # only when Pillow is installed
        assert (out / first["thumb"]).is_file()
    assert json.loads((out / "index.json").read_text())["exercises"][0]["instructions"] == ["Do it."]


def _tiny_jpg() -> bytes:
    # 1x1 white JPEG.
    import base64

    return base64.b64decode(
        "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k="
    )
