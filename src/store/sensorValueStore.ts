// Per-sensor values shown on the map (REQ-VIS-01 option A).
// Replaces the old heatmapStore, which read the wrong RPC fields and
// normalized values per view.
import { create } from "zustand";
import type { SensorData } from "./sensorStore";
import type { SensorType } from "../types/command";
import { isValidValue } from "../config/sensorRanges";
import { defaultDomain, type Domain } from "../utils/colorScale";

export interface SensorAvgRow {
  sensor_serial: string;
  avg_value: number | null;
  // Share of the range (0..1) with data, in days or hours. Missing from the
  // legacy RPC and from sensor_avg_by_period before migration 20261212.
  coverage?: number | null;
}

export interface SensorValue {
  serial: string;
  lat: number;
  lon: number;
  value: number;
}

export interface SensorValueSet {
  points: SensorValue[];
  removed: number; // REQ-DATA-04: rows dropped as sensor errors
  incomplete: number; // rows dropped for low coverage (minCoverage)
}

// REQ-DATA-01 + REQ-DATA-02. With minCoverage, a sensor must have data for
// at least that share of the range; rows without coverage are kept (old RPC).
export function buildSensorValues(
  rows: SensorAvgRow[],
  sensors: SensorData[],
  type: SensorType,
  minCoverage?: number
): SensorValueSet {
  const coords = new Map(sensors.map((s) => [s.serial, s]));
  const points: SensorValue[] = [];
  let removed = 0;
  let incomplete = 0;
  for (const row of rows) {
    const sensor = coords.get(row.sensor_serial);
    if (!sensor || row.avg_value == null) continue;
    if (minCoverage && row.coverage != null && row.coverage < minCoverage) {
      incomplete += 1;
      continue;
    }
    if (!isValidValue(type, row.avg_value)) {
      removed += 1;
      continue;
    }
    points.push({ serial: sensor.serial, lat: sensor.lat, lon: sensor.lon, value: row.avg_value });
  }
  return { points, removed, incomplete };
}

// What was last asked for, so the same query can be rerun for a new view.
export interface SensorQuery {
  type: SensorType;
  start: string; // normalized for the RPC
  end: string;
  period: { start: string; end: string }; // as shown to the user
}

// How the color-scale domain is chosen:
//   auto   = 5–95 % of the values on the map (default, follows every query)
//   fixed  = the type's fixed range in sensorRanges.json (same in every area)
//   custom = min/max typed in the legend (kept for the same data type)
export type DomainMode = "auto" | "fixed" | "custom";

// Value at quantile q (0..1) of sorted values, linear between neighbors.
const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const i = Math.floor(pos);
  const next = sorted[Math.min(i + 1, sorted.length - 1)];
  return sorted[i] + (next - sorted[i]) * (pos - i);
};

const round1 = (v: number) => Math.round(v * 10) / 10;

// The middle 90 % of the values, so a few faulty sensors do not set the range.
export function fitDomain(points: SensorValue[]): Domain | null {
  if (points.length === 0) return null;
  const sorted = points.map((p) => p.value).sort((a, b) => a - b);
  const lo = round1(quantile(sorted, 0.05));
  const hi = round1(quantile(sorted, 0.95));
  return hi > lo ? [lo, hi] : null;
}

// The domain in use, for the map and the legend.
export function resolveDomain(s: {
  points: SensorValue[];
  sensorType: SensorType | null;
  domainMode: DomainMode;
  customDomain: Domain | null;
}): Domain | null {
  if (!s.sensorType) return null;
  if (s.domainMode === "custom" && s.customDomain) return s.customDomain;
  if (s.domainMode === "auto") return fitDomain(s.points) ?? defaultDomain(s.sensorType);
  return defaultDomain(s.sensorType);
}

interface SensorValueStore {
  points: SensorValue[];
  sensorType: SensorType | null;
  period: { start: string; end: string } | null;
  domainMode: DomainMode;
  customDomain: Domain | null;
  lastQuery: SensorQuery | null;
  isQuerying: boolean;
  // The user moved the map after the last query (shows the recompute button).
  viewChanged: boolean;
  setValues: (
    points: SensorValue[],
    sensorType: SensorType,
    period: { start: string; end: string }
  ) => void;
  clear: () => void;
  setDomainMode: (mode: Exclude<DomainMode, "custom">) => void;
  setCustomDomain: (domain: Domain) => void;
  startQuery: (query: SensorQuery) => void;
  setQuerying: (isQuerying: boolean) => void;
  setViewChanged: (viewChanged: boolean) => void;
}

const useSensorValueStore = create<SensorValueStore>((set) => ({
  points: [],
  sensorType: null,
  period: null,
  domainMode: "auto",
  customDomain: null,
  lastQuery: null,
  isQuerying: false,
  viewChanged: false,
  // A typed range only makes sense for the type it was typed for.
  setValues: (points, sensorType, period) =>
    set((s) =>
      s.domainMode === "custom" && s.sensorType !== sensorType
        ? { points, sensorType, period, domainMode: "auto", customDomain: null }
        : { points, sensorType, period }
    ),
  clear: () => set({ points: [], sensorType: null, period: null }),
  setDomainMode: (domainMode) => set({ domainMode }),
  setCustomDomain: (customDomain) => set({ domainMode: "custom", customDomain }),
  startQuery: (lastQuery) => set({ lastQuery, isQuerying: true, viewChanged: false }),
  setQuerying: (isQuerying) => set({ isQuerying }),
  setViewChanged: (viewChanged) => set({ viewChanged }),
}));

export default useSensorValueStore;
