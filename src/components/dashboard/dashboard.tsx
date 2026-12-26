"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { parseAsInteger, parseAsString, useQueryState } from "nuqs";
import { AnimatePresence } from "motion/react";
import type { MapRef } from "react-map-gl/maplibre";
import { asset } from "@/lib/asset";
import { decryptDataset, forgetPassword, storedPassword, storePassword, WrongPasswordError } from "@/lib/crypto";
import type { BBox, DatasetMeta, RouteCollection, RouteFeature } from "@/lib/types";
import { RoutePanel } from "./route-panel";
import { MapControls } from "./map-controls";
import { RouteCard } from "./route-card";
import { HoverTip } from "./hover-tip";
import { LoadingScreen } from "./loading-screen";
import { PasswordScreen } from "./password-screen";
import { productCode } from "@/components/product-icon";
import type { HoverInfo } from "./map-view";

const MapView = dynamic(() => import("./map-view"), { ssr: false });

const PANEL_W = 360;

const MOBILE_Q = "(max-width: 767px)";
const subscribeMobile = (cb: () => void) => {
  const q = window.matchMedia(MOBILE_Q);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};
function useIsMobile() {
  return useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_Q).matches, () => false);
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Dashboard({ meta }: { meta: DatasetMeta }) {
  const mapRef = useRef<MapRef | null>(null);
  const [data, setData] = useState<RouteCollection | null>(null);
  const [error, setError] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const isMobile = useIsMobile();

  const [routeCode, setRouteCode] = useQueryState("route", parseAsString.withOptions({ history: "replace" }));
  // Polygon transparency in %, shareable in the link as ?t=70.
  const [transparency, setTransparency] = useQueryState(
    "t",
    parseAsInteger.withDefault(70).withOptions({ history: "replace", throttleMs: 200 }),
  );
  const tClamped = Math.min(100, Math.max(0, transparency));
  // Branch filter for multi-branch maps, shareable as ?office=1110.
  const [officeParam, setOfficeParam] = useQueryState("office", parseAsString.withOptions({ history: "replace" }));
  const { resolvedTheme, setTheme } = useTheme();


  // The map file is encrypted (scripts/encrypt_data.py): fetch it once, then open it
  // with the saved password, or ask for one.
  const [locked, setLocked] = useState(false);
  const fileRef = useRef<Promise<ArrayBuffer> | null>(null);
  const loadFile = useCallback(() => {
    fileRef.current ??= fetch(asset(`/data/${meta.slug}.dat`)).then((r) =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)),
    );
    return fileRef.current;
  }, [meta.slug]);

  const unlock = useCallback(
    async (password: string) => {
      const buf = await loadFile();
      const j = await decryptDataset<RouteCollection>(buf, password);
      setData(j);
      setLocked(false);
    },
    [loadFile],
  );

  useEffect(() => {
    const saved = storedPassword();
    if (!saved) {
      loadFile().catch(() => setError(true)); // start downloading while they type
      queueMicrotask(() => setLocked(true));
      return;
    }
    unlock(saved).catch((e) => {
      if (e instanceof WrongPasswordError) {
        forgetPassword(); // password was changed since last visit
        setLocked(true);
      } else setError(true);
    });
  }, [unlock, loadFile]);

  const submitPassword = useCallback(
    async (password: string, remember: boolean) => {
      try {
        await unlock(password);
        storePassword(password, remember);
        return true;
      } catch (e) {
        if (!(e instanceof WrongPasswordError)) setError(true);
        return false;
      }
    },
    [unlock],
  );

  const features = useMemo(() => data?.features ?? [], [data]);
  const byCode = useMemo(() => new Map(features.map((f) => [f.properties.Route_Code, f])), [features]);
  const selected: RouteFeature | null = (routeCode && byCode.get(routeCode)) || null;
  const selectedId = selected ? selected.properties.id : null;

  const offices = useMemo(() => data?.metadata.offices ?? [], [data]);
  // A linked route from another branch wins over the branch filter.
  const office =
    offices.length > 1 &&
    officeParam &&
    offices.some((o) => o.code === officeParam) &&
    (!selected || selected.properties.office_code === officeParam)
      ? officeParam
      : null;
  const officeBbox = offices.find((o) => o.code === office)?.bbox;
  const visible = useMemo(
    () => (office ? features.filter((f) => f.properties.office_code === office) : features),
    [features, office],
  );
  const mapData = useMemo(
    () => (data && office ? { ...data, features: visible } : data),
    [data, office, visible],
  );

  const padding = useCallback(
    (forRoute: boolean) => {
      // Mobile: route card on top, control panel at the bottom.
      // (the panel grows by the branch row on multi-branch maps)
      if (isMobile) return { top: forRoute ? 230 : 72, bottom: offices.length > 1 ? 370 : 300, left: 28, right: 28 };
      // Desktop RTL: panel top-right; route card bottom-left.
      return { top: 56, bottom: forRoute ? 260 : 56, left: 84, right: PANEL_W + 64 };
    },
    [isMobile, offices.length],
  );

  const fit = useCallback(
    (bbox: BBox, opts: { duration?: number; maxZoom?: number; forRoute?: boolean } = {}) => {
      const map = mapRef.current;
      if (!map) return;
      map.fitBounds(
        [[bbox[0], bbox[1]], [bbox[2], bbox[3]]],
        {
          padding: padding(opts.forRoute ?? true),
          duration: reducedMotion() ? 0 : opts.duration ?? 1400,
          maxZoom: opts.maxZoom ?? 15,
          essential: true,
          curve: 1.5,
        } as never,
      );
    },
    [padding],
  );

  // The dataset extent lives inside the encrypted file.
  const bbox = officeBbox ?? data?.metadata.bbox;
  const fitAll = useCallback(() => bbox && fit(bbox, { duration: 1600, maxZoom: 13, forRoute: false }), [fit, bbox]);

  // Opening animation: Egypt overview → fly into the dataset (or the linked route).
  const introDone = useRef(false);
  useEffect(() => {
    if (!mapReady || !data || !bbox || introDone.current) return;
    introDone.current = true;
    const t = setTimeout(() => {
      if (selected) fit(selected.properties.bbox, { duration: 2600 });
      else fit(bbox, { duration: 2600, maxZoom: 13, forRoute: false });
    }, 350);
    return () => clearTimeout(t);
  }, [mapReady, data, selected, fit, bbox]);

  const select = useCallback(
    (id: number | null, opts: { fly?: boolean } = {}) => {
      const f = id === null ? null : features.find((x) => x.properties.id === id);
      setRouteCode(f ? f.properties.Route_Code : null);
      if (f && opts.fly !== false) fit(f.properties.bbox);
    },
    [features, setRouteCode, fit],
  );

  const sorted = useMemo(() => [...visible].sort((a, b) => a.properties.label.localeCompare(b.properties.label, "ar")), [visible]);

  const selectOffice = useCallback(
    (code: string | null) => {
      setOfficeParam(code);
      if (code && selected && selected.properties.office_code !== code) setRouteCode(null);
      const target = code ? offices.find((o) => o.code === code)?.bbox : data?.metadata.bbox;
      if (target) fit(target, { duration: 1400, maxZoom: 13, forRoute: false });
    },
    [setOfficeParam, selected, setRouteCode, offices, data, fit],
  );
  const step = useCallback(
    (dir: 1 | -1) => {
      if (!sorted.length) return;
      const i = selected ? sorted.findIndex((f) => f.properties.id === selected.properties.id) : -1;
      const next = sorted[(i + dir + sorted.length) % sorted.length];
      select(next.properties.id);
    },
    [sorted, selected, select],
  );

  // Keyboard: Ctrl/⌘+K or "/" opens search, Esc clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, [contenteditable]");
      if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setPickerOpen((o) => !o);
      } else if (e.key === "Escape" && !typing && !pickerOpen) {
        setRouteCode(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen, setRouteCode]);

  const onThemeToggle = () => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  const hovered = hover ? features.find((f) => f.properties.id === hover.id) ?? null : null;
  const highlightId = hover?.id ?? null;
  const ready = mapReady && !!data;
  // Satellite imagery is dark, so route colours always use the dark-map palette.
  const mode = "dark" as const;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background">
      {mapData && (
        <MapView
          data={mapData}
          selectedId={selectedId}
          hoveredId={highlightId}
          fillOpacity={(100 - tClamped) / 100}
          mapRef={mapRef}
          onHover={setHover}
          onSelect={(id) => select(id)}
          onReady={() => setMapReady(true)}
        />
      )}

      <AnimatePresence>
        {locked && !error ? (
          <PasswordScreen key="lock" title={meta.title} code={productCode(meta.layer, meta.product_code)} onSubmit={submitPassword} />
        ) : (
          !ready && <LoadingScreen key="loading" title={meta.title} error={error} code={productCode(meta.layer, meta.product_code)} />
        )}
      </AnimatePresence>

      {ready && (
        <>
          <RoutePanel
            meta={meta}
            features={sorted}
            total={features.length}
            offices={offices}
            office={office}
            onOffice={selectOffice}
            selected={selected}
            mode={mode}
            isMobile={isMobile}
            pickerOpen={pickerOpen}
            onPickerOpenChange={setPickerOpen}
            onSelect={(id) => (id === null ? setRouteCode(null) : select(id))}
            transparency={tClamped}
            onTransparency={(v) => setTransparency(v)}
          />
          <MapControls
            mapRef={mapRef}
            onThemeToggle={onThemeToggle}
            onReset={() => {
              setRouteCode(null);
              fitAll();
            }}
            onSearch={() => setPickerOpen(true)}
            lowered={isMobile && !!selected}
            compact={isMobile}
          />
          <AnimatePresence>
            {selected && (
              <RouteCard
                key="card"
                route={selected}
                index={sorted.findIndex((f) => f.properties.id === selected.properties.id)}
                total={sorted.length}
                isMobile={isMobile}
                product={meta.product}
                mode={mode}
                onClose={() => setRouteCode(null)}
                onZoom={() => fit(selected.properties.bbox)}
                onStep={step}
              />
            )}
          </AnimatePresence>
          {!isMobile && hover && hovered && hover.id !== selectedId && (
            <HoverTip x={hover.x} y={hover.y} route={hovered} mode={mode} showOffice={offices.length > 1 && !office} />
          )}
        </>
      )}
      <div className="sr-only" aria-live="polite">
        {selected ? `تم اختيار خط ${selected.properties.label}` : ""}
      </div>
    </div>
  );
}
