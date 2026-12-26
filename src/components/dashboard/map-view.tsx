"use client";

import { useMemo } from "react";
import Map, { Layer, Source, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";

// MapLibre v6 inside a bundler must be told where its worker lives (see maplibre-v6-migration).
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
import { LABEL_FONT, hybridStyle } from "@/lib/basemaps";
import { colorExpression } from "@/lib/palette";
import type { RouteCollection } from "@/lib/types";

export interface HoverInfo {
  id: number;
  x: number;
  y: number;
}

interface Props {
  data: RouteCollection;
  selectedId: number | null;
  hoveredId: number | null;
  mapRef: React.RefObject<MapRef | null>;
  onHover: (h: HoverInfo | null) => void;
  onSelect: (id: number | null) => void;
  onReady: () => void;
  fillOpacity: number;
}

const EGYPT_VIEW = { longitude: 30.9, latitude: 27.2, zoom: 4.6 };

export default function MapView({ data, selectedId, hoveredId, mapRef, onHover, onSelect, onReady, fillOpacity }: Props) {
  // Satellite hybrid only: imagery + free OSM road lines and Arabic names.
  const style = hybridStyle();
  // Route fills/lines go above the road lines but under road names, so streets stay readable.
  const beforeId = useMemo(() => style.layers.find((l) => l.type === "symbol")?.id, [style]);

  const labelPoints = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: data.features.map((f) => ({
        type: "Feature" as const,
        id: f.id,
        properties: { label: f.properties.label, area: f.properties.area_km2, color: f.properties.color },
        geometry: { type: "Point" as const, coordinates: [f.properties.label_lng, f.properties.label_lat] },
      })),
    }),
    [data],
  );

  const sel = selectedId ?? -1;
  const hov = hoveredId ?? -1;
  const hasSel = selectedId !== null;
  const color = colorExpression("dark");
  const isSel: ExpressionSpecification = ["==", ["id"], sel];
  const isHov: ExpressionSpecification = ["==", ["id"], hov];

  // `fillOpacity` comes from the transparency slider (0 = see-through, 1 = solid).
  const base = Math.min(1, Math.max(0, fillOpacity));
  const r2 = (n: number) => Math.round(Math.min(1, n) * 100) / 100;
  const fillExpr: ExpressionSpecification = [
    "case",
    isSel, r2(base > 0 ? base + 0.08 : 0),
    isHov, r2(base > 0 ? base + 0.14 : 0.06),
    hasSel ? r2(base * 0.5) : base,
  ] as ExpressionSpecification;

  const casing = "rgba(255,255,255,0.85)";

  return (
    <Map
      ref={mapRef}
      mapStyle={style}
      initialViewState={EGYPT_VIEW}
      minZoom={4}
      maxZoom={18}
      maxBounds={[[22, 20], [40, 34]]}
      dragRotate={false}
      pitchWithRotate={false}
      touchPitch={false}
      attributionControl={{ compact: true }}
      interactiveLayerIds={["routes-fill"]}
      cursor={hoveredId !== null ? "pointer" : "grab"}
      onLoad={onReady}
      onMouseMove={(e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        onHover(f ? { id: Number(f.id), x: e.point.x, y: e.point.y } : null);
      }}
      onMouseLeave={() => onHover(null)}
      onClick={(e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        onSelect(f ? Number(f.id) : null);
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Source id="routes" type="geojson" data={data}>
        <Layer
          id="routes-fill"
          type="fill"
          beforeId={beforeId}
          paint={{
            "fill-color": color,
            "fill-opacity": fillExpr,
            "fill-opacity-transition": { duration: 250 },
          }}
        />
        {/* casing separates neighbouring routes that share an edge */}
        <Layer
          id="routes-casing"
          type="line"
          beforeId={beforeId}
          layout={{ "line-join": "round" }}
          paint={{
            "line-color": casing,
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.7, 11, 1.8, 15, 4],
            "line-opacity": hasSel ? 0.5 : 0.85,
          }}
        />
        <Layer
          id="routes-line"
          type="line"
          beforeId={beforeId}
          layout={{ "line-join": "round" }}
          paint={{
            "line-color": color,
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.9, 12, 1.6, 15, 2.2],
            "line-opacity": ["case", isSel, 0, hasSel ? 0.45 : 0.95] as ExpressionSpecification,
          }}
        />
        <Layer
          id="routes-hover"
          type="line"
          filter={["==", ["id"], hov]}
          layout={{ "line-join": "round" }}
          paint={{ "line-color": color, "line-width": 2.5, "line-opacity": 0.95 }}
        />
        <Layer
          id="routes-selected-glow"
          type="line"
          filter={["==", ["id"], sel]}
          layout={{ "line-join": "round" }}
          paint={{ "line-color": color, "line-width": 14, "line-blur": 10, "line-opacity": 0.55 }}
        />
        <Layer
          id="routes-selected-casing"
          type="line"
          filter={["==", ["id"], sel]}
          layout={{ "line-join": "round" }}
          paint={{ "line-color": casing, "line-width": 6, "line-opacity": 1 }}
        />
        <Layer
          id="routes-selected"
          type="line"
          filter={["==", ["id"], sel]}
          layout={{ "line-join": "round" }}
          paint={{ "line-color": color, "line-width": 3.2 }}
        />
      </Source>

      <Source id="route-labels" type="geojson" data={labelPoints}>
        <Layer
          id="routes-label"
          type="symbol"
          minzoom={9.2}
          layout={{
            "text-field": ["get", "label"],
            "text-font": LABEL_FONT,
            "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 12, 12, 14, 15, 17],
            "text-max-width": 7,
            "text-padding": 6,
            "text-line-height": 1.25,
            "symbol-sort-key": ["-", 0, ["get", "area"]],
            "text-allow-overlap": false,
            "text-ignore-placement": false,
          }}
          paint={{
            // Route names: white on a thick Domty-blue halo, so they read as brand
            // badges and never as road names (white on a black halo).
            "text-color": "#ffffff",
            "text-halo-color": "#0039a5",
            "text-halo-width": 2.4,
            "text-halo-blur": 0.2,
            "text-opacity": hasSel
              ? (["case", ["==", ["id"], sel], 1, 0.55] as ExpressionSpecification)
              : 1,
          }}
        />
      </Source>
    </Map>
  );
}
