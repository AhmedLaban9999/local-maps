// Eight categorical hues for route polygons. The export script graph-colours the
// routes so two neighbours never share an index. Each hue has a light-map and a
// dark-map variant tuned to sit on Positron / Dark Matter without vibrating.
export const ROUTE_PALETTE = {
  light: ["#2563eb", "#e0582c", "#0f9d74", "#c2357a", "#7c4ddb", "#0e8fa8", "#c58a0c", "#4f6b85"],
  dark: ["#6ea0ff", "#ff8a5c", "#3fd3a2", "#ff6fae", "#a98bff", "#4cc9e4", "#f5c04a", "#9fb4c8"],
} as const;

export type PaletteMode = keyof typeof ROUTE_PALETTE;

/** MapLibre `match` expression picking a hue from the feature's `color` index. */
export function colorExpression(mode: PaletteMode) {
  const p = ROUTE_PALETTE[mode];
  const expr: unknown[] = ["match", ["get", "color"]];
  p.forEach((c, i) => expr.push(i, c));
  expr.push(p[0]);
  return expr as never;
}
