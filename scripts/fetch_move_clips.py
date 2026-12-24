"""Make the looping move clips the phone app bundles (content/move_clips.py).

    python scripts/fetch_move_clips.py mobile/public/move-clips

For each clip: downloads the small Pexels video, cuts its few seconds at
15 frames a second, sets each frame in the app's 3:2 frame (a tall video
sits on a blurred, darker copy of itself) and writes:

    <out>/<key>.webm     the loop (forward, then back), 600x400, VP9, no sound
    <out>/<key>-s.webp   one still frame, for Reduce motion
    <out>/<key>-t.webp   a 112 px thumbnail for list rows
    <out>/NOTICE.txt     where the clips come from

Needs Pillow and ffmpeg (on PATH, or the imageio-ffmpeg package). The output
is gitignored; the APK build runs this and skips clips already made. It fails
when a clip or the whole set is too big (check-apk.sh checks the same limits).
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

W, H = 600, 400
FPS = 15
CRF = 38  # VP9 quality: higher is smaller
MAX_CLIP_KB = 250
MAX_ALL_MB = 12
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


def _encode(frames, dest: Path, ffmpeg: str) -> None:
    """Frames to a silent VP9 WebM; written aside first, so a stopped run
    never leaves half a clip that the next run would skip."""
    part = dest.with_suffix(".part")
    subprocess.run(
        [ffmpeg, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-an", "-c:v", "libvpx-vp9", "-crf", str(CRF), "-b:v", "0", "-pix_fmt", "yuv420p",
         "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-f", "webm", str(part)],
        input=b"".join(f.tobytes() for f in frames),
        check=True,
    )
    part.replace(dest)


def too_big(out: Path) -> list[str]:
    """What is over the size limits, in words; empty when all is well."""
    clips = sorted(out.glob("*.webm"))
    over = [f"{p.name} is {p.stat().st_size // 1024} KB, over {MAX_CLIP_KB} KB" for p in clips if p.stat().st_size > MAX_CLIP_KB * 1024]
    total = sum(p.stat().st_size for p in clips)
    if total > MAX_ALL_MB * 1024 * 1024:
        over.append(f"the clips are {total / 1024 / 1024:.1f} MB in all, over {MAX_ALL_MB} MB")
    return over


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
    _encode(loop, out / f"{key}.webm", ffmpeg)
    still = frames[len(frames) * 2 // 3]
    still.save(out / f"{key}-s.webp", quality=70, method=4)
    still.resize((THUMB_WIDTH, THUMB_WIDTH * H // W), Image.LANCZOS).save(out / f"{key}-t.webp", quality=70)


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "move-clips")
    out.mkdir(parents=True, exist_ok=True)
    todo = [c for c in MOVE_CLIPS if not all((out / f"{c[0]}{s}").is_file() for s in (".webm", "-s.webp", "-t.webp"))]
    if todo:
        ffmpeg = _ffmpeg()
        with tempfile.TemporaryDirectory() as tmp:
            for clip in todo:
                make(clip, out, ffmpeg, Path(tmp))
    notice = ["Move clips from Pexels (https://www.pexels.com/license/): free to use, no credit needed.", ""]
    notice += [f"{c[0]}: video {c[1]} by {c[3]}, {c[4]}" for c in MOVE_CLIPS]
    (out / "NOTICE.txt").write_text("\n".join(notice) + "\n")
    over = too_big(out)
    if over:
        raise SystemExit("Move clips too big: " + "; ".join(over))
    size = sum(p.stat().st_size for p in out.glob("*.web[mp]"))
    print(f"Wrote {len(todo)} of {len(MOVE_CLIPS)} clips to {out} ({size // 1024} KB in all)")


if __name__ == "__main__":
    main()
