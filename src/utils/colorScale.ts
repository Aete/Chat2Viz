// Fixed color scale per data type (REQ-VIS-02). The color stops are the
// COLOR_RANGES that Viz.tsx used for the heatmap (unchanged, see DESIGN.md);
// the domain is the fixed "display" range in config/sensorRanges.json.
import { SENSOR_RANGES } from "../config/sensorRanges";
import type { SensorType } from "../types/command";

export type RGB = [number, number, number];

export const COLOR_RANGES: Record<SensorType, RGB[]> = {
  temperature: [
    [65, 105, 225],
    [100, 149, 237],
    [255, 255, 100],
    [255, 200, 50],
    [255, 100, 50],
    [220, 20, 20],
  ],
  humidity: [
    [240, 249, 255],
    [189, 215, 238],
    [107, 174, 214],
    [49, 130, 189],
    [8, 81, 156],
    [8, 48, 107],
  ],
  noise: [
    [26, 152, 80],
    [145, 207, 96],
    [255, 255, 100],
    [253, 174, 97],
    [244, 109, 67],
    [215, 48, 39],
  ],
};

export type Domain = [number, number];

// Fixed display range by default; the user may narrow it in the legend.
export const defaultDomain = (type: SensorType): Domain => SENSOR_RANGES[type].display;

// Position of a value in the domain, 0..1. Values outside take the ends.
export function domainPosition(value: number, [min, max]: Domain): number {
  if (!(max > min)) return 0.5;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

function colorAt(type: SensorType, t: number): RGB {
  const stops = COLOR_RANGES[type];
  const pos = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f)) as RGB;
}

export function colorFor(
  type: SensorType,
  value: number,
  domain: Domain = defaultDomain(type)
): RGB {
  return colorAt(type, domainPosition(value, domain));
}

// The same scale sampled evenly, for HeatmapLayer's colorRange. Its color
// texture is linearly sampled, so 6 stops would shift the ends against the legend.
export const colorRamp = (type: SensorType, steps = 256): RGB[] =>
  Array.from({ length: steps }, (_, i) => colorAt(type, i / (steps - 1)));

// deck.gl HeatmapLayer's default colorRange (ColorBrewer YlOrRd, 6 classes),
// copied from @deck.gl/aggregation-layers common/utils/color-utils for the legend.
export const HEATMAP_DEFAULT_COLORS: RGB[] = [
  [255, 255, 178],
  [254, 217, 118],
  [254, 178, 76],
  [253, 141, 60],
  [240, 59, 32],
  [189, 0, 38],
];

// Legend gradient that matches the heatmap: the layer samples its 6-texel
// color texture linearly, so each color sits at its texel center and the
// first and last colors hold to the ends.
export const heatmapGradient = (): string => {
  const n = HEATMAP_DEFAULT_COLORS.length;
  const stops = HEATMAP_DEFAULT_COLORS.map(
    ([r, g, b], i) => `rgb(${r}, ${g}, ${b}) ${(((i + 0.5) / n) * 100).toFixed(2)}%`
  );
  return `linear-gradient(to right, ${stops.join(", ")})`;
};

// Color at t (0..1) on that same legend gradient, for other layers that must
// match it (the contour view).
export function heatmapColorAt(t: number): RGB {
  const n = HEATMAP_DEFAULT_COLORS.length;
  const pos = Math.min(n - 1, Math.max(0, t * n - 0.5));
  const i = Math.min(n - 2, Math.floor(pos));
  const f = pos - i;
  const a = HEATMAP_DEFAULT_COLORS[i];
  const b = HEATMAP_DEFAULT_COLORS[i + 1];
  return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f)) as RGB;
}

export const cssGradient = (type: SensorType): string =>
  `linear-gradient(to right, ${COLOR_RANGES[type]
    .map(([r, g, b]) => `rgb(${r}, ${g}, ${b})`)
    .join(", ")})`;

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
