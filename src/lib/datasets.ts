import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { DatasetMeta } from "./types";

/** Build-time registry written by scripts/export_layer.py. */
export function getDatasets(): DatasetMeta[] {
  const file = path.join(process.cwd(), "public", "data", "datasets.json");
  return JSON.parse(readFileSync(file, "utf-8")) as DatasetMeta[];
}

export function getDataset(slug: string): DatasetMeta | undefined {
  return getDatasets().find((d) => d.slug === slug);
}
