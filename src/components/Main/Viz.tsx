import styled, { useTheme } from "styled-components";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import DeckGL from "@deck.gl/react";
import {
  GeoJsonLayer,
  HeatmapLayer,
  MapViewState,
  PickingInfo,
  ScatterplotLayer,
  TextLayer,
} from "deck.gl";
import { useMapStore } from "../../store/mapStore";
import { useUIStore } from "../../store/uiStore";
import useSensorValueStore, { type SensorValue } from "../../store/sensorValueStore";
import useDrawStore from "../../store/drawStore";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import {
  colorFor,
  colorRamp,
  defaultDomain,
  domainPosition,
  hexToRgb,
} from "../../utils/colorScale";
import { shapeToRing } from "../../utils/geo";
import { boundsAfterMove } from "../../utils/mapCommands";
import { runSensorQuery } from "../../utils/sensorQuery";
import type { DrawShape, SensorType } from "../../types/command";
import Legend from "./Legend";
import Map, { MapRef } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";

// types
import { Feature, FeatureCollection, Polygon } from "geojson";

// datasets
import seoulBoundary from "../../utils/data/seoul_simplified.json";

const MAP_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json";

const Container = styled.main`
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  background-color: ${({ theme }) => theme.color.background};

  // prevent overscroll-wheel drags from bubbling to the page
  overscroll-behavior: contain;

  @media (max-width: 960px) {
    position: relative;
    flex: none;
    width: 100%;
    height: 100vh;
  }
`;

const ChartToggleButton = styled.button<{ $active: boolean }>`
  position: absolute;
  top: ${({ theme }) => theme.spacing.s05};
  right: ${({ theme }) => theme.spacing.s05};
  z-index: 10;
  height: ${({ theme }) => theme.layout.controlHeightMd};
  padding: 0 ${({ theme }) => theme.spacing.s05};
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.color.buttonPrimary : theme.color.borderSubtle01};
  border-radius: 0;
  background-color: ${({ theme, $active }) =>
    $active ? theme.color.buttonPrimary : theme.color.layer01};
  color: ${({ theme }) => theme.color.textPrimary};
  font-family: ${({ theme }) => theme.fontFamily.sans};
  ${({ theme }) => theme.type.bodyCompact01}
  cursor: pointer;
  transition: background-color
    ${({ theme }) =>
      `${theme.motion.durationFast02} ${theme.motion.easeStandardProductive}`};

  &:hover {
    background-color: ${({ theme, $active }) =>
      $active ? theme.color.buttonPrimaryHover : theme.color.layerHover01};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focus};
    outline-offset: -2px;
  }
`;

const RecomputeBar = styled.div`
  position: absolute;
  top: ${({ theme }) => theme.spacing.s05};
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s02};
`;

const RecomputeButton = styled.button`
  height: ${({ theme }) => theme.layout.controlHeightMd};
  padding: 0 ${({ theme }) => theme.spacing.s05};
  border: none;
  border-radius: 0;
  background-color: ${({ theme }) => theme.color.buttonPrimary};
  color: ${({ theme }) => theme.color.textPrimary};
  font-family: ${({ theme }) => theme.fontFamily.sans};
  ${({ theme }) => theme.type.bodyCompact01}
  cursor: pointer;

  &:hover:not(:disabled) {
    background-color: ${({ theme }) => theme.color.buttonPrimaryHover};
  }

  &:disabled {
    cursor: progress;
    opacity: 0.7;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focus};
    outline-offset: -2px;
  }
`;

const Notice = styled.p`
  max-width: 360px;
  padding: ${({ theme }) => `${theme.spacing.s02} ${theme.spacing.s03}`};
  background-color: ${({ theme }) => theme.color.layer01};
  border: 1px solid ${({ theme }) => theme.color.borderSubtle01};
  ${({ theme }) => theme.type.helperText01}
  color: ${({ theme }) => theme.color.textSecondary};
  white-space: pre-line;
  text-align: center;
`;

// Heatmap kernel radius on the ground; converted to pixels for the current
// zoom because HeatmapLayer takes pixels only. Its Gaussian has sigma ~0.17 of
// this radius (~500 m), about the spacing of S-DoT sensors. MEAN is exact only
// where the kernel sum is >= 1: within ~0.26 of the radius (~800 m) of a lone
// sensor, and joined across areas where sensors are close.
const HEATMAP_RADIUS_M = 3000;

// HeatmapLayer MEAN divides by the kernel sum only where that sum is above 1,
// so around each sensor the weight falls off and would be colored as a low
// value. Values are therefore passed in the band [WEIGHT_FLOOR, 1]: an
// averaged weight is always >= WEIGHT_FLOOR, and the falling edge drops
// below it, where the color range is transparent. Only a thin ring (kernel
// sum 0.9..1) can still show a value lower than measured.
const WEIGHT_FLOOR = 0.9;
const RAMP_STEPS = 256;
// The color texture is sampled linearly: a few texels of the first color
// below the floor keep values at the range minimum fully opaque.
const FLOOR_PAD = 8;
type RGBA = [number, number, number, number];
const heatmapColorRange = (type: SensorType): RGBA[] => {
  const ramp = colorRamp(type, RAMP_STEPS).map(([r, g, b]) => [r, g, b, 255] as RGBA);
  const below = Math.round((RAMP_STEPS * WEIGHT_FLOOR) / (1 - WEIGHT_FLOOR));
  return [
    ...Array.from({ length: below - FLOOR_PAD }, (): RGBA => [0, 0, 0, 0]),
    ...Array.from({ length: FLOOR_PAD }, () => ramp[0]),
    ...ramp,
  ];
};

const metersPerPixel = (zoom: number, latitude: number) =>
  (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const Viz: React.FC = () => {
  const deckRef = useRef<any>(null);
  const theme = useTheme();

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // 0 = left, 1 = middle, 2 = right
    if (e.button === 1) {
      e.preventDefault();
    }
  }, []);

  const { viewState, setViewState, setViewport } = useMapStore();
  const { points, sensorType, period, domain: chosenDomain, lastQuery, viewChanged } =
    useSensorValueStore();
  const domain = sensorType ? chosenDomain ?? defaultDomain(sensorType) : null;
  const [recomputing, setRecomputing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Same period and data type as the last query, for the area now on screen.
  const handleRecompute = async () => {
    if (!lastQuery) return;
    setRecomputing(true);
    setNotice(null);
    try {
      const message = await runSensorQuery(lastQuery, boundsAfterMove(null));
      if (message !== null) setNotice(message);
    } finally {
      setRecomputing(false);
    }
  };
  const shapes = useDrawStore((s) => s.shapes);
  const isChartPaneOpen = useUIStore((s) => s.isChartPaneOpen);
  const toggleChartPane = useUIStore((s) => s.toggleChartPane);
  const mapRef = useRef<MapRef>(null);

  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  // DeckGL 안의 mapbox는 컨테이너 너비 변화(그래프 pane 토글 등)를 따라가지 못해서
  // mapbox 컨테이너를 직접 관찰하다가 크기가 바뀌면 resize 해준다.
  const handleMapLoad = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    resizeObserverRef.current?.disconnect();
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(map.getContainer());
    resizeObserverRef.current = observer;
  }, []);

  useEffect(() => () => resizeObserverRef.current?.disconnect(), []);

  const seoulLayer = new GeoJsonLayer({
    id: "seoul-geojson",
    data: seoulBoundary as FeatureCollection,
    getLineColor: [...hexToRgb(theme.color.textHelper), 200],
    lineWidthUnits: "pixels",
    getLineWidth: 1.5,
    filled: false,
  });

  // REQ-DRAW-06: interactive blue, 2px line, 16% fill.
  const drawColor = hexToRgb(theme.color.interactive);
  const shapeFeatures = useMemo<Feature<Polygon, { label: string }>[]>(
    () =>
      shapes.map((shape: DrawShape) => ({
        type: "Feature",
        properties: { label: shape.label },
        geometry: { type: "Polygon", coordinates: [shapeToRing(shape)] },
      })),
    [shapes]
  );

  const drawLayer = shapes.length
    ? new GeoJsonLayer({
        id: "draw-shapes",
        data: shapeFeatures,
        stroked: true,
        filled: true,
        getLineColor: [...drawColor, 255],
        getFillColor: [...drawColor, 41],
        lineWidthUnits: "pixels",
        getLineWidth: 2,
      })
    : null;

  const drawLabelLayer = shapes.length
    ? new TextLayer<DrawShape>({
        id: "draw-labels",
        data: shapes,
        getPosition: (d) => [d.center.lon, d.center.lat],
        getText: (d) => d.label,
        getColor: hexToRgb(theme.color.textPrimary),
        getSize: 14,
        fontFamily: theme.fontFamily.sans,
        characterSet: "auto",
        background: true,
        getBackgroundColor: [...hexToRgb(theme.color.layer01), 230],
        backgroundPadding: [6, 3],
      })
    : null;

  const hasValues = Boolean(sensorType && domain && points.length);

  // deck.gl HeatmapLayer, MEAN aggregation (an average, not sensor density).
  // Its shader colors [0, colorDomain[1]] (not [min, max] as documented), so
  // values go in as WEIGHT_FLOOR + position in the domain * (1 - WEIGHT_FLOOR).
  const heatmapColors = useMemo(
    () => (sensorType ? heatmapColorRange(sensorType) : []),
    [sensorType]
  );
  const heatmapLayer =
    hasValues && sensorType && domain
      ? new HeatmapLayer<SensorValue>({
          id: "sensor-heatmap",
          data: points,
          getPosition: (d) => [d.lon, d.lat],
          getWeight: (d) =>
            WEIGHT_FLOOR + (1 - WEIGHT_FLOOR) * domainPosition(d.value, domain),
          aggregation: "MEAN",
          colorDomain: [WEIGHT_FLOOR, 1],
          colorRange: heatmapColors,
          radiusPixels: Math.min(
            100, // the layer's maximum
            Math.max(8, HEATMAP_RADIUS_M / metersPerPixel(viewState.zoom, viewState.latitude))
          ),
          opacity: 0.8,
          updateTriggers: { getWeight: [domain[0], domain[1]] },
        })
      : null;

  // Small dots mark where the sensors are and carry the tooltip.
  const sensorLayer =
    hasValues && sensorType && domain
      ? new ScatterplotLayer<SensorValue>({
          id: "sensor-values",
          data: points,
          pickable: true,
          getPosition: (d) => [d.lon, d.lat],
          getFillColor: (d) => colorFor(sensorType, d.value, domain),
          radiusUnits: "pixels",
          getRadius: 3,
          stroked: true,
          getLineColor: hexToRgb(theme.color.background),
          lineWidthUnits: "pixels",
          getLineWidth: 1,
          updateTriggers: { getFillColor: [sensorType, domain[0], domain[1]] },
        })
      : null;

  const layers = [seoulLayer, heatmapLayer, drawLayer, sensorLayer, drawLabelLayer].filter(
    Boolean
  );

  // REQ-VIS-04: value, unit, period.
  const getTooltip = ({ object, layer }: PickingInfo) => {
    if (!object || layer?.id !== "sensor-values" || !sensorType) return null;
    const d = object as SensorValue;
    const { label, unit } = SENSOR_RANGES[sensorType];
    const periodText = period ? `${period.start} – ${period.end}` : "";
    return {
      html: `<div style="font:600 14px/18px ${escapeHtml(theme.fontFamily.mono)}">${d.value.toFixed(1)} ${escapeHtml(unit)}</div>
<div>평균 ${escapeHtml(label)} · ${escapeHtml(d.serial)}</div>
<div style="color:${theme.color.textHelper}">${escapeHtml(periodText)}</div>`,
      style: {
        backgroundColor: theme.color.layer02,
        color: theme.color.textPrimary,
        fontFamily: theme.fontFamily.sans,
        fontSize: "12px",
        lineHeight: "16px",
        padding: theme.spacing.s03,
        borderRadius: "0",
      },
    };
  };

  return (
    <Container onMouseDown={handleMouseDown}>
      <DeckGL
        ref={deckRef}
        viewState={viewState}
        controller={true}
        layers={layers}
        getTooltip={getTooltip}
        onViewStateChange={({ viewState, interactionState }) => {
          setViewState(viewState as MapViewState);
          // Only the user's own moves count, not the chat's fly-to.
          const { isDragging, isPanning, isZooming, isRotating } = interactionState ?? {};
          if (isDragging || isPanning || isZooming || isRotating) {
            const s = useSensorValueStore.getState();
            if (s.lastQuery && !s.viewChanged) s.setViewChanged(true);
          }
        }}
        onAfterRender={() => {
          // DeckGL 렌더링 후 viewport 정보 업데이트
          if (deckRef.current && deckRef.current.deck) {
            const viewport = deckRef.current.deck.getViewports()[0];
            if (viewport) {
              setViewport(viewport);
            }
          }
        }}
      >
        <Map
          ref={mapRef}
          onLoad={handleMapLoad}
          mapboxAccessToken={import.meta.env.VITE_MAPBOX_TOKEN}
          mapStyle={MAP_STYLE}
        />
      </DeckGL>
      <ChartToggleButton
        $active={isChartPaneOpen}
        aria-pressed={isChartPaneOpen}
        onClick={toggleChartPane}
      >
        {isChartPaneOpen ? "그래프 닫기" : "그래프 열기"}
      </ChartToggleButton>
      {(viewChanged && lastQuery) || recomputing || notice ? (
        <RecomputeBar>
          {((viewChanged && lastQuery) || recomputing) && (
            <RecomputeButton onClick={handleRecompute} disabled={recomputing}>
              {recomputing ? "계산 중…" : "이 화면에서 다시 계산"}
            </RecomputeButton>
          )}
          {notice && <Notice role="status">{notice}</Notice>}
        </RecomputeBar>
      ) : null}
      <Legend />

    </Container>
  );
};

export default Viz;
