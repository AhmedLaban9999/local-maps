---
name: new-map
description: Add, update or remove a route-map dashboard from the Domty geodatabase and publish it to GitHub Pages. Use whenever the user asks in Arabic or English for a map of a branch, several branches, a sector or all branches for a product line, e.g. "هات خريطة شبرامنت مخبوزات وارفعها", "المنصورة تترباك", "الدلتا كلها مخبوزات", "الصعيد تترباك", "كل الفروع مخبوزات", "حدّث خريطة الخصوص", "شيل خريطة قنا عصير".
---

# New map from the Domty geodatabase

The user names **where** (a branch, several branches, a sector, or all branches) and **which
product**. One map = one product. Reply in Egyptian Arabic with the live link.

The same workflow is available to the user without Claude: double-clicking `اطلب خريطة.bat`
opens an Arabic window (`tools/map-request.ps1`) that runs `scripts/request_map.py`.

## Hard rules

- **Never modify `D:/GDB_Domty_Team/Domty.gdb`.** Only touch it through the scripts in
  `scripts/`, which copy it to a temp folder and read the copy. Never open it with any other
  tool, never write next to it, never commit a `.gdb`.
- Run Python with `-I` (isolated mode).
- Never read, print, echo or ask for the value of `MAPS_PASSWORD` (`.env.local`). If a script
  says it is missing, ask the user to write it in `.env.local` themselves. To test in the
  browser, encrypt with a throwaway password via the `MAPS_PASSWORD` environment variable,
  then re-run `python -I scripts/encrypt_data.py` without it before publishing.
- Never commit `data/plain/`, `.env.local`, or any `public/data/*.geojson` (all git-ignored).
- Publishing is pre-approved for this workflow. Ask only when the request is ambiguous.

## 1. Understand the request

`scripts/catalog.py` holds the branches (keyed by `Sales_Office_Code`, which is stable across
layers even where English spellings differ), the 4 sectors, product aliases, which branch has
which product, and the Arabic parser. Check a request first, without changing anything:

```powershell
python -I scripts/request_map.py plan "<the user's words>"
python -I scripts/request_map.py catalog   # everything that can be requested
python -I scripts/request_map.py list      # maps already on the site
```

| Sector | Branches |
|---|---|
| القاهرة الكبرى | الخصوص، شبرامنت، القطامية |
| الإسكندرية | الإسكندرية |
| الدلتا | بنها، كفر الشيخ، المنصورة، المنوفية، الشرقية، طنطا، البحيرة |
| الصعيد | بني سويف، المنيا، أسيوط، سوهاج، قنا، الأقصر، أسوان |

Products: مخبوزات `BK` · تترباك `TP` · فريش وصناعات `FR` · عصير `JU` (layers FT + JC, only
قنا and الأقصر). Not every branch has every product (e.g. البحيرة has no مخبوزات): the plan
lists skipped branches. Two products in one request make two maps.

If the parser misses a spelling the user used, add it to the aliases in `catalog.py` rather
than working around it. If a branch or product appears in the GDB that `catalog.py` does not
know, check `python -I scripts/list_layers.py --gdb "D:/GDB_Domty_Team/Domty.gdb"` and update
`OFFICES` / `AVAILABLE`.

## 2. Make and publish

```powershell
python -I scripts/request_map.py run "<the user's words>"            # export, encrypt, push, wait for deploy
python -I scripts/request_map.py run "<the user's words>" --no-publish  # local only
```

It reads the `All_<CODE>` layers from a temp copy, keeps the requested branches, writes
`data/plain/<slug>.geojson` (local), encrypts to `public/data/<slug>.dat`, updates
`public/data/datasets.json`, commits `public/data`, pushes, waits for the GitHub Pages
workflow and prints `LINK <url>` lines. Re-running a request **updates** that map ("حدّث").

Slugs: `khosos-bk`, `mansoura-tanta-tp`, `delta-bk`, `upper-egypt-tp`, `cairo-fr`, `egypt-bk`.

If you changed code too (not just data), run `npx tsc --noEmit; npx eslint src; npm run build`
and commit the code before `run`, since `run` commits only `public/data`.

Multi-branch maps get a branch filter in the dashboard automatically (chips + `?office=<code>`).

## From a layer in another geodatabase

When the user gives a `.gdb` path and a layer name (e.g. a restructuring scenario
`D:\Restructuring\Restructuring\Restructuring.gdb` + `Menia_TP_After`, "عايز المنيا تترباك"),
the words only name the map and its product; the data is that one layer, read from a temp copy
(same never-modify rule as Domty.gdb):

```powershell
python -I scripts/request_map.py layers --gdb "<path.gdb>"                                   # its polygon layers
python -I scripts/request_map.py plan "المنيا تترباك" --gdb "<path.gdb>" --layer <Layer>     # checks layer, fields, branch
python -I scripts/request_map.py run  "المنيا تترباك" --gdb "<path.gdb>" --layer <Layer>
```

The layer needs polygons and `Route_Name`; `Route_Code` and `Sales_Office_Code` are used when
present (without a branch code, the request must name exactly one branch). Other CRSs are
reprojected to WGS84. The slug is the layer name (`menia-tp-after`), so it never replaces the
regular map; the title stays Arabic and the subtitle shows `طبقة <Layer>`. The window has the
same option (path, "اختار…", and a layer list that fills itself).

## Removing a map

Delete `public/data/<slug>.dat` and `data/plain/<slug>.geojson`, remove its entry from
`public/data/datasets.json`, then commit "Remove map: <slug>" and push. Keep at least one map.

## Changing the password

The user edits `.env.local`; then run `python -I scripts/encrypt_data.py` (re-encrypts every map
from `data/plain/`), commit `public/data` and push. Old saved passwords stop working.
