import Image from "next/image";
import { cn } from "@/lib/utils";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** Official Domty wordmark (white, from domty.org). Place it on Domty blue. */
export function DomtyLogo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src={`${BASE}/brand/domty-white.png`}
      alt="Domty"
      width={500}
      height={154}
      priority={priority}
      className={cn("h-6 w-auto select-none", className)}
      draggable={false}
    />
  );
}

/** Blue brand bar, echoing the domty.org navigation pill. */
export function DomtyBar({ caption, className }: { caption?: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl bg-(--domty) px-3.5 py-2.5 text-white shadow-[0_8px_24px_-12px] shadow-(color:--domty)",
        className,
      )}
    >
      <DomtyLogo priority />
      {caption && <span className="truncate text-[11px] font-medium text-white/80">{caption}</span>}
    </div>
  );
}
