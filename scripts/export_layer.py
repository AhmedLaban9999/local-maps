"""
Export one map (one product, one or more branches) from the Domty File Geodatabase,
then encrypt it for publishing.

SAFETY: the source .gdb is NEVER opened in place. It is copied to a temporary
folder first and every read happens on that copy, which is deleted afterwards.

Data comes from the company-wide layers (All_BK, All_TP, All_FR, All_FT + All_JC),
filtered by Sales_Office_Code. The plain GeoJSON stays in data/plain/ (git-ignored);
only the encrypted public/data/<slug>.dat is published (see encrypt_data.py).

Or from one named layer of any other geodatabase (same fields: Route_Name, Route_Code,
Sales_Office_Code ...); the request then only names the map and its product.

Usage:
  python -I scripts/export_layer.py "الصعيد تترباك"
  python -I scripts/export_layer.py "الخصوص مخبوزات" --gdb "D:/GDB_Domty_Team/Domty.gdb"
  python -I scripts/export_layer.py "المنيا تترباك" --gdb "D:/Restructuring/Restructuring/Restructuring.gdb" --layer Menia_TP_After
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

import numpy as np
import pyogrio
import shapely
from pyproj import Geod, Transformer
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
    s = "" if v is None else str(v).strip()
    try:
        return str(int(float(s))) if s else ""
    except ValueError:
        return s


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


def clean_path(p: str) -> str:
    """A path as pasted from Explorer ("Copy as path" adds quotes)."""
    return (p or "").strip().strip('"').strip("'").strip()


@contextmanager
def gdb_copy(gdb: str):
    """Yield a temporary read-only copy of a .gdb folder; the original is never opened."""
    src = Path(clean_path(gdb))
    if not src.is_dir():
        sys.exit(f"مش لاقي قاعدة البيانات: {src}")
    if src.suffix.lower() != ".gdb":
        sys.exit(f"المسار لازم يكون فولدر قاعدة بيانات بينتهي بـ .gdb: {src}")
    with tempfile.TemporaryDirectory(prefix="gdbcopy_") as tmp:
        copy = Path(tmp) / src.name
        # lock files belong to whoever has the GDB open (e.g. ArcGIS); not needed for reading
        shutil.copytree(src, copy, ignore=shutil.ignore_patterns("*.lock"))
        yield copy


def source_layers(copy: Path) -> list[tuple[str, str]]:
    """(name, geometry type) of every layer in the copy."""
    return [(str(n), str(t)) for n, t in pyogrio.list_layers(str(copy))]


def to_wgs84(crs: str | None, layer: str):
    """Function that reprojects a shapely geometry to EPSG:4326 (identity if already there)."""
    if crs == "EPSG:4326":
        return lambda g: g
    if not crs:
        sys.exit(f"الطبقة {layer} مالهاش نظام إحداثيات، ومقدرش أحدد مكانها على الخريطة.")
    tr = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
    return lambda g: shapely.transform(g, lambda xy: np.column_stack(tr.transform(xy[:, 0], xy[:, 1])))


def check_layer(copy: Path, layer: str) -> None:
    """Stop with an Arabic message unless `layer` exists and holds polygons with route names."""
    layers = dict(source_layers(copy))
    if layer not in layers:
        match = {n.lower(): n for n in layers}.get(layer.lower())
        hint = f" (قصدك {match}؟)" if match else ""
        sys.exit(f"مفيش طبقة اسمها {layer}{hint}. الطبقات الموجودة: {'، '.join(layers)}")
    if "polygon" not in layers[layer].lower():
        sys.exit(f"الطبقة {layer} مش حدود (نوعها {layers[layer]})؛ لازم تكون مضلعات خطوط.")
    fields = list(pyogrio.read_info(str(copy), layer=layer)["fields"])
    if "Route_Name" not in fields:
        sys.exit(f"الطبقة {layer} مفيهاش عمود Route_Name. الأعمدة: {'، '.join(fields)}")


def layer_offices(copy: Path, layer: str) -> dict[str, int] | None:
    """Route count per branch code in a layer, or None when it has no branch-code column."""
    if "Sales_Office_Code" not in list(pyogrio.read_info(str(copy), layer=layer)["fields"]):
        return None
    _, _, _, (codes,) = pyogrio.raw.read(str(copy), layer=layer, columns=["Sales_Office_Code"], read_geometry=False)
    counts: dict[str, int] = {}
    for v in codes:
        c = office_code(v)
        counts[c] = counts.get(c, 0) + 1
    return counts


def read_rows(gdb_copy: Path, plan: Plan) -> tuple[list[dict], list]:
    """Attribute rows and shapes of the plan's branches, from its layers."""
    rows, shapes = [], []
    wanted = set(plan.offices)
    for layer in plan.layers:
        if plan.layer:
            check_layer(gdb_copy, layer)
        meta, _, geoms, fields = pyogrio.raw.read(str(gdb_copy), layer=layer)
        crs = pyogrio.read_info(str(gdb_copy), layer=layer)["crs"]
        reproject = to_wgs84(str(crs) if crs else None, layer)
        cols = dict(zip(meta["fields"], fields))
        codes = cols.get("Sales_Office_Code")
        if codes is None:
            # a custom layer without branch codes: it belongs to the one branch that was named
            if len(plan.offices) != 1:
                sys.exit(f"الطبقة {layer} مفيهاش كود الفرع (Sales_Office_Code)، فاكتب فرع واحد بس في الطلب.")
            codes = [plan.offices[0]] * len(geoms)
        found = set()
        for i in range(len(geoms)):
            code = office_code(codes[i])
            found.add(code)
            if code not in wanted or geoms[i] is None:
                continue
            row = {k: (None if cols[k][i] is None else str(cols[k][i])) for k in KEEP if k in cols}
            row["Sales_Office_Code"] = code
            rows.append(row)
            shapes.append(reproject(shapely.from_wkb(geoms[i])))
        if plan.layer and not rows and geoms is not None and len(geoms):
            names = [OFFICES[c][1] if c in OFFICES else c for c in sorted(found) if c]
            sys.exit(f"الطبقة {layer} مفيهاش خطوط للفرع اللي طلبته. الفروع اللي فيها: {'، '.join(names)}")
    return rows, shapes


def custom_plan(plan: Plan, layer: str) -> Plan:
    """Point a plan at one layer of another geodatabase, with its own slug and title
    so it never replaces the regular map of the same branch and product."""
    plan.layer = layer
    slug = re.sub(r"[^a-z0-9]+", "-", layer.lower()).strip("-") or "layer"
    plan.slug = slug if slug != plan.slug else f"{slug}-layer"  # e.g. a layer named Minya_TP
    plan.skipped = []  # the title stays Arabic; the layer name goes in the subtitle
    return plan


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
    if plan.layer:
        subtitle = f"طبقة {plan.layer} · {subtitle}"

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
    results = []
    with gdb_copy(gdb) as copy:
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
    ap.add_argument("--layer", help="use this one layer of --gdb instead of the All_* layers")
    args = ap.parse_args()
    parsed = parse_request(args.request, check_available=not args.layer)
    for e in parsed.errors:
        print("ERROR", e)
    if not parsed.plans:
        sys.exit(1)
    plans = [custom_plan(parsed.plans[0], args.layer)] if args.layer else parsed.plans
    export_plans(plans, args.gdb)


if __name__ == "__main__":
    main()
