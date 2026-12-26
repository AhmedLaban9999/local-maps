"""
Ask for a map in plain Arabic, then export, encrypt and publish it.

  python -I scripts/request_map.py plan "الصعيد تترباك"     # what would be made (no changes)
  python -I scripts/request_map.py run  "الصعيد تترباك"     # make it and publish it
  python -I scripts/request_map.py run  "..." --no-publish  # make it locally only
  python -I scripts/request_map.py catalog                  # what can be requested
  python -I scripts/request_map.py list                     # maps already on the site

Used by "اطلب خريطة.bat" (tools/map-request.ps1). Output is Arabic, line by line, so the
window can show progress; lines starting with "LINK " carry the map links.
"""
from __future__ import annotations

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


def describe(text: str):
    parsed = parse_request(text)
    have = {d["slug"] for d in existing()}
    base = site_url()
    for p in parsed.plans:
        names = [OFFICES[c][1] for c in p.offices]
        print(f"✔ خريطة: {p.title}")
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


def run(text: str, do_publish: bool) -> int:
    parsed = describe(text)
    if not parsed.plans:
        return 1
    print("")
    print("… بجهّز البيانات من نسخة مؤقتة من قاعدة البيانات (الأصل مش بيتلمس)")
    from export_layer import export_plans  # heavy imports only when needed

    metas = export_plans(parsed.plans)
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


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    cmd, rest = sys.argv[1], [a for a in sys.argv[2:] if not a.startswith("--")]
    text = " ".join(rest).strip()
    try:
        if cmd == "plan":
            return 0 if describe(text).plans else 1
        if cmd == "run":
            return run(text, "--no-publish" not in sys.argv)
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
