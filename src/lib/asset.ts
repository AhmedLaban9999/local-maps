/** Prefix a public-folder path with the deployment basePath (GitHub Pages sub-path). */
export function asset(path: string, absolute = false): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const rel = `${base}${path}`;
  if (absolute && typeof window !== "undefined") return new URL(rel, window.location.origin).href;
  return rel;
}
