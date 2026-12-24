"""The looping move clips (content/move_clips.py)."""

import json
import sys
from pathlib import Path

from content.move_clips import MOVE_CLIP_KEYS, MOVE_CLIPS, VIDEO, VIDEOGRAPHERS
from content.move_photos import MOVE_PHOTO_GROUPS

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import export_content  # noqa: E402


def test_clips_are_well_formed():
    keys = [c[0] for c in MOVE_CLIPS]
    assert len(keys) == len(set(keys))
    for key, vid, file, by, what, start, length, names in MOVE_CLIPS:
        assert key.replace("-", "").isalnum(), key
        assert isinstance(vid, int) and vid > 0 and by and what and names, key
        assert file.startswith(("sd_", "hd_")) and file.endswith("fps"), key
        assert start >= 0 and 1.5 <= length <= 5, key  # a short loop, not a film
    assert VIDEO.format(id=1, file="sd_640_360_25fps").startswith("https://videos.pexels.com/")
    assert sorted({c[3] for c in MOVE_CLIPS}) == VIDEOGRAPHERS


def test_photo_ids_name_real_photos_and_each_move_has_one_clip():
    photos = {pid for pid, *_ in MOVE_PHOTO_GROUPS}
    seen = []
    for *_, names in MOVE_CLIPS:
        for n in names:
            if isinstance(n, int):
                assert n in photos, n
                seen += next(ns for pid, _, _, ns in MOVE_PHOTO_GROUPS if pid == n)
            else:
                seen.append(n)
    assert len(seen) == len(set(seen)) == len(MOVE_CLIP_KEYS)


def test_every_clip_name_is_a_move_we_play_and_is_exported():
    training = export_content.build_content()["training"]
    text = json.dumps(training, ensure_ascii=False).lower()
    for name in MOVE_CLIP_KEYS:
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
