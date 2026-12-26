"use client";

import { useState } from "react";
import { motion, useAnimationControls } from "motion/react";
import { ArrowLeft, Eye, EyeOff, LoaderCircle, Lock } from "lucide-react";
import { ProductIcon } from "@/components/product-icon";
import { DomtyLogo } from "@/components/domty-logo";

interface Props {
  title: string;
  code: string;
  /** Resolves true when the password opened the map. */
  onSubmit: (password: string, remember: boolean) => Promise<boolean>;
}

/** Domty-blue lock screen shown until the map's data is decrypted. */
export function PasswordScreen({ title, code, onSubmit }: Props) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const shake = useAnimationControls();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw || busy) return;
    setBusy(true);
    setWrong(false);
    const ok = await onSubmit(pw, remember);
    if (!ok) {
      setBusy(false);
      setWrong(true);
      shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5 } }}
      className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-(--domty) px-5 py-10 text-white"
    >
      {/* soft brand glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgb(0_174_239/0.28),transparent_70%),radial-gradient(50%_40%_at_50%_100%,rgb(6_49_132/0.9),transparent_70%)]"
      />
      <motion.form
        onSubmit={submit}
        animate={shake}
        className="relative flex w-full max-w-sm flex-col items-center gap-6 text-center"
      >
        <DomtyLogo priority className="h-12" />

        <div className="flex items-center gap-2 rounded-full bg-white/12 px-4 py-2 ring-1 ring-white/20">
          <ProductIcon code={code} className="size-4" />
          <span className="text-sm font-semibold">{title}</span>
        </div>

        <div className="w-full space-y-3 rounded-3xl bg-white/10 p-5 text-start ring-1 ring-white/15 backdrop-blur">
          <label htmlFor="pw" className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="size-4" /> الخريطة دي محمية بكلمة سر
          </label>
          <div className="relative">
            <input
              id="pw"
              type={show ? "text" : "password"}
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
                setWrong(false);
              }}
              autoFocus
              autoComplete="current-password"
              dir="auto"
              placeholder="اكتب كلمة السر"
              aria-invalid={wrong}
              aria-describedby={wrong ? "pw-error" : undefined}
              className="h-12 w-full rounded-xl border border-white/20 bg-white pr-4 pl-12 text-base text-(--domty-navy) outline-none placeholder:text-slate-400 focus-visible:ring-4 focus-visible:ring-(--domty-sky)/50 aria-invalid:border-red-400 aria-invalid:ring-4 aria-invalid:ring-red-400/30"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              // physical left: stays put whether the typed password runs RTL or LTR
              className="absolute inset-y-0 left-1.5 my-auto grid size-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-(--domty)"
              aria-label={show ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {wrong && (
            <p id="pw-error" role="alert" className="text-sm font-medium text-red-200">
              كلمة السر غلط. جرّب تاني.
            </p>
          )}
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white/85 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4 accent-(--domty-sky)"
            />
            افتكرني على الجهاز ده
          </label>
          <button
            type="submit"
            disabled={!pw || busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-base font-bold text-(--domty) shadow-[0_10px_30px_-12px_rgb(0_0_0/0.5)] transition hover:bg-white/90 focus-visible:ring-4 focus-visible:ring-(--domty-sky)/50 focus-visible:outline-none disabled:opacity-60"
          >
            {busy ? (
              <>
                <LoaderCircle className="size-5 animate-spin" /> بيفتح الخريطة…
              </>
            ) : (
              <>
                دخول <ArrowLeft className="size-5" />
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-white/60">لو مش معاك كلمة السر، اطلبها من مسؤول الخرائط.</p>
      </motion.form>
    </motion.div>
  );
}
