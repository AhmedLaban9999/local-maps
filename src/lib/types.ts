import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type BBox = [number, number, number, number];

export interface RouteProps {
  id: number;
  name: string;
  label: string;
  Route_Name: string | null;
  Route_Code: string | null;
  Sales_Office_Name: string | null;
  Sales_Office_Code: string | null;
  Region_Name: string | null;
  Region_Code: string | null;
  status: string | null;
  area_km2: number;
  color: number;
  label_lng: number;
  label_lat: number;
  bbox: BBox;
  /** Branch code / Arabic names, added by the exporter (multi-branch maps). */
  office_code?: string;
  office_ar?: string;
  region_ar?: string;
}

export interface OfficeInfo {
  code: string;
  ar: string;
  region_ar: string;
  count: number;
  bbox: BBox;
}

export type RouteFeature = Feature<Polygon | MultiPolygon, RouteProps>;

export interface DatasetMeta {
  slug: string;
  title: string;
  layer: string;
  product: string;
  product_code?: string;
  office: string | null;
  office_code?: string | null;
  office_count?: number;
  /** "مكتب مبيعات الخصوص · القاهرة الكبرى" or "7 فروع · الصعيد". */
  subtitle?: string;
  /** Only inside the encrypted map file: one entry per branch, for the branch filter. */
  offices?: OfficeInfo[];
  region: string | null;
  count: number;
  total_area_km2?: number;
  /** Only inside the encrypted map file; not in the public registry. */
  bbox?: BBox;
}

export type RouteCollection = FeatureCollection<Polygon | MultiPolygon, RouteProps> & {
  metadata: DatasetMeta;
};
