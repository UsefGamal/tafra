"""The corrected catalogue tags (content/catalogue_fixes.py)."""

import json
import sys
from pathlib import Path

import pytest

from content.catalogue_fixes import BAR, CATALOGUE_FIXES, apply_fixes
from content.exercise_photos import EXERCISE_PHOTOS
from content.generator_pool import GENERATOR_POOL

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import fetch_exercise_photos  # noqa: E402

LEVELS = ["beginner", "intermediate", "expert"]


def test_a_fix_only_makes_things_stricter():
    for id_, fix in CATALOGUE_FIXES.items():
        assert fix, id_
        for field, (wrong, right) in fix.items():
            assert wrong != right, id_
            if field == "equipment":
                assert wrong in (None, "body only") and right not in (None, "body only"), id_
            elif field == "level":
                assert LEVELS.index(right) > LEVELS.index(wrong), id_
            elif field == "category":
                assert wrong == "stretching" and right in ("strength", "plyometrics"), id_
            else:
                assert field in ("primaryMuscles", "secondaryMuscles") and right, id_


def test_the_right_entry_is_corrected_and_a_changed_dataset_stops_the_build():
    rows = [{"id": "Pullups", "level": "beginner", "equipment": "body only", "name": "Pullups"}, {"id": "Plank", "level": "beginner"}]
    fixes = {"Pullups": CATALOGUE_FIXES["Pullups"]}
    assert apply_fixes(rows, fixes) == [{"id": "Pullups", "level": "intermediate", "equipment": BAR, "name": "Pullups"}, rows[1]]
    assert rows[0]["equipment"] == "body only"  # the input is left alone
    with pytest.raises(SystemExit, match="equipment is 'other'"):
        apply_fixes([{**rows[0], "equipment": "other"}], fixes)
    with pytest.raises(SystemExit, match="doesn't have"):
        apply_fixes([], fixes)


def test_pool_moves_that_hang_from_a_bar_are_tagged_so():
    hang = [m["name"] for m in GENERATOR_POOL if "Bar" in m["needs"] and m["name"] != "Inverted Row"]  # a table does for that one
    assert {"Pull-up", "Chin-up", "Hanging Knee Raise"} <= set(hang)
    for name in hang:
        assert CATALOGUE_FIXES[EXERCISE_PHOTOS[name]]["equipment"][1] == BAR, name


def test_every_new_piece_of_equipment_is_known_to_the_app():
    js = (ROOT / "mobile" / "src" / "lib" / "fixtures.js").read_text()
    for fix in CATALOGUE_FIXES.values():
        if "equipment" in fix:
            assert f"{fix['equipment'][1]!r}:" in js or f"\n  {fix['equipment'][1]}:" in js


def test_a_catalogue_built_with_other_fixes_is_built_again(tmp_path, monkeypatch):
    index = tmp_path / "index.json"
    done = {"commit": fetch_exercise_photos.EXERCISE_DB_COMMIT, "fixes": fetch_exercise_photos.fixes_key()}
    index.write_text(json.dumps(done))
    assert fetch_exercise_photos.up_to_date(index)
    index.write_text(json.dumps({"commit": done["commit"]}))
    assert not fetch_exercise_photos.up_to_date(index)
    index.write_text("{")
    assert not fetch_exercise_photos.up_to_date(index)
