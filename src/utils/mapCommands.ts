import { useMapStore } from "../store/mapStore";
import type { MapViewCommand } from "../types/command";
import { boundsForView, type Bounds } from "./geo";

export interface TargetView {
  longitude: number;
  latitude: number;
  zoom: number;
}

// Starts the fly-to animation and returns where the map will end up.
export function applyMapView(mapView: MapViewCommand): TargetView {
  const zoom = Number.isFinite(mapView.zoom) ? mapView.zoom : 13;
  useMapStore.getState().flyTo(mapView.center.lon, mapView.center.lat, zoom);
  return { longitude: mapView.center.lon, latitude: mapView.center.lat, zoom };
}

// Bounds of the target view (or the current view if there is no target),
// using the map's current pixel size.
export function boundsAfterMove(target: TargetView | null): Bounds {
  const { viewState, viewport } = useMapStore.getState();
  const size = {
    width: viewport?.width ?? window.innerWidth,
    height: viewport?.height ?? window.innerHeight,
  };
  const view = target ?? {
    longitude: viewState.longitude,
    latitude: viewState.latitude,
    zoom: viewState.zoom,
  };
  return boundsForView(view, size);
}
