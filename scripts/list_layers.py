"""
List every layer of the Domty File Geodatabase with its office, product and route count.

SAFETY: like export_layer.py, it copies the .gdb to a temporary folder and reads
only the copy. The original is never opened.

Usage:
  python -I scripts/list_layers.py --gdb "D:/GDB_Domty_Team/Domty.gdb"
"""
from __future__ import annotations

import argparse
import shutil
import sys
import tempfile
from collections import Counter
from pathlib import Path

import pyogrio

sys.stdout.reconfigure(encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--gdb", required=True)
    args = ap.parse_args()
    src = Path(args.gdb)
    if not src.exists():
        sys.exit(f"GDB not found: {src}")

    with tempfile.TemporaryDirectory(prefix="gdbcopy_") as tmp:
        copy = Path(tmp) / src.name
        shutil.copytree(src, copy)
        rows = []
        for name, _ in pyogrio.list_layers(str(copy)):
            meta, _, _, fields = pyogrio.raw.read(str(copy), layer=name, read_geometry=False)
            cols = dict(zip(meta["fields"], fields))
            offices = Counter(str(v) for v in cols.get("Sales_Office_Name", []))
            sample = next((str(v) for v in cols.get("Route_Name", []) if v), "")
            rows.append((name, len(fields[0]) if fields else 0, ", ".join(offices), sample))

    print("layer\troutes\toffice(s)\tsample route name")
    for r in sorted(rows):
        print("\t".join(str(x) for x in r))


if __name__ == "__main__":
    main()
