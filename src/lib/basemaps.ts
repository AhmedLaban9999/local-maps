import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { asset } from "./asset";

/**
 * The one basemap: a Google-style "hybrid" — Esri World Imagery underneath, with
 * free OpenFreeMap (OpenStreetMap) vector data on top for road lines and
 * Arabic road / place names. No API keys anywhere.
 */

const ESRI_ATTR = "Imagery © Esri, Maxar, Earthstar Geographics";
const OFM_ATTR =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

// Fallback glyph server for any character our own font faces don't cover.
const GLYPHS = "https://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf";

/** Font stacks for every label on the map; registered via the style's `font-faces`. */
export const LABEL_FONT = ["Alexandria Bold"];
export const LABEL_FONT_MEDIUM = ["Alexandria Medium"];

function fontFaces() {
  const face = (w: 500 | 700) => [
    {
      url: asset(`/fonts/alexandria-arabic-${w}.woff2`, true),
      "unicode-range": ["U+0600-06FF", "U+0750-077F", "U+08A0-08FF", "U+FB50-FDFF", "U+FE70-FEFF"],
    },
    { url: asset(`/fonts/alexandria-latin-${w}.woff2`, true), "unicode-range": ["U+0020-007E", "U+00A0-00FF", "U+2010-2027"] },
  ];
  return { "Alexandria Bold": face(700), "Alexandria Medium": face(500) };
}

// Arabic name first, then the local name, then the road number.
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:ar"], ["get", "name"], ["get", "ref"]];
const HALO = "rgba(0,0,0,0.78)";

const MAJOR = ["motorway", "trunk"];
const MAIN = ["primary", "secondary"];
const MINOR = ["tertiary", "minor", "service"];
const inClass = (classes: string[]): ExpressionSpecification => ["in", ["get", "class"], ["literal", classes]];

let cached: StyleSpecification | null = null;

export function hybridStyle(): StyleSpecification {
  if (cached) return cached;
  const style: StyleSpecification & { "font-faces"?: unknown } = {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      imagery: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 19,
        attribution: ESRI_ATTR,
      },
      osm: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: OFM_ATTR,
      },
    },
    layers: [
      { id: "imagery", type: "raster", source: "imagery", paint: { "raster-contrast": 0.04, "raster-saturation": -0.05 } },

      // ── road lines (faint, Google-hybrid-like) ──
      {
        id: "road-minor",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 14,
        filter: inClass(MINOR),
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0.12, 17, 0.28],
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.6, 18, 3],
        },
      },
      {
        id: "road-main",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 10,
        filter: inClass(MAIN),
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#fffbe6",
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.25, 15, 0.45],
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 14, 1.8, 18, 5],
        },
      },
      {
        id: "road-major",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 7,
        filter: inClass(MAJOR),
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#f8d363",
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0.45, 14, 0.7],
          "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.8, 12, 2, 16, 5, 18, 8],
        },
      },

      // ── road names along the line ──
      {
        id: "road-label-minor",
        type: "symbol",
        source: "osm",
        "source-layer": "transportation_name",
        minzoom: 15,
        filter: inClass(MINOR),
        layout: {
          "symbol-placement": "line",
          "text-field": NAME,
          "text-font": LABEL_FONT_MEDIUM,
          "text-size": ["interpolate", ["linear"], ["zoom"], 15, 10.5, 18, 13],
          "text-max-angle": 30,
          "symbol-spacing": 280,
          "text-padding": 4,
        },
        paint: { "text-color": "#f2f2f2", "text-halo-color": HALO, "text-halo-width": 1.3 },
      },
      {
        id: "road-label-main",
        type: "symbol",
        source: "osm",
        "source-layer": "transportation_name",
        minzoom: 12.5,
        filter: inClass(MAIN),
        layout: {
          "symbol-placement": "line",
          "text-field": NAME,
          "text-font": LABEL_FONT_MEDIUM,
          "text-size": ["interpolate", ["linear"], ["zoom"], 12.5, 11, 16, 14, 18, 15],
          "text-max-angle": 30,
          "symbol-spacing": 320,
          "text-padding": 4,
        },
        paint: { "text-color": "#ffffff", "text-halo-color": HALO, "text-halo-width": 1.4 },
      },
      {
        id: "road-label-major",
        type: "symbol",
        source: "osm",
        "source-layer": "transportation_name",
        minzoom: 10,
        filter: inClass(MAJOR),
        layout: {
          "symbol-placement": "line",
          "text-field": NAME,
          "text-font": LABEL_FONT_MEDIUM,
          "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 16, 14.5],
          "text-max-angle": 30,
          "symbol-spacing": 400,
          "text-padding": 6,
        },
        paint: { "text-color": "#fff3c4", "text-halo-color": HALO, "text-halo-width": 1.5 },
      },

      // ── district / city names ──
      {
        id: "place-neighbourhood",
        type: "symbol",
        source: "osm",
        "source-layer": "place",
        minzoom: 13,
        filter: ["in", ["get", "class"], ["literal", ["suburb", "neighbourhood", "quarter"]]],
        layout: {
          "text-field": NAME,
          "text-font": LABEL_FONT_MEDIUM,
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 14],
          "text-max-width": 8,
          "text-padding": 8,
        },
        paint: { "text-color": "rgba(255,255,255,0.88)", "text-halo-color": HALO, "text-halo-width": 1.3 },
      },
      {
        id: "place-city",
        type: "symbol",
        source: "osm",
        "source-layer": "place",
        minzoom: 5,
        maxzoom: 13,
        filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
        layout: {
          "text-field": NAME,
          "text-font": LABEL_FONT,
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 11, 10, 15],
          "text-max-width": 8,
          "symbol-sort-key": ["get", "rank"],
        },
        paint: { "text-color": "#ffffff", "text-halo-color": HALO, "text-halo-width": 1.6 },
      },
    ],
  };
  style["font-faces"] = fontFaces();
  cached = style;
  return style;
}
