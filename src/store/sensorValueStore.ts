// Per-sensor values shown on the map (REQ-VIS-01 option A).
// Replaces the old heatmapStore, which read the wrong RPC fields and
// normalized values per view.
import { create } from "zustand";
import type { SensorData } from "./sensorStore";
import type { SensorType } from "../types/command";
import { isValidValue } from "../config/sensorRanges";

export interface SensorAvgRow {
  sensor_serial: string;
  avg_value: number | null;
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
}

// REQ-DATA-01 + REQ-DATA-02
export function buildSensorValues(
  rows: SensorAvgRow[],
  sensors: SensorData[],
  type: SensorType
): SensorValueSet {
  const coords = new Map(sensors.map((s) => [s.serial, s]));
  const points: SensorValue[] = [];
  let removed = 0;
  for (const row of rows) {
    const sensor = coords.get(row.sensor_serial);
    if (!sensor || row.avg_value == null) continue;
    if (!isValidValue(type, row.avg_value)) {
      removed += 1;
      continue;
    }
    points.push({ serial: sensor.serial, lat: sensor.lat, lon: sensor.lon, value: row.avg_value });
  }
  return { points, removed };
}

interface SensorValueStore {
  points: SensorValue[];
  sensorType: SensorType | null;
  period: { start: string; end: string } | null;
  setValues: (
    points: SensorValue[],
    sensorType: SensorType,
    period: { start: string; end: string }
  ) => void;
  clear: () => void;
}

const useSensorValueStore = create<SensorValueStore>((set) => ({
  points: [],
  sensorType: null,
  period: null,
  setValues: (points, sensorType, period) => set({ points, sensorType, period }),
  clear: () => set({ points: [], sensorType: null, period: null }),
}));

export default useSensorValueStore;
