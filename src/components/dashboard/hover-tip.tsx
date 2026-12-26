"use client";

import { ROUTE_PALETTE, type PaletteMode } from "@/lib/palette";
import type { RouteFeature } from "@/lib/types";

export function HoverTip({
  x,
  y,
  route,
  mode,
  showOffice,
}: {
  x: number;
  y: number;
  route: RouteFeature;
  mode: PaletteMode;
  showOffice?: boolean;
}) {
  const p = route.properties;
  return (
    <div
      className="glass pointer-events-none absolute z-40 flex items-center gap-2 rounded-xl px-3 py-2 text-sm whitespace-nowrap"
      style={{ left: x, top: y, transform: "translate(-50%, calc(-100% - 14px))" }}
      role="tooltip"
    >
      <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: ROUTE_PALETTE[mode][p.color] }} aria-hidden />
      <span className="font-semibold">{p.label}</span>
      {showOffice && p.office_ar && <span className="text-xs text-muted-foreground">· {p.office_ar}</span>}
      <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">{p.Route_Code}</span>
    </div>
  );
}
