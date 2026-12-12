// The JSON command Claude returns (structured output). The schema that
// enforces this shape lives in server/claudeCommand.ts; keep the two in step.

export type SensorType = "temperature" | "humidity" | "noise";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface MapViewCommand {
  center: LatLon;
  zoom: number;
  placeName: string;
}

export interface DateQuery {
  unit: "yearly" | "monthly" | "weekly" | "daily" | "hourly";
  startDateTime: string; // "YYYY-MM-DD HH:mm", inclusive
  endDateTime: string; // "YYYY-MM-DD HH:mm", exclusive
}

export interface DrawShape {
  type: "circle" | "polygon";
  label: string;
  center: LatLon; // circle: center; polygon: rough centroid (label position)
  radiusMeters: number; // circle only; 0 for polygon
  points: LatLon[]; // polygon only; [] for circle
}

export interface Command {
  reply: string;
  mapView: MapViewCommand | null;
  dateQuery: DateQuery | null;
  sensorQuery: { value: SensorType } | null;
  drawAction: "keep" | "replace" | "clear";
  draw: DrawShape[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type CommandResult =
  | { ok: true; command: Command }
  | { ok: false; message: string };
