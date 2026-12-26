"use client";

import { motion } from "motion/react";
import { ChevronLeft, ChevronRight, Link2, Maximize2, X } from "lucide-react";
import { toast } from "sonner";
import { fmtNum, officeAr, regionAr } from "@/lib/labels";
import { ROUTE_PALETTE, type PaletteMode } from "@/lib/palette";
import type { RouteFeature } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  route: RouteFeature;
  index: number;
  total: number;
  isMobile: boolean;
  product: string;
  mode: PaletteMode;
  onClose: () => void;
  onZoom: () => void;
  onStep: (dir: 1 | -1) => void;
}

export function RouteCard({ route, index, total, isMobile, product, mode, onClose, onZoom, onStep }: Props) {
  const p = route.properties;
  const color = ROUTE_PALETTE[mode][p.color];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("تم نسخ رابط الخط", { description: "اللي هيفتح الرابط هيروح على الخط ده علطول." });
    } catch {
      toast.error("مقدرناش ننسخ الرابط");
    }
  };

  return (
    <motion.section
      aria-label={`تفاصيل خط ${p.label}`}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={cn(
        "glass absolute z-30 overflow-hidden rounded-2xl",
        isMobile ? "inset-x-2 top-2" : "bottom-6 left-20 w-[340px]",
      )}
    >
      <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${color}, ${color}99)` }} />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <span
            className="mt-1.5 size-3.5 shrink-0 rounded-[5px]"
            style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}33` }}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <motion.h2
              key={p.id}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              className="truncate text-lg leading-tight font-bold"
            >
              {p.label}
            </motion.h2>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              خط {product} · <span dir="ltr" className="font-mono">{p.Route_Code}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-m-1 grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="إغلاق"
          >
            <X className="size-4" />
          </button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Field label="الكود" value={<span dir="ltr" className="font-mono">{p.Route_Code}</span>} />
          <Field label="مكتب المبيعات" value={p.office_ar ?? officeAr(p.Sales_Office_Name)} />
          <Field label="القطاع" value={p.region_ar ?? regionAr(p.Region_Name)} />
          {p.status === "DRAFT" && (
            <Field
              label="الحالة"
              value={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-current" />
                  مسودة
                </span>
              }
            />
          )}
        </dl>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onZoom}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Maximize2 className="size-4" />
            تكبير على الخط
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="grid size-9 place-items-center rounded-xl border border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="نسخ رابط الخط"
            title="نسخ رابط الخط"
          >
            <Link2 className="size-4" />
          </button>
          <div className="flex items-center rounded-xl border border-input">
            {/* RTL: "next" points left */}
            <button
              type="button"
              onClick={() => onStep(-1)}
              className="grid size-9 place-items-center rounded-s-xl text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="الخط السابق"
            >
              <ChevronRight className="size-4" />
            </button>
            <span className="tabular min-w-12 text-center text-[11px] text-muted-foreground">
              {fmtNum(index + 1)}/{fmtNum(total)}
            </span>
            <button
              type="button"
              onClick={() => onStep(1)}
              className="grid size-9 place-items-center rounded-e-xl text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="الخط التالي"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}
