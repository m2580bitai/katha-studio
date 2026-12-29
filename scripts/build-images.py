"""Make the web images in public/images from the full-size art in
art/images, plus the JPEGs in .cache/pdf-art that the PDF scripts embed.

Usage: python3 scripts/build-images.py   (needs Pillow)
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT, PDF = ROOT / "art/images", ROOT / "public/images", ROOT / ".cache/pdf-art"


def build(path):
    im = Image.open(path).convert("RGB")
    if path.stem == "favicon":
        im.resize((192, 192), Image.LANCZOS).quantize(128).save(OUT / "favicon.png", optimize=True)
        return
    kind = path.stem.split("-")[0]
    full = im.copy()
    full.thumbnail({"char": (640, 640), "cover": (960, 1440)}.get(kind, (1600, 1600)), Image.LANCZOS)
    full.save(OUT / f"{path.stem}.webp", quality=80, method=6)
    pdf = im.copy()
    pdf.thumbnail((1400, 1400), Image.LANCZOS)
    pdf.save(PDF / f"{path.stem}.jpg", quality=84)
    if kind == "cover":
        im.thumbnail((480, 720), Image.LANCZOS)
        im.save(OUT / f"{path.stem}-sm.webp", quality=78, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    PDF.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor() as pool:
        list(pool.map(build, sorted(SRC.glob("*.png"))))
