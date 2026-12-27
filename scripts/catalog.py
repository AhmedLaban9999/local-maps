"""
What can be requested, and how an Arabic request is understood.

Branches are keyed by Sales_Office_Code, which is the same in every layer even where
the English name is spelt differently (Menia / Minya, Shbramant / Shabrmant ...).
Data comes from the company-wide layers All_<CODE>, filtered by branch.

    parse_request("الصعيد تترباك")   -> one plan: Upper Egypt branches, Tetra Pak
    parse_request("المنصورة وطنطا مخبوزات وتترباك") -> two plans (one map per product)
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# ── branches ────────────────────────────────────────────────────────────────
# code: (slug, Arabic name, region code, aliases as the user may type them)
OFFICES: dict[str, tuple[str, str, str, list[str]]] = {
    "1030": ("khosos", "الخصوص", "01", ["الخصوص"]),
    "1020": ("shubramant", "شبرامنت", "01", ["شبرامنت", "شبرا منت", "شبرامانت"]),
    "1220": ("katameya", "القطامية", "01", ["القطامية", "القطاميا"]),
    "1100": ("alex", "الإسكندرية", "02", ["الإسكندرية", "اسكندرية", "إسكندرية", "الاسكندراني", "اسكندرانية", "alex"]),
    "1040": ("benha", "بنها", "03", ["بنها"]),
    "1080": ("kafr-elsheikh", "كفر الشيخ", "03", ["كفر الشيخ", "كفرالشيخ"]),
    "1200": ("mansoura", "المنصورة", "03", ["المنصورة"]),
    "1050": ("menoufia", "المنوفية", "03", ["المنوفية", "منوف", "شبين الكوم"]),
    "1060": ("sharkia", "الشرقية", "03", ["الشرقية", "الزقازيق"]),
    "1070": ("tanta", "طنطا", "03", ["طنطا", "الغربية"]),
    "1090": ("behera", "البحيرة", "03", ["البحيرة", "دمنهور"]),
    "1120": ("beni-suef", "بني سويف", "04", ["بني سويف", "بنى سويف", "بنيسويف"]),
    "1110": ("minya", "المنيا", "04", ["المنيا", "منيا"]),
    "1190": ("assiut", "أسيوط", "04", ["أسيوط", "اسيوط", "أسيوط"]),
    "1130": ("sohag", "سوهاج", "04", ["سوهاج"]),
    "1140": ("qena", "قنا", "04", ["قنا"]),
    "1150": ("luxor", "الأقصر", "04", ["الأقصر", "الاقصر", "اقصر"]),
    "1180": ("aswan", "أسوان", "04", ["أسوان", "اسوان"]),
}

# ── sectors (regions) ───────────────────────────────────────────────────────
REGIONS: dict[str, tuple[str, str, list[str]]] = {
    "01": ("cairo", "القاهرة الكبرى", ["القاهرة الكبرى", "القاهرة", "القاهره الكبري", "كايرو", "جريتر كايرو"]),
    "02": ("alex", "الإسكندرية", []),  # one branch: requested through the branch name
    "03": ("delta", "الدلتا", ["الدلتا", "دلتا", "وجه بحري", "بحري"]),
    "04": ("upper-egypt", "الصعيد", ["الصعيد", "صعيد", "وجه قبلي", "قبلي"]),
}
ALL_ALIASES = ["مصر كلها", "كل مصر", "كل الفروع", "كل المكاتب", "كل الجمهورية", "الجمهورية", "مصر", "الكل", "كله"]

# ── products (one map = one product) ────────────────────────────────────────
# key: (slug, Arabic name, GDB layer codes, aliases)
PRODUCTS: dict[str, tuple[str, str, list[str], list[str]]] = {
    "BK": ("bk", "مخبوزات", ["BK"], ["مخبوزات", "مخبوز", "مخبوزا", "عيش", "خبز", "بيكري", "بيكرى", "كيك"]),
    "TP": ("tp", "تترباك", ["TP"], ["تترباك", "تتراباك", "تيترا باك", "تيتراباك", "تترا", "تيترا", "ألبان", "البان", "لبن"]),
    "FR": ("fr", "فريش وصناعات", ["FR"], ["فريش", "فريشات", "صناعات", "جبن", "جبنة"]),
    "JU": ("ju", "عصير", ["FT", "JC"], ["عصير", "عصاير", "عصائر", "جوس"]),
}

# Which branches carry which product (from the GDB, All_* layers, 2026-12).
AVAILABLE: dict[str, set[str]] = {
    "BK": {"1030", "1020", "1220", "1100", "1040", "1080", "1200", "1050", "1060", "1070",
           "1120", "1110", "1190", "1130", "1140", "1150", "1180"},
    "TP": {"1030", "1020", "1100", "1040", "1080", "1200", "1050", "1060", "1070", "1090",
           "1120", "1110", "1190", "1130", "1140", "1150", "1180"},
    "FR": {"1220", "1100", "1040", "1080", "1200", "1050", "1060", "1070", "1090",
           "1120", "1110", "1190", "1130", "1140", "1150", "1180"},
    "JU": {"1150", "1140"},
}

# Words that carry no meaning for the request.
STOP = {
    "عايز", "عاوز", "عايزه", "هات", "هاتلي", "هاتلى", "اعمل", "اعملي", "اعملى", "ابعت", "ابعتلي",
    "ارفع", "وارفع", "ارفعها", "وارفعها", "خريطه", "خريطة", "خرايط", "خرائط", "داشبورد", "لوحه",
    "كل", "كلها", "كله", "بتاع", "بتاعه", "بتاعت", "بتوع", "منطقه", "قطاع", "فرع", "فروع", "مكتب",
    "مكاتب", "خطوط", "خط", "و", "من", "في", "علي", "على", "لو", "سمحت", "يا", "باشا", "بس", "مع",
    "ال", "الخاصه", "عشان", "لي", "ليا", "انا", "دي", "ده", "كمان", "تاني", "جديده", "جديد",
}


def branches_ar(n: int) -> str:
    """Arabic count of branches: فرع واحد / فرعين / 3 فروع / 11 فرع."""
    if n == 1:
        return "فرع واحد"
    if n == 2:
        return "فرعين"
    return f"{n} فروع" if n <= 10 else f"{n} فرع"


def norm(s: str) -> str:
    s = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", s)  # diacritics, tatweel
    s = re.sub("[أإآٱ]", "ا", s).replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي")
    s = re.sub(r"[^\w\s]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def _tok(word: str) -> str:
    """Drop a leading و (and) and ال (the), so 'والمنيا' matches 'المنيا' and 'منيا'."""
    if len(word) > 3 and word.startswith("و"):
        word = word[1:]
    if len(word) > 3 and word.startswith("ال"):
        word = word[2:]
    return word


def _tokens(s: str) -> list[str]:
    return [_tok(w) for w in norm(s).split()]


def _alias_table() -> list[tuple[list[str], str, str]]:
    """(alias tokens, kind, key), longest aliases first so 'كفر الشيخ' beats 'الشيخ'."""
    rows: list[tuple[list[str], str, str]] = []
    for code, (_, ar, _, aliases) in OFFICES.items():
        for a in {ar, *aliases}:
            rows.append((_tokens(a), "office", code))
    for code, (_, ar, aliases) in REGIONS.items():
        for a in aliases:
            rows.append((_tokens(a), "region", code))
    for a in ALL_ALIASES:
        rows.append((_tokens(a), "all", "*"))
    for key, (_, ar, _, aliases) in PRODUCTS.items():
        for a in {ar, *aliases}:
            rows.append((_tokens(a), "product", key))
    rows.sort(key=lambda r: -len(r[0]))
    return rows


ALIASES = _alias_table()


@dataclass
class Plan:
    product: str                     # PRODUCTS key
    offices: list[str]               # office codes, in a stable order
    slug: str
    title: str
    area_label: str                  # "الدلتا", "كل الفروع", "المنصورة وطنطا"
    skipped: list[str] = field(default_factory=list)  # requested branches without this product
    layer: str | None = None         # a specific layer (custom source) instead of the All_* layers

    @property
    def layers(self) -> list[str]:
        if self.layer:
            return [self.layer]
        return [f"All_{c}" for c in PRODUCTS[self.product][2]]


@dataclass
class Parsed:
    plans: list[Plan]
    errors: list[str]
    unknown: list[str]


def _order(codes: set[str]) -> list[str]:
    return [c for c in OFFICES if c in codes]


def _area(offices: set[str], regions: set[str], everything: bool) -> tuple[str, str]:
    """Slug part and Arabic label for the requested area."""
    if everything:
        return "egypt", "كل الفروع"
    parts_slug, parts_ar = [], []
    for r in sorted(regions):
        parts_slug.append(REGIONS[r][0])
        parts_ar.append(REGIONS[r][1])
    for c in _order(offices):
        if OFFICES[c][2] not in regions:
            parts_slug.append(OFFICES[c][0])
            parts_ar.append(OFFICES[c][1])
    label = parts_ar[0] if len(parts_ar) == 1 else "، ".join(parts_ar[:-1]) + " و" + parts_ar[-1]
    return "-".join(parts_slug), label


def parse_request(text: str, check_available: bool = True) -> Parsed:
    """check_available=False skips the "branch has this product in Domty.gdb" check
    (used when the data comes from another geodatabase/layer)."""
    toks = _tokens(text)
    used = [False] * len(toks)
    offices: set[str] = set()
    regions: set[str] = set()
    products: list[str] = []
    everything = False

    for alias, kind, key in ALIASES:
        n = len(alias)
        for i in range(len(toks) - n + 1):
            if any(used[i:i + n]) or toks[i:i + n] != alias:
                continue
            for j in range(i, i + n):
                used[j] = True
            if kind == "office":
                offices.add(key)
            elif kind == "region":
                regions.add(key)
            elif kind == "all":
                everything = True
            elif key not in products:
                products.append(key)

    unknown = [w for w, u in zip(norm(text).split(), used) if not u and _tok(w) not in {_tok(s) for s in STOP} and w not in STOP]
    errors: list[str] = []
    if not products:
        errors.append("مش واضح المنتج. اكتب واحد من: " + "، ".join(p[1] for p in PRODUCTS.values()) + ".")
    if not (offices or regions or everything):
        errors.append("مش واضح الفرع أو القطاع. مثلاً: الخصوص، المنصورة، الدلتا، الصعيد، القاهرة الكبرى، أو \"كل الفروع\".")
    if errors:
        return Parsed([], errors, unknown)

    wanted: set[str] = set(OFFICES) if everything else set(offices)
    for r in regions:
        wanted |= {c for c, o in OFFICES.items() if o[2] == r}

    plans: list[Plan] = []
    for p in products:
        have = wanted & AVAILABLE[p] if check_available else set(wanted)
        skipped = [OFFICES[c][1] for c in _order(wanted - have)]
        if not have:
            errors.append(f"مفيش {PRODUCTS[p][1]} في {'، '.join(skipped)} في قاعدة البيانات.")
            continue
        if everything:
            slug_area, label = _area(set(), set(), True)
        else:
            # describe what was asked for, but only over branches that carry the product
            slug_area, label = _area({c for c in offices if c in have}, regions, False)
            if not slug_area:  # e.g. region asked but no explicit branch survived
                slug_area, label = _area(have, set(), False)
        plans.append(Plan(
            product=p,
            offices=_order(have),
            slug=f"{slug_area}-{PRODUCTS[p][0]}",
            title=f"{label} — {PRODUCTS[p][1]}",
            area_label=label,
            skipped=skipped if not everything else [],
        ))
    return Parsed(plans, errors, unknown)


def catalog_text() -> str:
    """Arabic table of what can be requested."""
    lines = ["المتاح في قاعدة البيانات، فرع فرع:"]
    for r, (_, rar, _) in REGIONS.items():
        lines += ["", f"قطاع {rar}:"]
        for c, (_, ar, reg, _) in OFFICES.items():
            if reg == r:
                have = [PRODUCTS[p][1] for p in PRODUCTS if c in AVAILABLE[p]]
                lines.append(f"   • {ar}: {'، '.join(have)}")
    lines += ["", "تقدر تطلب فرع، أو أكتر من فرع، أو قطاع كامل (القاهرة الكبرى، الدلتا، الصعيد)، أو كل الفروع.",
              "أمثلة: الخصوص مخبوزات · المنصورة وطنطا تترباك · الدلتا مخبوزات · الصعيد تترباك · كل الفروع مخبوزات · الصعيد مخبوزات وتترباك"]
    return "\n".join(lines)
