// Fixed color scale per data type (REQ-VIS-02). The color stops are the
// COLOR_RANGES that Viz.tsx used for the heatmap (unchanged, see DESIGN.md);
// the domain is the fixed "display" range in config/sensorRanges.json.
import { SENSOR_RANGES } from "../config/sensorRanges";
import type { SensorType } from "../types/command";

type RGB = [number, number, number];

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

// Values outside the display range take the end colors.
export function colorFor(type: SensorType, value: number): RGB {
  const stops = COLOR_RANGES[type];
  const [min, max] = SENSOR_RANGES[type].display;
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const pos = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = stops[i];
  const b = stops[i + 1];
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
