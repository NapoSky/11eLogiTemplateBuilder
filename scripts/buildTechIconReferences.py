"""Refresh compact recognition templates from the Foxhole Wiki's original icons.

Run manually from the checkout with Python 3 and Pillow. Normal builds stay offline.
"""
import base64
import concurrent.futures
import io
import json
from pathlib import Path
import urllib.parse
import urllib.request

from PIL import Image, UnidentifiedImageError

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "scripts/data/wiki.snapshot.json"
ITEMS = ROOT / "public/itemData.json"
RESEARCH_STRUCTURES = ROOT / "src/data/techResearchStructures.json"
OUTPUT = ROOT / "public/tech-icon-references.json"
WIKI = "https://foxhole.wiki.gg"
SAMPLE = 32


def request(url):
    if not url.startswith(WIKI + "/"):
        raise ValueError(f"Unexpected image host: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "11eTemplateBuilder (Foxhole tech icon fingerprints)"})
    with urllib.request.urlopen(req, timeout=15) as response:
        return response.read(2_000_000)


def image_urls(titles):
    for offset in range(0, len(titles), 40):
        params = urllib.parse.urlencode({
            "action": "query", "format": "json", "formatversion": "2",
            "prop": "imageinfo", "iiprop": "url", "titles": "|".join(titles[offset:offset + 40]),
        })
        result = json.loads(request(f"{WIKI}/api.php?{params}"))
        for page in result["query"]["pages"]:
            if page.get("imageinfo"):
                yield page["title"], page["imageinfo"][0]["url"]


def fingerprint(url):
    payload = request(url)
    try:
        with Image.open(io.BytesIO(payload)) as image:
            if max(image.size) > 1024:
                return None
            rgba = image.convert("RGBA").resize((SAMPLE, SAMPLE), Image.Resampling.BILINEAR)
            vector = bytearray(SAMPLE ** 2)
            for index, (red, green, blue, alpha) in enumerate(rgba.getdata()):
                vector[index] = round(max(0, min(red, green, blue) - 145) * alpha / 255)
            return base64.b64encode(vector).decode() if any(vector) else None
    except UnidentifiedImageError:
        return None


def main():
    snapshot = json.loads(SNAPSHOT.read_text())
    catalogued = {item["itemName"] for item in json.loads(ITEMS.read_text()) if item["kind"] and not item.get("assetStatus")}
    catalogued.update(json.loads(RESEARCH_STRUCTURES.read_text()))
    by_image = {}
    for table in ("itemdata", "vehicles", "structures"):
        for row in snapshot["tables"][table]:
            filename = row.get("image") or ""
            name = row["name"].translate(str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "⧸": "/"}))
            if name in catalogued and filename.lower().endswith((".png", ".webp")):
                by_image.setdefault("File:" + filename.replace("_", " "), set()).add(name)
    # Both facility tiers use the Metalworks Factory icon. The scanner resolves them by occurrence in the tree.
    by_image.setdefault("File:FacilityRefinery2Icon.png", set()).add("Tier 2 Facilities")

    sources = dict(image_urls(sorted(by_image)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = pool.map(fingerprint, sources.values())
        templates = {title: value for title, value in zip(sources, results) if value}
    rows = sorted((name, vector) for title, vector in templates.items() for name in by_image[title])
    if len(rows) < len(catalogued) * 0.75:
        raise RuntimeError(f"Only {len(rows)} icon references resolved. Keeping the existing file.")
    data = {"source": WIKI, "snapshot": snapshot["capturedOn"], "sampleSize": SAMPLE, "icons": rows}
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(rows)} vanilla fingerprints from {len(catalogued)} catalogue items")


if __name__ == "__main__":
    main()
