"use client";

import { Fragment } from "react";
import { motion } from "motion/react";
import { Building2, ChevronsUpDown, Droplet, Route, X } from "lucide-react";
import { ProductIcon, productCode } from "@/components/product-icon";
import { DomtyBar } from "@/components/domty-logo";
import { cn } from "@/lib/utils";
import { fmtNum, metaSubtitle } from "@/lib/labels";
import { ROUTE_PALETTE, type PaletteMode } from "@/lib/palette";
import { normalizeAr } from "@/lib/search";
import type { DatasetMeta, OfficeInfo, RouteFeature } from "@/lib/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";

interface Props {
  meta: DatasetMeta;
  features: RouteFeature[]; // the routes on screen (after the branch filter), sorted by name
  total: number; // all routes of the map
  offices: OfficeInfo[]; // empty or one entry: no branch filter
  office: string | null; // selected branch code
  onOffice: (code: string | null) => void;
  selected: RouteFeature | null;
  mode: PaletteMode;
  isMobile: boolean;
  pickerOpen: boolean;
  onPickerOpenChange: (o: boolean) => void;
  onSelect: (id: number | null) => void;
  transparency: number; // 0 (opaque) – 100 (fully transparent)
  onTransparency: (v: number) => void;
}

// cmdk's default scorer is fuzzy on raw text; fold Arabic spelling variants first.
const filter = (value: string, search: string) => {
  const v = normalizeAr(value);
  const terms = normalizeAr(search).split(" ").filter(Boolean);
  return terms.every((t) => v.includes(t)) ? 1 : 0;
};

export function RoutePanel(p: Props) {
  const { meta, features, selected, mode, isMobile, offices, office } = p;
  const swatch = (i: number) => ROUTE_PALETTE[mode][i];
  const multi = offices.length > 1;
  const officeName = offices.find((o) => o.code === office)?.ar;

  // Picker sections: one per branch when the whole map is shown, else a single flat list.
  const groups: { key: string; heading?: string; items: RouteFeature[] }[] =
    multi && !office
      ? offices.map((o) => ({
          key: o.code,
          heading: `${o.ar} · ${fmtNum(o.count)}`,
          items: features.filter((f) => f.properties.office_code === o.code),
        }))
      : [{ key: "all", items: features }];

  return (
    <motion.section
      aria-label="التحكم في الخريطة"
      initial={isMobile ? { y: 40, opacity: 0 } : { x: 24, opacity: 0 }}
      animate={{ x: 0, y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 30, delay: 0.15 }}
      className={cn(
        "glass absolute z-20 flex flex-col gap-4 p-5",
        isMobile
          ? "inset-x-2 bottom-2 rounded-3xl pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
          : "top-4 right-4 w-[360px] rounded-2xl",
      )}
    >
      {!isMobile && <DomtyBar caption="خرائط خطوط التوزيع" className="-mx-1 -mt-1" />}

      {/* header */}
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground shadow-[0_4px_14px_-4px] shadow-brand/60">
          <ProductIcon code={productCode(meta.layer, meta.product_code)} className="size-5" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[11px] leading-snug font-medium text-muted-foreground">{metaSubtitle(meta)}</p>
          <h1 className="mt-1 line-clamp-2 text-lg leading-snug font-bold text-balance">{meta.title}</h1>
        </div>
        <div
          className="flex shrink-0 flex-col items-center rounded-xl border border-hairline bg-background/50 px-3 py-1.5"
          title={office ? `عدد خطوط ${officeName} من إجمالي ${p.total}` : "عدد الخطوط"}
        >
          <span className="tabular text-xl leading-none font-bold">{fmtNum(features.length)}</span>
          <span className="mt-1 text-[10.5px] whitespace-nowrap text-muted-foreground">
            {office ? `من ${fmtNum(p.total)}` : "خط"}
          </span>
        </div>
      </div>

      {/* branch filter (maps with several branches) */}
      {multi && (
        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Building2 className="size-3.5" /> الفرع
          </span>
          <div
            role="radiogroup"
            aria-label="فلترة بالفرع"
            className="thin-scroll -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible"
          >
            <Chip active={!office} onClick={() => p.onOffice(null)} label="الكل" count={p.total} />
            {offices.map((o) => (
              <Chip key={o.code} active={office === o.code} onClick={() => p.onOffice(o.code)} label={o.ar} count={o.count} />
            ))}
          </div>
        </div>
      )}

      {/* route picker */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span id="route-picker-label" className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Route className="size-3.5" /> اختر الخط
          </span>
          {!isMobile && <Kbd dir="ltr">Ctrl K</Kbd>}
        </div>
        <div className="relative">
          <Popover open={p.pickerOpen} onOpenChange={p.onPickerOpenChange}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-labelledby="route-picker-label"
                  className={cn(
                    "flex h-11 w-full items-center gap-2.5 rounded-xl border bg-background/70 ps-3 pe-10 text-start text-sm transition outline-none hover:border-ring/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
                    selected ? "border-brand/50" : "border-input",
                  )}
                >
                  {selected ? (
                    <>
                      <span className="size-3 shrink-0 rounded-[4px]" style={{ backgroundColor: swatch(selected.properties.color) }} />
                      <span className="flex-1 truncate font-semibold">{selected.properties.label}</span>
                      <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">{selected.properties.Route_Code}</span>
                    </>
                  ) : (
                    <span className="flex-1 truncate text-muted-foreground">
                      {office ? `خطوط ${officeName}` : "كل الخطوط"} ({fmtNum(features.length)})، اختر خط…
                    </span>
                  )}
                  {!selected && <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />}
                </button>
              }
            />
            <PopoverContent
              side={isMobile ? "top" : "bottom"}
              align="start"
              sideOffset={6}
              className="w-(--anchor-width) gap-0 overflow-hidden rounded-xl p-0"
            >
              <Command filter={filter} dir="rtl" className="rounded-none!">
                <CommandInput placeholder={multi && !office ? "اسم الخط أو الكود أو الفرع…" : "اكتب اسم الخط أو الكود…"} autoFocus />
                <CommandList className="thin-scroll max-h-[min(50vh,340px)] p-1">
                  <CommandEmpty>مفيش خط بالاسم ده.</CommandEmpty>
                  {groups.map((g) => {
                    const items = g.items.map((f) => {
                      const r = f.properties;
                      const active = selected?.properties.id === r.id;
                      return (
                        <CommandItem
                          key={r.id}
                          value={`${r.name} ${r.Route_Code} ${r.office_ar ?? ""} #${r.id}`}
                          data-checked={active}
                          onSelect={() => {
                            p.onPickerOpenChange(false);
                            p.onSelect(r.id);
                          }}
                          className="gap-2.5 py-2"
                        >
                          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: swatch(r.color) }} />
                          <span className={cn("flex-1 truncate", active && "font-bold")}>{r.label}</span>
                          <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">{r.Route_Code}</span>
                        </CommandItem>
                      );
                    });
                    return g.heading ? (
                      <CommandGroup key={g.key} heading={g.heading}>
                        {items}
                      </CommandGroup>
                    ) : (
                      <Fragment key={g.key}>{items}</Fragment>
                    );
                  })}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {selected && (
            <button
              type="button"
              onClick={() => p.onSelect(null)}
              className="absolute inset-y-0 end-2 my-auto grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="إلغاء اختيار الخط"
              title="عرض كل الخطوط"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* polygon opacity */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="fill-opacity" className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Droplet className="size-3.5" /> شفافية البوليجونات
          </label>
          <span className="tabular rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{fmtNum(p.transparency)}%</span>
        </div>
        <input
          id="fill-opacity"
          type="range"
          min={0}
          max={100}
          step={5}
          value={p.transparency}
          onChange={(e) => p.onTransparency(Number(e.target.value))}
          className="fx-range w-full"
          style={{ "--val": `${p.transparency}%` } as React.CSSProperties}
          aria-valuetext={`شفافية ${p.transparency}%`}
        />
        <div className="flex justify-between text-[10.5px] text-muted-foreground">
          <span>مُعتم</span>
          <span>شفاف تمامًا</span>
        </div>
      </div>

      {!isMobile && (
        <p className="-mb-1 border-t border-hairline pt-3 text-[11px] text-muted-foreground">
          المصدر: قاعدة البيانات الجغرافية · طبقة <span dir="ltr" className="font-mono">{meta.layer}</span>
        </p>
      )}
    </motion.section>
  );
}

function Chip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        active
          ? "border-transparent bg-brand text-brand-foreground shadow-[0_4px_12px_-4px] shadow-brand/60"
          : "border-input bg-background/60 text-foreground hover:border-brand/50 hover:bg-accent",
      )}
    >
      {label}
      <span className={cn("tabular text-[11px]", active ? "text-brand-foreground/80" : "text-muted-foreground")}>{fmtNum(count)}</span>
    </button>
  );
}
