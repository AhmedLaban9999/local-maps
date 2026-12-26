"use client";

import { useSyncExternalStore, type ReactElement } from "react";

const subscribeFullscreen = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};
const noopSubscribe = () => () => {};
import { motion } from "motion/react";
import { Expand, House, Minus, Moon, Plus, Search, Shrink, Sun } from "lucide-react";
import type { MapRef } from "react-map-gl/maplibre";
import { useTheme } from "next-themes";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  mapRef: React.RefObject<MapRef | null>;
  onThemeToggle: () => void;
  onReset: () => void;
  onSearch: () => void;
  /** push the stack below the route card (mobile) */
  lowered?: boolean;
  /** mobile: pinch zooms and search lives in the panel, so keep only the essentials */
  compact?: boolean;
}

const btn =
  "grid size-10 place-items-center text-foreground/80 transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:scale-95";

function Tip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export function MapControls({ mapRef, onThemeToggle, onReset, onSearch, lowered, compact }: Props) {
  const { resolvedTheme } = useTheme();
  const full = useSyncExternalStore(
    subscribeFullscreen,
    () => !!document.fullscreenElement,
    () => false,
  );
  const canFull = useSyncExternalStore(
    noopSubscribe,
    () => !!document.documentElement.requestFullscreen,
    () => false,
  );

  const zoom = (d: number) => {
    const m = mapRef.current;
    if (!m) return;
    if (d > 0) m.zoomIn({ duration: 300 });
    else m.zoomOut({ duration: 300 });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: lowered ? 236 : 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 32 }}
      className="absolute top-4 left-4 z-20 flex flex-col gap-2"
    >
      {!compact && (
        <div className="glass flex flex-col overflow-hidden rounded-2xl">
          <Tip label="اختيار خط (Ctrl K)">
            <button type="button" className={btn} onClick={onSearch} aria-label="اختيار خط">
              <Search className="size-[18px]" />
            </button>
          </Tip>
        </div>
      )}

      <div className="glass flex flex-col divide-y divide-hairline overflow-hidden rounded-2xl">
        {!compact && (
          <Tip label="تكبير">
            <button type="button" className={btn} onClick={() => zoom(1)} aria-label="تكبير">
              <Plus className="size-[18px]" />
            </button>
          </Tip>
        )}
        {!compact && (
          <Tip label="تصغير">
            <button type="button" className={btn} onClick={() => zoom(-1)} aria-label="تصغير">
              <Minus className="size-[18px]" />
            </button>
          </Tip>
        )}
        <Tip label="عرض كل الخطوط">
          <button type="button" className={btn} onClick={onReset} aria-label="عرض كل الخطوط">
            <House className="size-[18px]" />
          </button>
        </Tip>
      </div>

      <div className="glass flex flex-col divide-y divide-hairline overflow-hidden rounded-2xl">
        <Tip label={resolvedTheme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}>
          <button type="button" className={btn} onClick={onThemeToggle} aria-label="تبديل الوضع الفاتح والداكن">
            <Sun className="size-[18px] scale-100 rotate-0 transition-transform duration-300 dark:scale-0 dark:-rotate-90" />
            <Moon className="absolute size-[18px] scale-0 rotate-90 transition-transform duration-300 dark:scale-100 dark:rotate-0" />
          </button>
        </Tip>
        {canFull && !compact && (
          <Tip label={full ? "الخروج من ملء الشاشة" : "ملء الشاشة"}>
            <button
              type="button"
              className={btn}
              onClick={() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
              aria-label="ملء الشاشة"
            >
              {full ? <Shrink className="size-[18px]" /> : <Expand className="size-[18px]" />}
            </button>
          </Tip>
        )}
      </div>
    </motion.div>
  );
}
