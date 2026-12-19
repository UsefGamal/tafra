"""Fetch the Pexels move photos the phone app bundles (content/move_photos.py).

    python scripts/fetch_move_photos.py mobile/public/move-photos

Downloads only the photos content/move_photos.py names and writes:

    <out>/<id>.webp     the photo, at most 850 px wide
    <out>/<id>-t.webp   a 112 px thumbnail for list rows
    <out>/NOTICE.txt    where the photos come from

The output is gitignored, like the free-exercise-db photos; the APK build runs
this and skips photos already there. Without Pillow the JPEGs are kept as is.
"""

import json
import sys
import time
import urllib.request
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from content.move_photos import MOVE_PHOTO_GROUPS, PEXELS, photo_ids  # noqa: E402

MAX_WIDTH = 850
THUMB_WIDTH = 112
WEBP_QUALITY = 70

try:
    from PIL import Image
except ImportError:  # Pillow is optional: without it the JPEGs are bundled as downloaded
    Image = None


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))
    raise AssertionError("unreachable")


def _landscape(im):
    """The app shows moves in a 3:2 frame. A tall photo is set whole on a
    blurred, darker copy of itself, so heads and feet are never cut off."""
    from PIL import ImageEnhance, ImageFilter

    w, h = im.size
    if w * 2 >= h * 3 * 0.95:
        return im
    W, H = round(h * 1.5), h
    scale = W / w
    back = im.resize((W, round(h * scale)), Image.LANCZOS)
    top = (back.height - H) // 2
    back = back.crop((0, top, W, top + H)).filter(ImageFilter.GaussianBlur(H // 30))
    back = ImageEnhance.Brightness(back).enhance(0.7)
    back.paste(im, ((W - w) // 2, 0))
    return back


def _save(data: bytes, out: Path, pid: int) -> None:
    if Image is None:
        for name in (f"{pid}.webp", f"{pid}-t.webp"):  # a JPEG under a .webp name still decodes in WebView
            (out / name).write_bytes(data)
        return
    with Image.open(BytesIO(data)) as im:
        im = _landscape(im.convert("RGB"))
    for name, width in ((f"{pid}.webp", MAX_WIDTH), (f"{pid}-t.webp", THUMB_WIDTH)):
        copy = im.copy()
        if copy.width > width:
            copy = copy.resize((width, round(copy.height * width / copy.width)), Image.LANCZOS)
        copy.save(out / name, "WEBP", quality=WEBP_QUALITY, method=6)


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "move-photos")
    out.mkdir(parents=True, exist_ok=True)
    ids = photo_ids()
    fetched = 0
    for pid in ids:
        if (out / f"{pid}.webp").is_file() and (out / f"{pid}-t.webp").is_file():
            continue
        data = _get(PEXELS.format(id=pid))
        if not data.startswith(b"\xff\xd8"):
            raise SystemExit(f"{pid}: not a JPEG")
        _save(data, out, pid)
        fetched += 1
    lines = ["Move photos from Pexels (https://www.pexels.com), free to use under the Pexels license.", ""]
    lines += [f"{pid}  {by}: {what}" for pid, by, what, _ in MOVE_PHOTO_GROUPS]
    (out / "NOTICE.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (out / "ids.json").write_text(json.dumps(ids), encoding="utf-8")
    print(f"{out}: {fetched} new, {len(ids)} move photos")


if __name__ == "__main__":
    main()
