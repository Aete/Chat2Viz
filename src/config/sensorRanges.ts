import ranges from "./sensorRanges.json";
import type { SensorType } from "../types/command";

export interface SensorRange {
  label: string;
  unit: string;
  valid: [number, number];
  display: [number, number];
}

export const SENSOR_RANGES = ranges as unknown as Record<SensorType, SensorRange>;

export const isSensorType = (v: unknown): v is SensorType =>
  v === "temperature" || v === "humidity" || v === "noise";

export const isValidValue = (type: SensorType, value: number): boolean => {
  const [min, max] = SENSOR_RANGES[type].valid;
  return Number.isFinite(value) && value >= min && value <= max;
};
