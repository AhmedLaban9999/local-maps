---
name: new-map
description: Add, update or remove a route-map dashboard from the Domty geodatabase and publish it to GitHub Pages. Use whenever the user asks in Arabic or English for a map/dashboard of a sales office and product line, e.g. "هات خريطة شبرامنت مخبوزات وارفعها", "اعمل داشبورد المنصورة تترباك", "حدّث خريطة الخصوص", "شيل خريطة قنا عصير", "كل خطوط المخبوزات".
---

# New map from the Domty geodatabase

The user names an **office** and a **product**; you turn that into one GDB layer, export it,
check it, publish it and reply with the live link. Reply in Egyptian Arabic.

## Hard rules

- **Never modify `D:/GDB_Domty_Team/Domty.gdb`.** Only touch it through `scripts/export_layer.py`
  and `scripts/list_layers.py`, which copy it to a temp folder and read the copy. Never open it
  with any other tool, never write next to it, never commit a `.gdb`.
- Run Python with `-I` (isolated mode).
- Publishing is pre-approved for this workflow: once the export and build pass, commit and push
  to `main` without asking again. Ask only when the layer is ambiguous or does not exist.

## 1. Request → layer

Layer name = `<Office>_<CODE>`. Spellings in the GDB are inconsistent; use this table.

| Office (Arabic) | BK prefix | TP / FR prefix |
|---|---|---|
| الإسكندرية | Alex | Alex |
| أسيوط | Assiut | Assiut |
| أسوان | Aswan | Aswan |
| البحيرة | — (no BK) | Behera |
| بنها | Benha | Benha |
| بني سويف | **Beni_suef** | **Beni_Suif** |
| كفر الشيخ | Kafr_elshiekh | Kafr_elshiekh |
| القطامية | Katameya | Katameya (FR only) |
| الخصوص | Khosos | Khosos (TP only) |
| الأقصر | Luxor | Luxor (also Luxor_FT) |
| المنصورة | Mansoura | Mansoura |
| المنيا | **Menia** | **Minya** |
| المنوفية | Menoufia | Menoufia |
| قنا | Qena | Qena (also Qena_JC) |
| شبرامنت | **Shbramant** | **Shabrmant** (TP only) |
| الشرقية | Sharkia | Sharkia |
| سوهاج | Sohag | Sohag |
| طنطا | Tanata | Tanata |

| Product the user says | Code |
|---|---|
| مخبوزات، عيش، بيكري | `BK` |
| تترباك، تتراباك، ألبان، لبن | `TP` |
| فريش، صناعات، جبن | `FR` |
| عصير | `FT` (الأقصر) / `JC` (قنا) |

- "كل الخطوط / كل المكاتب / مصر كلها" + product → `All_<CODE>` (e.g. `All_BK`, 342 routes).
- If the combination is missing from the table, or you are unsure, run the live list and pick
  from it (or ask the user, showing the close matches):
  ```powershell
  python -I scripts/list_layers.py --gdb "D:/GDB_Domty_Team/Domty.gdb"
  ```

## 2. Export

- slug = layer in lower case with `_` → `-` (`Shbramant_BK` → `shbramant-bk`).
- title = `<office Arabic> — <product Arabic>`; for `All_*`: `كل المكاتب — <product Arabic>`.

```powershell
python -I scripts/export_layer.py --gdb "D:/GDB_Domty_Team/Domty.gdb" --layer <Layer> --slug <slug> --title "<title>"
```

The script writes the plain GeoJSON to `data/plain/<slug>.geojson` (local only, git-ignored),
then **encrypts** it to `public/data/<slug>.dat` with the password in `.env.local`
(`MAPS_PASSWORD`), and updates `public/data/datasets.json` (titles and counts only, no
boundaries). It also strips the product word from route names, drops editor names, simplifies
boundaries and colours neighbours differently. Re-running it for an existing slug **updates**
that map (use for "حدّث").

Password rules:
- Never read, print, echo or ask for the value of `MAPS_PASSWORD`. If the script says it is
  missing, ask the user to write it in `.env.local` themselves.
- Never commit `data/plain/`, `.env.local`, or any `public/data/*.geojson` (all git-ignored).
- "غيّر كلمة السر": the user edits `.env.local`, then run `python -I scripts/encrypt_data.py`
  (re-encrypts every map) and publish. Old saved passwords stop working automatically.

Check the printed count against what `list_layers.py` reports for the layer.

## 3. Verify

```powershell
npx tsc --noEmit; npx eslint src; npm run build
```

All three must pass. If the dev server is running (`.claude/launch.json` → "dev", port 3210),
open `http://localhost:3210/<slug>/` in the Browser pane and take one screenshot to confirm the
routes draw and the panel shows the right title and count.

## 4. Publish

```powershell
git add public/data
git commit -m "Add map: <slug>"      # or "Update map: <slug>" / "Remove map: <slug>"
git push
```

The push triggers `.github/workflows/deploy.yml`. Wait for it:

```powershell
gh run watch --exit-status (gh run list --limit 1 --json databaseId --jq ".[0].databaseId")
```

Get the site root with `gh api "repos/{owner}/{repo}/pages" --jq .html_url` and reply with:

- the direct link `<site>/<slug>/`, and the index `<site>/`
- the route count, and one line on what the map shows.

## Removing a map

Delete `public/data/<slug>.dat` and `data/plain/<slug>.geojson`, remove its entry from `public/data/datasets.json`, then
verify and publish as above (commit "Remove map: <slug>"). Keep at least one map in the registry.

## Several maps in one request

Export each one, then run a single verify + one commit + one push for all of them.
