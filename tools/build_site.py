#!/usr/bin/env python3
"""Build the site for GitHub Pages.

  python tools/build_site.py --out _site     full build (used by .github/workflows/pages.yml)
  python tools/build_site.py --writing-only  refresh data/writing.json and img/writing/ in the repo

The full build copies the repository to OUT, then
  * reads the Substack feed into OUT/data/writing.json and saves the post covers to OUT/img/writing/
    (if the feed cannot be read, the committed copies are kept), and
  * turns the photos uploaded to gallery/ into web-sized JPEGs without EXIF/GPS data in OUT/gallery/,
    listed in OUT/data/gallery.json. The caption is the file name without its extension, and
  * adds a card to OUT/index.html for each file in papers/YEAR/ named after a DOI ("/" written as "_"):
    title, authors and journal come from Crossref, a figure (JPG, PNG, WebP, TIFF) shows on hover,
    a .txt file gives a card without a figure. DOIs already on the page are left as they are.
    Cards built here are on the page, so the ORCID list in js/main.js skips the same DOI.
Needs Pillow; pillow-heif adds iPhone HEIC photos.
"""
import argparse
import email.utils
import html
import io
import json
import re
import shutil
import sys
import urllib.parse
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
FIGURE_TYPES = PHOTO_TYPES | {".tif", ".tiff"}
CROSSREF = "https://api.crossref.org/works/"
ME = ("sharma", "ankush")  # family name and start of given name, set in bold in author lists
SKIP = {".git", ".github", ".claude", "tools", "gallery", "papers", "_site", "__pycache__"}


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


def text(s):
    """Crossref text (may hold <i>, <sub> and entities) as escaped plain HTML text."""
    return html.escape(" ".join(html.unescape(re.sub(r"<[^>]+>", "", s or "")).split()))


def crossref(stem):
    """The file name is the DOI with "/" written as "_": try the first "_" as "/", then every "_"."""
    for doi in dict.fromkeys([stem.replace("_", "/", 1), stem.replace("_", "/")]):
        try:
            return json.loads(fetch(CROSSREF + urllib.parse.quote(doi)))["message"]
        except Exception:
            pass
    return None


def authors(people):
    """Family name + initials, me in bold; long lists keep the first six, me and the last two."""
    names, me = [], -1
    for i, a in enumerate(people):
        family, given = a.get("family") or a.get("name") or "", a.get("given") or ""
        name = text(f"{family} {''.join(w[0].upper() for w in re.split(r'[\s.-]+', given) if w)}")
        if family.lower() == ME[0] and given.lower().startswith(ME[1]):
            name, me = f"<b>{name}</b>", i
        names.append(name)
    keep = sorted({*range(6), me, len(names) - 2, len(names) - 1} - {-1}) if len(names) > 10 else range(len(names))
    keep = [i for i in keep if 0 <= i < len(names)]
    s = names[keep[0]] if keep else ""
    for p, i in zip(keep, keep[1:]):
        s += (", … " if i > p + 1 else ", ") + names[i]
    return s, me


def build_papers(out):
    src = ROOT / "papers"
    files = sorted(p for p in src.rglob("*") if p.is_file() and p.name.startswith("10.")
                   and p.suffix.lower() in FIGURE_TYPES | {".txt"}) if src.is_dir() else []
    page = (out / "index.html").read_text(encoding="utf-8")
    known = {d.lower() for d in re.findall(r'href="https://doi\.org/([^"]+)"', page)}
    cards = {}
    for p in files:
        m = crossref(p.stem)
        if not m:
            print(f"paper skipped, {p.name}: DOI not found on Crossref yet", file=sys.stderr)
            continue
        doi = m["DOI"].lower()
        if doi in known:
            print(f"paper skipped, {p.name}: already on the page", file=sys.stderr)
            continue
        known.add(doi)
        date = ((m.get("issued") or {}).get("date-parts") or [[0]])[0]
        year = p.parent.name if re.fullmatch(r"\d{4}", p.parent.name) else str(date[0])
        names, me = authors(m.get("author", []))
        preprint = m.get("type") == "posted-content"
        if preprint:
            venue = f'<i>{text(((m.get("institution") or [{}])[0]).get("name") or "Preprint")}</i> <span class="badge">Preprint</span>'
        else:
            vol, iss, pg = m.get("volume") or "", m.get("issue"), m.get("page") or m.get("article-number") or ""
            num = vol + (f"({iss})" if vol and iss else "") + (":" if vol and pg else "") + pg
            venue = f'<i>{text((m.get("container-title") or [""])[0])}</i>' + (f" {text(num)}" if num else "")
        fig = ""
        if p.suffix.lower() in FIGURE_TYPES:
            slug = re.sub(r"[^a-z0-9]+", "-", doi).strip("-")
            try:
                with Image.open(p) as img:
                    if img.mode in ("RGBA", "LA", "P"):     # transparent figures go on white, not black
                        img = img.convert("RGBA")
                        bg = Image.new("RGB", img.size, "white")
                        bg.paste(img, mask=img.getchannel("A"))
                        img = bg
                    w, h = save_jpeg(img, out / "img" / "pubs" / f"{slug}.jpg", 900, 82)
            except Exception as e:
                print(f"figure skipped, {p.name}: {e}", file=sys.stderr)
            else:
                cap = "Figure from the preprint" if preprint else "Figure from the paper"
                lic = next((l["URL"] for l in m.get("license", []) if "creativecommons.org/licenses/" in l.get("URL", "")), "")
                cc = re.search(r"licenses/([a-z-]+)/([\d.]+)", lic)
                link = f' · <a href="{html.escape(lic)}" target="_blank" rel="noopener license">CC {cc[1].upper()} {cc[2]}</a>' if cc else ""
                fig = (f'\n                <figure class="pub__fig"><img src="img/pubs/{slug}.jpg" alt="{cap}" width="{w}" height="{h}" '
                       f'loading="lazy" decoding="async"><figcaption>{cap}{link}</figcaption></figure>')
        cat = " ".join(c for c in ("preprint" if preprint else "", "lead" if me == 0 else "") if c)
        cards.setdefault(year, []).append((date, f"""
              <li class="pub{' has-fig' if fig else ''}" data-cat="{cat}" data-year="{year}">
                <div>
                  <a class="pub__title" href="https://doi.org/{html.escape(doi)}" target="_blank" rel="noopener">{text((m.get("title") or [""])[0])}</a>
            <p class="pub__authors">{names}</p>
            <p class="pub__venue">{venue}</p>
                </div>{fig}
              </li>"""))
    for year, items in cards.items():
        block = "".join(c for _, c in sorted(items, reverse=True))     # newest first, above the others that year
        at = re.search(rf'<section class="pubyear" data-year="{year}">.*?<ol class="pubs pubs--cards">', page, re.S)
        if at:
            page = page[:at.end()] + block + page[at.end():]
            continue
        n = len(items)
        section = (f'\n          <section class="pubyear" data-year="{year}">\n            <h3 class="pubyear__label"><span>{year}</span>'
                   f'<small>{n} paper{"s" if n > 1 else ""}</small></h3>\n            <ol class="pubs pubs--cards">{block}\n            </ol>\n          </section>')
        years = list(re.finditer(r'\n[ \t]*<section class="pubyear" data-year="(\d+)">', page))
        older = [s for s in years if s[1] < year]
        pos = older[0].start() if older else page.index("</section>", years[-1].end()) + len("</section>")
        page = page[:pos] + section + page[pos:]
    (out / "index.html").write_text(page, encoding="utf-8")
    print(f"papers: {sum(len(v) for v in cards.values())} added")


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
    build_papers(out)


if __name__ == "__main__":
    main()
