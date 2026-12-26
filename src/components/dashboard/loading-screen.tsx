"use client";

import { motion } from "motion/react";
import { ProductIcon } from "@/components/product-icon";
import { DomtyLogo } from "@/components/domty-logo";

/** Full-screen Domty-blue splash while the map and data load. */
export function LoadingScreen({ title, error, code }: { title: string; error: boolean; code: string }) {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.6, ease: "easeOut" } }}
      className="absolute inset-0 z-50 grid place-items-center bg-(--domty) text-white"
      role="status"
    >
      <div className="flex flex-col items-center gap-6 text-center">
        <DomtyLogo priority className={error ? "h-12" : "h-12 animate-pulse [animation-duration:1.6s]"} />
        <div className="flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 ring-1 ring-white/20">
          <ProductIcon code={code} className="size-4" />
          <p className="text-sm font-semibold">{title}</p>
        </div>
        <p className="text-sm text-white/75">
          {error ? "حصلت مشكلة في تحميل البيانات. حدّث الصفحة وجرّب تاني." : "جاري تجهيز الخريطة…"}
        </p>
      </div>
    </motion.div>
  );
}
