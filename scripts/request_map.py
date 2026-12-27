"""
Ask for a map in plain Arabic, then export, encrypt and publish it.

  python -I scripts/request_map.py plan "الصعيد تترباك"     # what would be made (no changes)
  python -I scripts/request_map.py run  "الصعيد تترباك"     # make it and publish it
  python -I scripts/request_map.py run  "..." --no-publish  # make it locally only
  python -I scripts/request_map.py catalog                  # what can be requested
  python -I scripts/request_map.py list                     # maps already on the site

From one layer of another geodatabase (the words then only name the map and its product):
  python -I scripts/request_map.py run "المنيا تترباك" --gdb "D:/Restructuring/Restructuring/Restructuring.gdb" --layer Menia_TP_After
  python -I scripts/request_map.py layers --gdb "D:/.../X.gdb"   # its polygon layers

Used by "اطلب خريطة.bat" (tools/map-request.ps1). Output is Arabic, line by line, so the
window can show progress; lines starting with "LINK " carry the map links.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
sys.stderr = sys.stdout  # one stream for the window

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog import OFFICES, PRODUCTS, branches_ar, catalog_text, parse_request  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "public" / "data" / "datasets.json"


def tool(name: str, fallback: str) -> str:
    return shutil.which(name) or fallback


GIT = tool("git", r"C:\Program Files\Git\cmd\git.exe")
GH = tool("gh", r"C:\Program Files\GitHub CLI\gh.exe")


def sh(*cmd: str, check: bool = True) -> str:
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd[:3])} …\n{(r.stderr or r.stdout).strip()}")
    return r.stdout.strip()


def site_url() -> str:
    """https://<owner>.github.io/<repo>/ from the git remote."""
    try:
        url = sh(GIT, "remote", "get-url", "origin")
    except RuntimeError:
        return ""
    owner_repo = url.rstrip("/").removesuffix(".git").split("github.com")[-1].strip("/:")
    owner, repo = owner_repo.split("/")[:2]
    return f"https://{owner.lower()}.github.io/{repo}/"


def existing() -> list[dict]:
    return json.loads(REGISTRY.read_text(encoding="utf-8")) if REGISTRY.exists() else []


def describe(text: str, gdb: str | None = None, layer: str | None = None):
    """Print what would be made. With gdb+layer the data comes from that one layer."""
    parsed = parse_request(text, check_available=not layer)
    if layer and parsed.plans:
        from export_layer import check_layer, custom_plan, gdb_copy, layer_offices  # heavy imports only when needed

        if len(parsed.plans) > 1:
            parsed.errors.append("الطبقة الواحدة بتعمل خريطة واحدة: اكتب منتج واحد بس.")
            parsed.plans = []
        else:
            with gdb_copy(gdb) as copy:
                check_layer(copy, layer)
                counts = layer_offices(copy, layer)
            plan = parsed.plans[0]
            if counts is not None:
                hit = [c for c in plan.offices if c in counts]
                if not hit:
                    there = "، ".join(OFFICES[c][1] if c in OFFICES else c for c in counts if c)
                    parsed.errors.append(f"الطبقة {layer} مفيهاش خطوط للفرع اللي طلبته. الفروع اللي فيها: {there}")
                    parsed.plans = []
                else:
                    plan.offices = hit
                    print(f"… الطبقة فيها {sum(counts[c] for c in hit)} خط للفروع المطلوبة")
            elif len(plan.offices) != 1:
                parsed.errors.append(f"الطبقة {layer} مفيهاش كود الفرع، فاكتب فرع واحد بس في الطلب.")
                parsed.plans = []
            if parsed.plans:
                parsed.plans = [custom_plan(plan, layer)]
    have = {d["slug"] for d in existing()}
    base = site_url()
    for p in parsed.plans:
        names = [OFFICES[c][1] for c in p.offices]
        print(f"✔ خريطة: {p.title}" + (f" (طبقة {layer})" if layer else ""))
        if layer:
            print(f"   • من الطبقة {layer} في {Path(clean(gdb)).name} (نسخة مؤقتة، الأصل مش بيتلمس)")
        print(f"   • {branches_ar(len(names))}: {'، '.join(names)}")
        if p.skipped:
            print(f"   • مفيش {PRODUCTS[p.product][1]} في: {'، '.join(p.skipped)} (مش هتدخل في الخريطة)")
        print(f"   • {'موجودة قبل كده وهتتحدّث' if p.slug in have else 'خريطة جديدة'}: {base}{p.slug}/")
    for e in parsed.errors:
        print(f"✖ {e}")
    if parsed.unknown and parsed.plans:
        print(f"ملحوظة: الكلمات دي مفهمتهاش واتجاهلتها: {'، '.join(parsed.unknown)}")
    return parsed


def publish(slugs: list[str], titles: list[str]) -> None:
    print("… برفع الخرايط على GitHub")
    sh(GIT, "add", "public/data")
    if not sh(GIT, "status", "--porcelain", "public/data"):
        print("مفيش تغيير يترفع.")
        return
    sh(GIT, "commit", "-q", "-m", "Map: " + ", ".join(slugs))
    sha = sh(GIT, "rev-parse", "HEAD")
    sh(GIT, "push", "-q")
    print("… اترفعت، ومستني GitHub يخلّص النشر (حوالي دقيقة)")

    run_id = ""
    for _ in range(30):  # the workflow run appears a few seconds after the push
        run_id = sh(GH, "run", "list", "--commit", sha, "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId", check=False)
        if run_id:
            break
        time.sleep(3)
    if not run_id:
        raise RuntimeError("مقدرتش ألاقي عملية النشر على GitHub. افتح تبويب Actions في الريبو.")
    r = subprocess.run([GH, "run", "watch", run_id, "--exit-status", "--interval", "10"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError("النشر على GitHub فشل. افتح تبويب Actions في الريبو وشوف السبب.")


def run(text: str, do_publish: bool, gdb: str | None = None, layer: str | None = None) -> int:
    parsed = describe(text, gdb, layer)
    if not parsed.plans:
        return 1
    print("")
    print("… بجهّز البيانات من نسخة مؤقتة من قاعدة البيانات (الأصل مش بيتلمس)")
    from export_layer import DEFAULT_GDB, export_plans  # heavy imports only when needed

    metas = export_plans(parsed.plans, gdb or DEFAULT_GDB)
    for m in metas:
        print(f"✔ {m['title']}: {m['count']} خط في {branches_ar(m['office_count'])}، ومتشفّرة")
    if not metas:
        print("✖ مطلعش أي خطوط.")
        return 1
    if do_publish:
        publish([m["slug"] for m in metas], [m["title"] for m in metas])
    base = site_url()
    print("")
    print("✔ خلصت! الخرايط:" if do_publish else "✔ خلصت محليًا (من غير رفع):")
    for m in metas:
        print(f"LINK {base}{m['slug']}/")
    return 0


def clean(p: str | None) -> str:
    return (p or "").strip().strip('"').strip("'").strip()


def main() -> int:
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument("cmd", nargs="?")
    ap.add_argument("words", nargs="*")
    ap.add_argument("--gdb")
    ap.add_argument("--layer")
    ap.add_argument("--no-publish", action="store_true")
    args = ap.parse_args()
    if not args.cmd:
        print(__doc__)
        return 1
    cmd, text = args.cmd, " ".join(args.words).strip()
    gdb, layer = clean(args.gdb) or None, clean(args.layer) or None
    try:
        if layer and not gdb:
            print("✖ اكتب مسار قاعدة البيانات اللي فيها الطبقة.")
            return 1
        if cmd == "plan":
            return 0 if describe(text, gdb, layer).plans else 1
        if cmd == "run":
            return run(text, not args.no_publish, gdb, layer)
        if cmd == "layers":  # polygon layers of --gdb, one "LAYER <name>" line each
            from export_layer import gdb_copy, source_layers

            with gdb_copy(gdb or "") as copy:
                for name, kind in source_layers(copy):
                    if "polygon" in kind.lower():
                        print(f"LAYER {name}")
            return 0
        if cmd == "catalog":
            print(catalog_text())
            return 0
        if cmd == "list":
            base = site_url()
            for d in existing():
                print(f"• {d['title']} ({d['count']} خط) — {base}{d['slug']}/")
            return 0
        print(__doc__)
        return 1
    except SystemExit as e:  # export/encrypt stop with a message
        print(f"✖ {e}")
        return 1
    except Exception as e:  # noqa: BLE001
        print(f"✖ حصلت مشكلة: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
