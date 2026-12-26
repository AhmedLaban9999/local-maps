// Arabic display names for the English codes stored in the geodatabase.

const REGIONS: Record<string, string> = {
  GREATER_CAIRO: "القاهرة الكبرى",
  DELTA: "الدلتا",
  UPPER_EGYPT: "الصعيد",
  ALEX: "الإسكندرية",
};

const OFFICES: Record<string, string> = {
  Khosos: "الخصوص",
  Shabrmant: "شبرامنت",
  Shbramant: "شبرامنت",
  Katameya: "القطامية",
  Alex: "الإسكندرية",
  Mansoura: "المنصورة",
  Tanata: "طنطا",
  Behera: "البحيرة",
  Sharkia: "الشرقية",
  Menoufia: "المنوفية",
  Benha: "بنها",
  Luxor: "الأقصر",
  "Kafr elshiekh": "كفر الشيخ",
  Qena: "قنا",
  Aswan: "أسوان",
  Sohag: "سوهاج",
  Assiut: "أسيوط",
  Minya: "المنيا",
  Menia: "المنيا",
  Beni_Suif: "بني سويف",
  "Beni-suef": "بني سويف",
};

export const regionAr = (v?: string | null) => (v ? REGIONS[v.toUpperCase()] ?? v : "—");
export const officeAr = (v?: string | null) => (v ? OFFICES[v] ?? v : "—");

/** "مكتب مبيعات الخصوص · القاهرة الكبرى", or "كل مكاتب المبيعات (17)" for company-wide layers. */
export function officeLine(office?: string | null, region?: string | null, officeCount?: number) {
  if (!office) return `كل مكاتب المبيعات${officeCount ? ` (${officeCount})` : ""}${region ? ` · ${regionAr(region)}` : ""}`;
  return `مكتب مبيعات ${officeAr(office)}${region ? ` · ${regionAr(region)}` : ""}`;
}

/** Line under a map's title: the exporter's subtitle, or one built from older registry fields. */
export function metaSubtitle(m: { subtitle?: string; office: string | null; region: string | null; office_count?: number }) {
  return m.subtitle ?? officeLine(m.office, m.region, m.office_count);
}

const nf = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 2 });
export const fmtNum = (n: number) => nf.format(n);
export const fmtArea = (km2: number) => (km2 < 1 ? `${nf2.format(km2 * 100)} هكتار` : `${nf.format(km2)} كم²`);
