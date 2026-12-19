"""Make the looping move clips the phone app bundles (content/move_clips.py).

    python scripts/fetch_move_clips.py mobile/public/move-clips

For each clip: downloads the small Pexels video, cuts its few seconds at
10 frames a second, sets each frame in the app's 3:2 frame (a tall video
sits on a blurred, darker copy of itself) and writes:

    <out>/<key>.webp     the loop (forward, then back), 480x320
    <out>/<key>-s.webp   one still frame, for Reduce motion
    <out>/<key>-t.webp   a 112 px thumbnail for list rows
    <out>/NOTICE.txt     where the clips come from

Needs Pillow and ffmpeg (on PATH, or the imageio-ffmpeg package). The output
is gitignored; the APK build runs this and skips clips already made.
"""

import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from content.move_clips import MOVE_CLIPS, VIDEO  # noqa: E402

W, H = 480, 320
FPS = 10
THUMB_WIDTH = 112


def _ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
    except ImportError:
        raise SystemExit("ffmpeg not found: install it or pip install imageio-ffmpeg") from None
    return imageio_ffmpeg.get_ffmpeg_exe()


def _get(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                dest.write_bytes(r.read())
            return
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def _frame(im):
    """One video frame in the app's 3:2 frame."""
    from PIL import Image, ImageEnhance, ImageFilter

    im = im.convert("RGB")
    w, h = im.size
    if w * 2 >= h * 3 * 0.95:  # wide enough: crop to 3:2 around the middle
        cw = min(w, round(h * 1.5))
        ch = round(cw / 1.5)
        x, y = (w - cw) // 2, (h - ch) // 2
        return im.crop((x, y, x + cw, y + ch)).resize((W, H), Image.LANCZOS)
    small = im.resize((W // 4, round(h * W / w / 4)))  # blur at quarter size
    back = small.filter(ImageFilter.GaussianBlur(4)).resize((W, round(h * W / w)))
    back = ImageEnhance.Brightness(back).enhance(0.7)
    top = (back.height - H) // 2
    out = back.crop((0, top, W, top + H))
    fg = im.resize((round(w * H / h), H), Image.LANCZOS)
    out.paste(fg, ((W - fg.width) // 2, 0))
    return out


def make(clip, out: Path, ffmpeg: str, work: Path) -> None:
    from PIL import Image

    key, vid, file, _by, _what, start, length, _names = clip
    src = work / f"{vid}.mp4"
    if not src.exists():
        _get(VIDEO.format(id=vid, file=file), src)
    frames_dir = work / key
    frames_dir.mkdir(exist_ok=True)
    subprocess.run(
        [ffmpeg, "-v", "error", "-y", "-ss", str(start), "-t", str(length), "-i", str(src),
         "-vf", f"fps={FPS}", str(frames_dir / "f%03d.png")],
        check=True,
    )
    frames = [_frame(Image.open(p)) for p in sorted(frames_dir.glob("f*.png"))]
    if len(frames) < 4:
        raise SystemExit(f"{key}: only {len(frames)} frames")
    loop = frames + frames[-2:0:-1]  # forward, then back: no jump when it starts again
    loop[0].save(out / f"{key}.webp", save_all=True, append_images=loop[1:],
                 duration=1000 // FPS, loop=0, quality=55, method=4)
    still = frames[len(frames) * 2 // 3]
    still.save(out / f"{key}-s.webp", quality=70, method=4)
    still.resize((THUMB_WIDTH, THUMB_WIDTH * H // W), Image.LANCZOS).save(out / f"{key}-t.webp", quality=70)


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "move-clips")
    out.mkdir(parents=True, exist_ok=True)
    todo = [c for c in MOVE_CLIPS if not all((out / f"{c[0]}{s}.webp").is_file() for s in ("", "-s", "-t"))]
    if todo:
        ffmpeg = _ffmpeg()
        with tempfile.TemporaryDirectory() as tmp:
            for clip in todo:
                make(clip, out, ffmpeg, Path(tmp))
    notice = ["Move clips from Pexels (https://www.pexels.com/license/): free to use, no credit needed.", ""]
    notice += [f"{c[0]}: video {c[1]} by {c[3]}, {c[4]}" for c in MOVE_CLIPS]
    (out / "NOTICE.txt").write_text("\n".join(notice) + "\n")
    size = sum(p.stat().st_size for p in out.glob("*.webp"))
    print(f"Wrote {len(todo)} of {len(MOVE_CLIPS)} clips to {out} ({size // 1024} KB in all)")


if __name__ == "__main__":
    main()
