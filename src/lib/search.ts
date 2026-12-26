/** Fold Arabic spelling variants so "الحلمية" matches "الحلميه", "احمد" matches "أحمد", etc. */
export function normalizeAr(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // harakat + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function matches(haystack: string, query: string): boolean {
  const q = normalizeAr(query);
  if (!q) return true;
  const h = normalizeAr(haystack);
  return q.split(" ").every((t) => h.includes(t));
}
