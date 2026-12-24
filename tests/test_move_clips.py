"""The looping move clips (content/move_clips.py)."""

import hashlib
import json
import re
import sys
from pathlib import Path

import pytest

from content.move_clips import MOVE_CLIP_KEYS, MOVE_CLIPS, VIDEOGRAPHERS, WGER_AUTHOR, WGER_CREDITS
from content.move_photos import MOVE_PHOTO_GROUPS

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import export_content  # noqa: E402


def test_clips_are_well_formed():
    keys = [c.key for c in MOVE_CLIPS]
    assert len(keys) == len(set(keys))
    for c in MOVE_CLIPS:
        assert c.key.replace("-", "").isalnum(), c.key
        assert isinstance(c.id, int) and c.id > 0 and c.by and c.what and c.names, c.key
        # A short loop, not a film; a fast half rep is slowed to 1.2 s.
        assert c.start >= 0 and 0.6 <= c.length <= 5, c.key
        for box in [c.crop or (0, 0, 0.5), *c.blur]:
            assert all(0 <= v <= 1 for v in box) and box[0] + box[2] <= 1, c.key
        if c.crop:  # a 3:2 crop of a 16:9 video stays inside it
            assert c.crop[1] + c.crop[2] * 16 / 9 / 1.5 <= 1.001, c.key
        if not c.wger:
            assert c.file.startswith(("sd_", "hd_")) and c.file.endswith("fps"), c.key
            assert c.url.startswith("https://videos.pexels.com/"), c.key
    assert sorted({c.by for c in MOVE_CLIPS if not c.wger}) == VIDEOGRAPHERS


def test_every_wger_clip_has_what_its_licence_asks_for():
    wger = [c for c in MOVE_CLIPS if "wger.de" in c.url]
    assert wger and all(c.wger for c in wger)
    for c in wger:
        assert re.fullmatch(r"[0-9a-f]{64}", c.sha256), c.key
        assert re.fullmatch(rf"https://wger\.de/media/exercise-video/{c.id}/[0-9a-f-]{{36}}\.(mp4|MP4)", c.url), c.key
        assert c.by == WGER_AUTHOR, c.key
        assert [c.names[0], c.id] in WGER_CREDITS, c.key
    assert len(WGER_CREDITS) == len(wger)
    assert export_content.build_content()["training"]["clip_credits"] == WGER_CREDITS
    en = (ROOT / "mobile" / "src" / "i18n" / "en.js").read_text()
    assert f"{WGER_AUTHOR}, wger" in en and "CC BY-SA 4.0. Trimmed and resized." in en


def test_a_wger_file_that_changed_stops_the_build(tmp_path):
    import fetch_move_clips as f

    clip = next(c for c in MOVE_CLIPS if c.wger)
    (tmp_path / "v.mp4").write_bytes(b"other")
    with pytest.raises(SystemExit, match="checksum"):
        f._checked(clip, tmp_path / "v.mp4")
    good = clip._replace(sha256=hashlib.sha256(b"other").hexdigest())
    f._checked(good, tmp_path / "v.mp4")
    # Never slowed so far that a 30 fps film repeats a frame.
    assert all(1 <= f.slowed(c) <= 2 for c in MOVE_CLIPS)


def test_photo_ids_name_real_photos_and_each_move_has_one_clip():
    photos = {pid for pid, *_ in MOVE_PHOTO_GROUPS}
    seen = []
    for c in MOVE_CLIPS:
        for n in c.names:
            if isinstance(n, int):
                assert n in photos, n
                seen += next(ns for pid, _, _, ns in MOVE_PHOTO_GROUPS if pid == n)
            else:
                seen.append(n)
    assert len(seen) == len(set(seen)) == len(MOVE_CLIP_KEYS)


def test_every_clip_name_is_a_move_we_play_and_is_exported():
    training = export_content.build_content()["training"]
    text = json.dumps(training, ensure_ascii=False).lower()
    ids = set(training["exercise_photos"].values())
    for name in MOVE_CLIP_KEYS:
        if name in ids:  # the catalogue page of a move we show
            continue
        assert f'"{name.lower()}' in text or f" {name.lower()}" in text, name
    assert training["move_clips"] == MOVE_CLIP_KEYS
    assert training["move_videographers"] == VIDEOGRAPHERS


def test_a_clip_or_set_over_the_size_limit_is_refused(tmp_path, monkeypatch):
    import fetch_move_clips as f

    (tmp_path / "small.webm").write_bytes(b"x" * 1024)
    assert f.too_big(tmp_path) == []
    (tmp_path / "large.webm").write_bytes(b"x" * (f.MAX_CLIP_KB * 1024 + 1))
    assert "large.webm" in f.too_big(tmp_path)[0]
    (tmp_path / "large.webm").unlink()
    monkeypatch.setattr(f, "MAX_ALL_MB", 0.0005)
    assert "in all" in f.too_big(tmp_path)[0]


def test_the_apk_check_holds_the_same_limits():
    import fetch_move_clips as f

    sh = (ROOT / "scripts" / "check-apk.sh").read_text()
    assert f"$1 > {f.MAX_CLIP_KB} * 1024" in sh
    assert f"all > {f.MAX_ALL_MB} * 1048576" in sh
