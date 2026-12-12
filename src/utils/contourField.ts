// Contour (isotherm) view, after code137-5/urban-flow: sensor values are
// interpolated onto a regular grid by inverse-distance weighting, then cut
// into bands with d3-contour. Unlike urban-flow (offline preprocessing and a
// custom terrain shader), this runs in the browser on the values of the
// current query and is drawn with standard deck.gl layers.
import { contours, ticks } from "d3";
import type { Feature, MultiPolygon } from "geojson";
import type { SensorValue } from "../store/sensorValueStore";
import type { Domain } from "./colorScale";

const M_PER_DEG_LAT = 111_320;

export interface ContourOptions {
  cellMeters?: number; // grid resolution
  // IDW: w = 1 / (d² + ε²). ε flattens the weight near a sensor so a cell on
  // top of one does not take its reading verbatim (urban-flow uses 800 m for
  // temperature, where neighbouring sites disagree by ±0.5 °C).
  epsilonMeters?: number;
  searchMeters?: number; // sensors further than this do not count
  // Cells further than this from every sensor are left empty: no data there.
  maxGapMeters?: number;
  levels?: number; // approximate number of contour levels in the domain
}

export interface ContourBand {
  value: number; // lower bound of the band (the isoline value)
  t: number; // position of the value in the domain, 0..1
  feature: Feature<MultiPolygon, { value: number }>;
}

export function buildContours(
  points: SensorValue[],
  domain: Domain,
  {
    cellMeters = 150,
    epsilonMeters = 800,
    searchMeters = 2400,
    maxGapMeters = 1500,
    levels = 10,
  }: ContourOptions = {}
): ContourBand[] {
  if (points.length < 3) return [];

  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const mPerDegLon = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  const padLon = maxGapMeters / mPerDegLon;
  const padLat = maxGapMeters / M_PER_DEG_LAT;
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
  const cols = Math.max(2, Math.round(widthM / cellMeters));
  const rows = Math.max(2, Math.round(heightM / cellMeters));

  // Sensors in meters from the south-west corner, bucketed by search radius.
  const bucketCols = Math.ceil(widthM / searchMeters) + 1;
  const buckets = new Map<number, { x: number; y: number; v: number }[]>();
  for (const p of points) {
    const x = (p.lon - west) * mPerDegLon;
    const y = (p.lat - south) * M_PER_DEG_LAT;
    const key = Math.floor(y / searchMeters) * bucketCols + Math.floor(x / searchMeters);
    let list = buckets.get(key);
    if (!list) buckets.set(key, (list = []));
    list.push({ x, y, v: p.value });
  }

  const eps2 = epsilonMeters * epsilonMeters;
  const search2 = searchMeters * searchMeters;
  const gap2 = maxGapMeters * maxGapMeters;
  // Empty cells sit one domain-width below the range and the lowest level
  // halfway between: every band closes inside the data, and marching squares
  // cuts the data edge diagonally instead of along the grid steps.
  const span = Math.max(1e-6, domain[1] - domain[0]);
  const EMPTY = domain[0] - span;
  const BASE_LEVEL = domain[0] - span / 2;
  const values = new Float64Array(cols * rows);

  for (let row = 0; row < rows; row++) {
    // Row 0 is the north edge: d3-contour's y axis points down.
    const y = heightM - (row + 0.5) * (heightM / rows);
    const by = Math.floor(y / searchMeters);
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * (widthM / cols);
      const bx = Math.floor(x / searchMeters);
      let wSum = 0;
      let vSum = 0;
      let nearest = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = buckets.get((by + dy) * bucketCols + (bx + dx));
          if (!list) continue;
          for (const s of list) {
            const d2 = (s.x - x) ** 2 + (s.y - y) ** 2;
            if (d2 > search2) continue;
            if (d2 < nearest) nearest = d2;
            const w = 1 / (d2 + eps2);
            wSum += w;
            vSum += w * s.v;
          }
        }
      }
      values[row * cols + col] = nearest <= gap2 && wSum > 0 ? vSum / wSum : EMPTY;
    }
  }

  // Levels: round numbers across the domain, plus one band below the first
  // so every cell with data is filled.
  const [lo, hi] = domain;
  const steps = ticks(lo, hi, levels).filter((v) => v > lo && v < hi);
  const thresholds = [BASE_LEVEL, ...steps];

  const toLonLat = ([x, y]: number[]): [number, number] => [
    west + (x / cols) * (east - west),
    north - (y / rows) * (north - south),
  ];

  return contours()
    .size([cols, rows])
    .thresholds(thresholds)(Array.from(values))
    .map((geometry, i) => {
      const value = thresholds[i];
      const shown = i === 0 ? lo : value;
      return {
        value: shown,
        t: hi > lo ? Math.min(1, Math.max(0, (shown - lo) / (hi - lo))) : 0.5,
        feature: {
          type: "Feature" as const,
          properties: { value: shown },
          geometry: {
            type: "MultiPolygon" as const,
            coordinates: geometry.coordinates.map((polygon) =>
              polygon.map((ring) => ring.map(toLonLat))
            ),
          },
        },
      };
    })
    .filter((band) => band.feature.geometry.coordinates.length > 0);
}
