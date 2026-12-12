import { WebMercatorViewport } from "deck.gl";
import type { DrawShape, LatLon } from "../types/command";

export interface Bounds {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

const EARTH_RADIUS_M = 6371008.8;
const toRad = (d: number) => (d * Math.PI) / 180;

export function distanceMeters(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// Ray casting; ring = polygon points in order (closed or open).
function insideRing(p: LatLon, ring: LatLon[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export function isInsideShape(p: LatLon, shape: DrawShape): boolean {
  if (shape.type === "circle") {
    return distanceMeters(p, shape.center) <= shape.radiusMeters;
  }
  return shape.points.length >= 3 && insideRing(p, shape.points);
}

export const isInsideBounds = (p: LatLon, b: Bounds): boolean =>
  p.lat >= b.minLat && p.lat <= b.maxLat && p.lon >= b.minLon && p.lon <= b.maxLon;

// Circle → polygon ring of [lon, lat] for drawing.
export function shapeToRing(shape: DrawShape, steps = 64): [number, number][] {
  if (shape.type === "polygon") {
    const ring = shape.points.map((p) => [p.lon, p.lat] as [number, number]);
    return ring.length ? [...ring, ring[0]] : ring;
  }
  const { lat, lon } = shape.center;
  const dLat = (shape.radiusMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLon = dLat / Math.cos(toRad(lat));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    ring.push([lon + dLon * Math.cos(t), lat + dLat * Math.sin(t)]);
  }
  return ring;
}

// REQ-FLOW-01: the area of a view is computed from the target view state,
// so the query does not have to wait for the fly-to animation.
export function boundsForView(
  view: { longitude: number; latitude: number; zoom: number },
  size: { width: number; height: number }
): Bounds {
  const vp = new WebMercatorViewport({
    width: size.width,
    height: size.height,
    longitude: view.longitude,
    latitude: view.latitude,
    zoom: view.zoom,
    pitch: 0,
    bearing: 0,
  });
  const [minLon, minLat, maxLon, maxLat] = vp.getBounds();
  return { minLon, minLat, maxLon, maxLat };
}
