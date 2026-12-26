"""
Export one layer of the Domty File Geodatabase to a compact GeoJSON for the web dashboard,
then encrypt it for publishing (see encrypt_data.py; needs MAPS_PASSWORD in .env.local).

SAFETY: the source .gdb is NEVER opened in place. It is copied to a temporary
folder first and every read happens on that copy, which is deleted afterwards.

Usage:
  python -I scripts/export_layer.py --gdb "D:/GDB_Domty_Team/Domty.gdb" \
      --layer Khosos_BK --slug khosos-bk --title "الخصوص — مخبوزات" --product "مخبوزات"
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

import pyogrio
import shapely
from pyproj import Geod
from shapely.geometry import mapping

sys.path.insert(0, str(Path(__file__).resolve().parent))
from encrypt_data import encrypt_slugs  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "public" / "data"      # published: registry + encrypted maps
PLAIN_DIR = ROOT / "data" / "plain"      # local only (git-ignored): unencrypted GeoJSON
# Attributes that are safe to publish. Editor user names are deliberately dropped.
KEEP = ["Route_Name", "Route_Code", "Sales_Office_Name", "Sales_Office_Code",
        "Region_Name", "Region_Code", "status"]
PALETTE_SIZE = 8
GEOD = Geod(ellps="WGS84")


def round_coords(geom, nd=6):
    return shapely.set_precision(geom, 10 ** -nd)


def greedy_colors(geoms) -> list[int]:
    """Graph-colour polygons so neighbours never share a colour index."""
    tree = shapely.STRtree(geoms)
    buffered = [g.buffer(0.0002) for g in geoms]  # ~20 m: catch near-touching edges
    neighbours = [set() for _ in geoms]
    for i, b in enumerate(buffered):
        for j in tree.query(b, predicate="intersects"):
            if j != i:
                neighbours[i].add(int(j))
                neighbours[int(j)].add(i)
    order = sorted(range(len(geoms)), key=lambda i: -len(neighbours[i]))
    colours = [-1] * len(geoms)
    for i in order:
        used = {colours[j] for j in neighbours[i]}
        # spread colours: pick the least-used free index
        free = [c for c in range(PALETTE_SIZE) if c not in used] or list(range(PALETTE_SIZE))
        counts = {c: colours.count(c) for c in free}
        colours[i] = min(free, key=lambda c: counts[c])
    return colours


# Product words at the end of route names, in every spelling found in the GDB
# ("مخبوزات", "مخبوزا", "تتراباك", "- تتراباك", "تتراب", "فريش", "صناعات", "عصير" ...).
PRODUCT_SUFFIX = re.compile(r"[\s\-–]*(مخبوزات|مخبوزا|تترا?باك|تترا?ب|فريشات|فريش|صناعات|عصير)\s*$")

# Layer code -> Arabic product name.
PRODUCTS = {"BK": "مخبوزات", "TP": "تترباك", "FR": "فريش وصناعات", "FT": "عصير", "JC": "عصير"}


def short_name(full: str, product: str = "") -> str:
    s = (full or "").strip()
    stripped = PRODUCT_SUFFIX.sub("", s).strip(" -–")
    return stripped or s


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--gdb", required=True)
    ap.add_argument("--layer", required=True)
    # fail before the slow export if the password is missing
    from encrypt_data import read_password
    read_password()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--product", default="", help="Arabic product name; defaults from the layer code (BK, TP, FR...)")
    ap.add_argument("--tolerance", type=float, default=0.00004)  # degrees, ~4 m
    args = ap.parse_args()
    code = args.layer.rsplit("_", 1)[-1].upper()
    if not args.product:
        args.product = PRODUCTS.get(code, "")

    src = Path(args.gdb)
    if not src.exists():
        sys.exit(f"GDB not found: {src}")

    with tempfile.TemporaryDirectory(prefix="gdbcopy_") as tmp:
        copy = Path(tmp) / src.name
        shutil.copytree(src, copy)  # read-only copy; the original is never opened
        meta, _, geoms, fields = pyogrio.raw.read(str(copy), layer=args.layer)
        info = pyogrio.read_info(str(copy), layer=args.layer)

    crs = str(info["crs"])
    if crs != "EPSG:4326":
        sys.exit(f"Unexpected CRS {crs}; expected EPSG:4326")

    cols = dict(zip(meta["fields"], fields))
    shapes = shapely.from_wkb(geoms)
    shapes = shapely.make_valid(shapes)
    simplified = shapely.coverage_simplify(shapes, tolerance=args.tolerance)
    simplified = [round_coords(g) for g in simplified]
    colours = greedy_colors(list(shapes))

    features = []
    for i, geom in enumerate(simplified):
        props = {k: (None if cols[k][i] is None else str(cols[k][i])) for k in KEEP if k in cols}
        full = props.get("Route_Name") or ""
        area_m2 = abs(GEOD.geometry_area_perimeter(shapes[i])[0])
        label_pt = shapely.point_on_surface(shapes[i])
        minx, miny, maxx, maxy = shapes[i].bounds
        props.update(
            id=i,
            name=full,
            label=short_name(full, args.product),
            area_km2=round(area_m2 / 1e6, 3),
            color=colours[i],
            label_lng=round(label_pt.x, 6),
            label_lat=round(label_pt.y, 6),
            bbox=[round(v, 6) for v in (minx, miny, maxx, maxy)],
        )
        features.append({"type": "Feature", "id": i, "properties": props, "geometry": mapping(geom)})

    features.sort(key=lambda f: f["properties"]["label"])
    for new_id, f in enumerate(features):
        f["id"] = new_id
        f["properties"]["id"] = new_id

    total_bounds = shapely.total_bounds(shapes).round(6).tolist()
    first = features[0]["properties"] if features else {}
    offices = {f["properties"].get("Sales_Office_Name") for f in features}
    regions = {(f["properties"].get("Region_Name") or "").upper() for f in features}
    multi = len(offices) > 1
    fc = {
        "type": "FeatureCollection",
        "metadata": {
            "slug": args.slug,
            "title": args.title,
            "layer": args.layer,
            "product": args.product,
            "product_code": code,
            "office": None if multi else first.get("Sales_Office_Name"),
            "office_code": None if multi else first.get("Sales_Office_Code"),
            "office_count": len(offices),
            "region": first.get("Region_Name") if len(regions) == 1 else None,
            "count": len(features),
            "total_area_km2": round(sum(f["properties"]["area_km2"] for f in features), 2),
            "bbox": total_bounds,
        },
        "features": features,
    }

    PLAIN_DIR.mkdir(parents=True, exist_ok=True)
    out = PLAIN_DIR / f"{args.slug}.geojson"
    out.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # registry of all exported dashboards
    reg_path = DATA_DIR / "datasets.json"
    reg = json.loads(reg_path.read_text(encoding="utf-8")) if reg_path.exists() else []
    reg = [d for d in reg if d["slug"] != args.slug]
    # Only what the index page shows; the boundaries and bbox stay inside the encrypted file.
    reg.append({k: fc["metadata"][k] for k in ("slug", "title", "layer", "product", "product_code", "office", "office_count", "region", "count")})
    reg.sort(key=lambda d: d["title"])
    reg_path.write_text(json.dumps(reg, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"OK {args.layer}: {len(features)} features -> {out.relative_to(ROOT)} ({out.stat().st_size/1024:.0f} KB, local only)")
    encrypt_slugs([args.slug])


if __name__ == "__main__":
    main()
