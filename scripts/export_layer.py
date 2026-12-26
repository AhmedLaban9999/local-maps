"""
Export one map (one product, one or more branches) from the Domty File Geodatabase,
then encrypt it for publishing.

SAFETY: the source .gdb is NEVER opened in place. It is copied to a temporary
folder first and every read happens on that copy, which is deleted afterwards.

Data comes from the company-wide layers (All_BK, All_TP, All_FR, All_FT + All_JC),
filtered by Sales_Office_Code. The plain GeoJSON stays in data/plain/ (git-ignored);
only the encrypted public/data/<slug>.dat is published (see encrypt_data.py).

Usage:
  python -I scripts/export_layer.py "الصعيد تترباك"
  python -I scripts/export_layer.py "الخصوص مخبوزات" --gdb "D:/GDB_Domty_Team/Domty.gdb"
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
from catalog import OFFICES, PRODUCTS, REGIONS, Plan, branches_ar, parse_request  # noqa: E402
from encrypt_data import encrypt_slugs, read_password  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "public" / "data"      # published: registry + encrypted maps
PLAIN_DIR = ROOT / "data" / "plain"      # local only (git-ignored): unencrypted GeoJSON
DEFAULT_GDB = "D:/GDB_Domty_Team/Domty.gdb"
# Attributes that are safe to publish. Editor user names are deliberately dropped.
KEEP = ["Route_Name", "Route_Code", "Sales_Office_Name", "Sales_Office_Code",
        "Region_Name", "Region_Code", "status"]
PALETTE_SIZE = 8
TOLERANCE = 0.00004  # degrees, ~4 m
GEOD = Geod(ellps="WGS84")

# Product words at the end of route names, in every spelling found in the GDB
# ("مخبوزات", "مخبوزا", "تتراباك", "- تتراباك", "تتراب", "فريش", "صناعات", "عصير" ...).
PRODUCT_SUFFIX = re.compile(r"[\s\-–]*(مخبوزات|مخبوزا|تترا?باك|تترا?ب|فريشات|فريش|صناعات|عصير)\s*$")


def short_name(full: str) -> str:
    s = (full or "").strip()
    stripped = PRODUCT_SUFFIX.sub("", s).strip(" -–")
    return stripped or s


def office_code(v) -> str:
    return str(int(v)) if v is not None and str(v).strip() else ""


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
        free = [c for c in range(PALETTE_SIZE) if c not in used] or list(range(PALETTE_SIZE))
        counts = {c: colours.count(c) for c in free}
        colours[i] = min(free, key=lambda c: counts[c])
    return colours


def read_rows(gdb_copy: Path, plan: Plan) -> tuple[list[dict], list]:
    """Attribute rows and shapes of the plan's branches, from its All_* layers."""
    rows, shapes = [], []
    wanted = set(plan.offices)
    for layer in plan.layers:
        meta, _, geoms, fields = pyogrio.raw.read(str(gdb_copy), layer=layer)
        crs = str(pyogrio.read_info(str(gdb_copy), layer=layer)["crs"])
        if crs != "EPSG:4326":
            sys.exit(f"Unexpected CRS {crs} in {layer}; expected EPSG:4326")
        cols = dict(zip(meta["fields"], fields))
        for i in range(len(geoms)):
            if office_code(cols["Sales_Office_Code"][i]) not in wanted or geoms[i] is None:
                continue
            rows.append({k: (None if cols[k][i] is None else str(cols[k][i])) for k in KEEP if k in cols})
            shapes.append(shapely.from_wkb(geoms[i]))
    return rows, shapes


def build_collection(plan: Plan, rows: list[dict], shapes: list) -> dict:
    shapes = list(shapely.make_valid(shapes))
    simplified = [shapely.set_precision(g, 1e-6) for g in shapely.coverage_simplify(shapes, tolerance=TOLERANCE)]
    colours = greedy_colors(shapes)

    features = []
    for i, geom in enumerate(simplified):
        props = dict(rows[i])
        code = office_code(props.get("Sales_Office_Code"))
        props["Sales_Office_Code"] = code
        _, office_ar, region, _ = OFFICES[code]
        full = props.get("Route_Name") or ""
        minx, miny, maxx, maxy = shapes[i].bounds
        pt = shapely.point_on_surface(shapes[i])
        props.update(
            id=i,
            name=full,
            label=short_name(full),
            office_code=code,
            office_ar=office_ar,
            region_ar=REGIONS[region][1],
            area_km2=round(abs(GEOD.geometry_area_perimeter(shapes[i])[0]) / 1e6, 3),
            color=colours[i],
            label_lng=round(pt.x, 6),
            label_lat=round(pt.y, 6),
            bbox=[round(v, 6) for v in (minx, miny, maxx, maxy)],
        )
        features.append({"type": "Feature", "id": i, "properties": props, "geometry": mapping(geom)})

    features.sort(key=lambda f: (f["properties"]["label"], f["properties"].get("Route_Code") or ""))
    for new_id, f in enumerate(features):
        f["id"] = f["properties"]["id"] = new_id

    # per-branch summary for the branch filter
    offices = []
    for code in plan.offices:
        fs = [f for f in features if f["properties"]["office_code"] == code]
        if not fs:
            continue
        bb = [f["properties"]["bbox"] for f in fs]
        offices.append({
            "code": code,
            "ar": OFFICES[code][1],
            "region_ar": REGIONS[OFFICES[code][2]][1],
            "count": len(fs),
            "bbox": [min(b[0] for b in bb), min(b[1] for b in bb), max(b[2] for b in bb), max(b[3] for b in bb)],
        })

    regions = {o["region_ar"] for o in offices}
    if len(offices) == 1:
        subtitle = f"مكتب مبيعات {offices[0]['ar']} · {offices[0]['region_ar']}"
    else:
        subtitle = f"{branches_ar(len(offices))} · " + ("، ".join(sorted(regions)) if len(regions) <= 2 else "كل القطاعات")

    return {
        "type": "FeatureCollection",
        "metadata": {
            "slug": plan.slug,
            "title": plan.title,
            "layer": " + ".join(plan.layers),
            "product": PRODUCTS[plan.product][1],
            "product_code": plan.product,
            "subtitle": subtitle,
            "office": offices[0]["ar"] if len(offices) == 1 else None,
            "office_count": len(offices),
            "offices": offices,
            "region": offices[0]["region_ar"] if len(regions) == 1 else None,
            "count": len(features),
            "total_area_km2": round(sum(f["properties"]["area_km2"] for f in features), 2),
            "bbox": [round(v, 6) for v in shapely.total_bounds(shapes).tolist()],
        },
        "features": features,
    }


# Public registry: only what the index page shows. Boundaries and bboxes stay encrypted.
REGISTRY_KEYS = ("slug", "title", "layer", "product", "product_code", "subtitle", "office", "office_count", "region", "count")


def export_plans(plans: list[Plan], gdb: str = DEFAULT_GDB) -> list[dict]:
    read_password()  # fail before the slow part if the password is missing
    src = Path(gdb)
    if not src.exists():
        sys.exit(f"GDB not found: {src}")
    results = []
    with tempfile.TemporaryDirectory(prefix="gdbcopy_") as tmp:
        copy = Path(tmp) / src.name
        shutil.copytree(src, copy)  # read-only copy; the original is never opened
        for plan in plans:
            rows, shapes = read_rows(copy, plan)
            if not rows:
                print(f"SKIP {plan.slug}: no routes found")
                continue
            results.append(build_collection(plan, rows, shapes))

    PLAIN_DIR.mkdir(parents=True, exist_ok=True)
    reg_path = DATA_DIR / "datasets.json"
    reg = json.loads(reg_path.read_text(encoding="utf-8")) if reg_path.exists() else []
    for fc in results:
        m = fc["metadata"]
        out = PLAIN_DIR / f"{m['slug']}.geojson"
        out.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"OK {m['slug']}: {m['count']} routes, {m['office_count']} branch(es) -> {out.relative_to(ROOT)} (local only)")
        reg = [d for d in reg if d["slug"] != m["slug"]]
        reg.append({k: m.get(k) for k in REGISTRY_KEYS})
    reg.sort(key=lambda d: (d.get("product_code") or "", d["title"]))
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    reg_path.write_text(json.dumps(reg, ensure_ascii=False, indent=2), encoding="utf-8")
    if results:
        encrypt_slugs([fc["metadata"]["slug"] for fc in results])
    return [fc["metadata"] for fc in results]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("request", help='Arabic request, e.g. "الصعيد تترباك"')
    ap.add_argument("--gdb", default=DEFAULT_GDB)
    args = ap.parse_args()
    parsed = parse_request(args.request)
    for e in parsed.errors:
        print("ERROR", e)
    if not parsed.plans:
        sys.exit(1)
    export_plans(parsed.plans, args.gdb)


if __name__ == "__main__":
    main()
