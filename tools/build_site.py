#!/usr/bin/env python3
"""Build the site for GitHub Pages.

  python tools/build_site.py --out _site     full build (used by .github/workflows/pages.yml)
  python tools/build_site.py --writing-only  refresh data/writing.json and img/writing/ in the repo

The full build copies the repository to OUT, then
  * reads the Substack feed into OUT/data/writing.json and saves the post covers to OUT/img/writing/
    (if the feed cannot be read, the committed copies are kept), and
  * turns the photos uploaded to gallery/ into web-sized JPEGs without EXIF/GPS data in OUT/gallery/,
    listed in OUT/data/gallery.json. The caption is the file name without its extension.
Needs Pillow; pillow-heif adds iPhone HEIC photos.
"""
import argparse
import email.utils
import io
import json
import re
import shutil
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image, ImageOps

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass

ROOT = Path(__file__).resolve().parent.parent
FEED = "https://ankushs.substack.com/feed"
UA = {"User-Agent": "Mozilla/5.0 (compatible; site-build/1.0)"}
MIN_WORDS = 100            # shorter posts (teasers, announcements) are left out
PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
SKIP = {".git", ".github", ".claude", "tools", "gallery", "_site", "__pycache__"}


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read()


def save_jpeg(img, path, max_side, quality=80):
    img = ImageOps.exif_transpose(img).convert("RGB")   # apply rotation, then drop all metadata
    img.thumbnail((max_side, max_side), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "JPEG", quality=quality, optimize=True, progressive=True)
    return img.size


def build_writing(base):
    ns = {"content": "http://purl.org/rss/1.0/modules/content/"}
    channel = ET.fromstring(fetch(FEED)).find("channel")
    posts = []
    for item in channel.findall("item"):
        text = re.sub(r"<[^>]+>", " ", item.findtext("content:encoded", "", ns))
        words = len(text.split())
        if words < MIN_WORDS:
            continue
        url = item.findtext("link", "").strip()
        slug = url.rstrip("/").rsplit("/", 1)[-1]
        image = None
        enclosure = item.find("enclosure")
        if enclosure is not None and enclosure.get("url"):
            try:
                save_jpeg(Image.open(io.BytesIO(fetch(enclosure.get("url")))),
                          base / "img" / "writing" / f"{slug}.jpg", 720)
                image = f"img/writing/{slug}.jpg"
            except Exception as e:                      # a missing cover is not fatal
                print(f"cover skipped for {slug}: {e}", file=sys.stderr)
        posts.append({
            "title": item.findtext("title", "").strip(),
            "subtitle": (item.findtext("description") or "").strip(),
            "url": url,
            "date": email.utils.parsedate_to_datetime(item.findtext("pubDate")).date().isoformat(),
            "minutes": max(1, round(words / 220)),
            "image": image,
        })
    (base / "data").mkdir(exist_ok=True)
    (base / "data" / "writing.json").write_text(json.dumps(posts, indent=1, ensure_ascii=False) + "\n")
    print(f"writing: {len(posts)} posts")


def build_gallery(out):
    photos = []
    src = ROOT / "gallery"
    files = sorted((p for p in src.iterdir() if p.suffix.lower() in PHOTO_TYPES), reverse=True) if src.is_dir() else []
    for p in files:
        stem = re.sub(r"[^a-z0-9]+", "-", p.stem.lower()).strip("-") or "photo"
        try:
            with Image.open(p) as img:
                w, h = save_jpeg(img, out / "gallery" / f"{stem}.jpg", 1800, 82)
                save_jpeg(img, out / "gallery" / "thumbs" / f"{stem}.jpg", 640, 78)
        except Exception as e:
            print(f"photo skipped, {p.name}: {e}", file=sys.stderr)
            continue
        photos.append({"src": f"gallery/{stem}.jpg", "thumb": f"gallery/thumbs/{stem}.jpg",
                       "w": w, "h": h, "caption": re.sub(r"[_]+", " ", p.stem).strip()})
    (out / "data").mkdir(exist_ok=True)
    (out / "data" / "gallery.json").write_text(json.dumps(photos, indent=1, ensure_ascii=False) + "\n")
    print(f"gallery: {len(photos)} photos")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path)
    ap.add_argument("--writing-only", action="store_true")
    args = ap.parse_args()
    if args.writing_only:
        build_writing(ROOT)
        return
    if not args.out:
        ap.error("give --out DIR or --writing-only")
    out = args.out.resolve()
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(ROOT, out, ignore=lambda d, names: [n for n in names if n in SKIP] if Path(d) == ROOT else [])
    try:
        build_writing(out)
    except Exception as e:
        print(f"Substack feed not read ({e}); keeping the committed data/writing.json", file=sys.stderr)
    build_gallery(out)


if __name__ == "__main__":
    main()
