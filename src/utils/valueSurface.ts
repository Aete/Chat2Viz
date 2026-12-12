// Continuous surface of sensor values for the heatmap.
//
// Each grid cell gets the Gaussian-weighted mean of the sensors near it
// (Nadaraya–Watson), so a place shows the values around it, never a sum:
// many sensors do not make a place "hotter" (FR-001 2.5). Transparency comes
// from how much sensor weight reaches the cell, so the surface fades out away
// from sensors instead of inventing values there.
//
// deck.gl's HeatmapLayer (aggregation MEAN) was tried first. It only divides
// by the weight sum where that sum is above 1, so the fade-out ring around
// every sensor is colored as a low value.
import type { SensorValue } from "../store/sensorValueStore";
import type { RGB } from "./colorScale";
import { domainPosition, type Domain } from "./colorScale";

export interface ValueGrid {
  width: number;
  height: number;
  bounds: [number, number, number, number]; // west, south, east, north
  mean: Float32Array; // NaN where no sensor reaches
  alpha: Float32Array; // 0..1
}

const M_PER_DEG_LAT = 111_320;

export function buildValueGrid(
  points: SensorValue[],
  radiusM = 700, // no sensor further than this counts
  maxCells = 900 // grid size on the long side
): ValueGrid | null {
  if (points.length === 0) return null;

  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const mPerDegLon = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  const padLat = radiusM / M_PER_DEG_LAT;
  const padLon = radiusM / mPerDegLon;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const p of points) {
    west = Math.min(west, p.lon);
    east = Math.max(east, p.lon);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  west -= padLon; east += padLon; south -= padLat; north += padLat;

  const widthM = (east - west) * mPerDegLon;
  const heightM = (north - south) * M_PER_DEG_LAT;
  const cellM = Math.max(20, Math.max(widthM, heightM) / maxCells);
  const width = Math.max(1, Math.round(widthM / cellM));
  const height = Math.max(1, Math.round(heightM / cellM));

  // Bucket sensors by radius-sized squares, in meters from the south-west corner.
  const bucketCols = Math.ceil(widthM / radiusM) + 1;
  const buckets = new Map<number, { x: number; y: number; v: number }[]>();
  for (const p of points) {
    const x = (p.lon - west) * mPerDegLon;
    const y = (p.lat - south) * M_PER_DEG_LAT;
    const key = Math.floor(y / radiusM) * bucketCols + Math.floor(x / radiusM);
    let list = buckets.get(key);
    if (!list) buckets.set(key, (list = []));
    list.push({ x, y, v: p.value });
  }

  const sigma = radiusM / 2;
  const inv2s2 = 1 / (2 * sigma * sigma);
  const r2 = radiusM * radiusM;
  // Weight of one sensor at the radius (fully transparent) and at ~0.6 radius
  // (fully opaque).
  const kEdge = Math.exp(-r2 * inv2s2);
  const kFull = 0.5;

  const mean = new Float32Array(width * height);
  const alpha = new Float32Array(width * height);
  for (let row = 0; row < height; row++) {
    // Row 0 is the north edge (image order).
    const y = heightM - (row + 0.5) * (heightM / height);
    const by = Math.floor(y / radiusM);
    for (let col = 0; col < width; col++) {
      const x = (col + 0.5) * (widthM / width);
      const bx = Math.floor(x / radiusM);
      let sumK = 0;
      let sumKV = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = buckets.get((by + dy) * bucketCols + (bx + dx));
          if (!list) continue;
          for (const s of list) {
            const d2 = (s.x - x) ** 2 + (s.y - y) ** 2;
            if (d2 > r2) continue;
            const k = Math.exp(-d2 * inv2s2);
            sumK += k;
            sumKV += k * s.v;
          }
        }
      }
      const i = row * width + col;
      mean[i] = sumK > 0 ? sumKV / sumK : NaN;
      alpha[i] = Math.min(1, Math.max(0, (sumK - kEdge) / (kFull - kEdge)));
    }
  }

  return { width, height, bounds: [west, south, east, north], mean, alpha };
}

// Colors the grid for a domain. `ramp` is the color scale sampled evenly.
export function paintValueGrid(grid: ValueGrid, ramp: RGB[], domain: Domain): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = grid.width;
  canvas.height = grid.height;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(grid.width, grid.height);
  const last = ramp.length - 1;
  for (let i = 0; i < grid.mean.length; i++) {
    const a = grid.alpha[i];
    if (!(a > 0)) continue;
    const [r, g, b] = ramp[Math.round(domainPosition(grid.mean[i], domain) * last)];
    const o = i * 4;
    image.data[o] = r;
    image.data[o + 1] = g;
    image.data[o + 2] = b;
    image.data[o + 3] = Math.round(a * 255);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
