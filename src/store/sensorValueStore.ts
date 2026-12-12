// Per-sensor values shown on the map (REQ-VIS-01 option A).
// Replaces the old heatmapStore, which read the wrong RPC fields and
// normalized values per view.
import { create } from "zustand";
import type { SensorData } from "./sensorStore";
import type { SensorType } from "../types/command";
import { isValidValue } from "../config/sensorRanges";
import type { Domain } from "../utils/colorScale";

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

interface SensorValueStore {
  points: SensorValue[];
  sensorType: SensorType | null;
  period: { start: string; end: string } | null;
  // Color-scale domain chosen in the legend; null = the type's fixed range.
  domain: Domain | null;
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
  setDomain: (domain: Domain | null) => void;
  startQuery: (query: SensorQuery) => void;
  setQuerying: (isQuerying: boolean) => void;
  setViewChanged: (viewChanged: boolean) => void;
}

const useSensorValueStore = create<SensorValueStore>((set) => ({
  points: [],
  sensorType: null,
  period: null,
  domain: null,
  lastQuery: null,
  isQuerying: false,
  viewChanged: false,
  // A chosen domain only makes sense for the type it was chosen for.
  setValues: (points, sensorType, period) =>
    set((s) => ({
      points,
      sensorType,
      period,
      domain: s.sensorType === sensorType ? s.domain : null,
    })),
  clear: () => set({ points: [], sensorType: null, period: null }),
  setDomain: (domain) => set({ domain }),
  startQuery: (lastQuery) => set({ lastQuery, isQuerying: true, viewChanged: false }),
  setQuerying: (isQuerying) => set({ isQuerying }),
  setViewChanged: (viewChanged) => set({ viewChanged }),
}));

export default useSensorValueStore;
