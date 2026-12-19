"""The real photos for moves the dataset doesn't show (content/move_photos.py)."""

import json
import re
import sys
from pathlib import Path

from content.exercise_photos import EXERCISE_PHOTOS
from content.guided_sessions import GUIDED_PHOTOS
from content.move_photos import (
    MOVE_DB_PHOTOS,
    MOVE_PHOTO_GROUPS,
    MOVE_PHOTOS,
    PEXELS,
    PHOTOGRAPHERS,
    TIMED_LINE_PHOTOS,
    photo_ids,
)

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import export_content  # noqa: E402


def _played_text() -> str:
    """Every word of plan content the app can play, lower case."""
    return json.dumps(export_content.build_content()["training"], ensure_ascii=False).lower()


def test_every_name_is_a_move_we_play():
    text = _played_text()
    for name in [*MOVE_PHOTOS, *MOVE_DB_PHOTOS]:
        assert f'"{name.lower()}' in text or f" {name.lower()}" in text, name


def test_one_photo_per_move_and_no_table_hides_another():
    names = [n for *_, ns in MOVE_PHOTO_GROUPS for n in ns]
    assert len(names) == len(set(names))
    assert not set(MOVE_PHOTOS) & set(MOVE_DB_PHOTOS)


def test_ids_photographers_and_url():
    assert len({pid for pid, *_ in MOVE_PHOTO_GROUPS}) == len(MOVE_PHOTO_GROUPS)
    assert photo_ids() == sorted(pid for pid, *_ in MOVE_PHOTO_GROUPS)
    for pid, by, what, names in MOVE_PHOTO_GROUPS:
        assert isinstance(pid, int) and pid > 0 and by and what and names, pid
    assert sorted(set(PHOTOGRAPHERS)) == PHOTOGRAPHERS
    assert PEXELS.format(id=1).startswith("https://images.pexels.com/photos/1/")


def test_dataset_ids_look_like_dataset_ids():
    ids = [*MOVE_DB_PHOTOS.values(), *(i for _, i in TIMED_LINE_PHOTOS)]
    assert all(re.fullmatch(r"[A-Za-z0-9_'()\-]+", i) for i in ids), ids
    # Names the other tables already cover stay there.
    low = {k.lower() for k in [*EXERCISE_PHOTOS, *GUIDED_PHOTOS]}
    assert not [n for n in MOVE_DB_PHOTOS if n.lower() in low]


def test_exported_for_the_app():
    t = export_content.build_content()["training"]
    assert t["move_photos"] == {k: v for k, v in MOVE_PHOTOS.items()}
    assert t["timed_photos"] == [list(p) for p in TIMED_LINE_PHOTOS]
    assert t["move_photographers"] == PHOTOGRAPHERS
    assert "exercise_drawings" not in t and "yoga_poses" not in t
    for name, pid in MOVE_DB_PHOTOS.items():
        assert t["exercise_photos"][name] == pid
