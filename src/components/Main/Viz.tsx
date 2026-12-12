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
import useSensorValueStore, {
  resolveDomain,
  type SensorValue,
} from "../../store/sensorValueStore";
import useDrawStore from "../../store/drawStore";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import { domainPosition, heatmapColorAt, hexToRgb } from "../../utils/colorScale";
import { buildContours } from "../../utils/contourField";
import { shapeToRing } from "../../utils/geo";
import { boundsAfterMove } from "../../utils/mapCommands";
import { runSensorQuery } from "../../utils/sensorQuery";
import type { DrawShape } from "../../types/command";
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

// Links between the heatmap ("/") and the contour test view ("/contour").
// Plain links: each view is its own page load.
const ModeSwitch = styled.nav`
  position: absolute;
  top: ${({ theme }) => theme.spacing.s05};
  left: ${({ theme }) => theme.spacing.s05};
  z-index: 10;
  display: flex;
  border: 1px solid ${({ theme }) => theme.color.borderSubtle01};
`;

const ModeLink = styled.a<{ $active: boolean }>`
  display: flex;
  align-items: center;
  height: ${({ theme }) => theme.layout.controlHeightMd};
  padding: 0 ${({ theme }) => theme.spacing.s05};
  background-color: ${({ theme, $active }) =>
    $active ? theme.color.buttonPrimary : theme.color.layer01};
  color: ${({ theme }) => theme.color.textPrimary};
  font-family: ${({ theme }) => theme.fontFamily.sans};
  ${({ theme }) => theme.type.bodyCompact01}
  text-decoration: none;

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
// The docs give 100 px as the maximum (checked only in deck.gl debug mode).
// Above it the radius still works; it is drawn as a GPU point sprite, so it
// is kept well under common point-size limits. With 100 px the heatmap broke
// into separate circles from about zoom 14.
const MAX_RADIUS_PX = 300;

// Smallest weight: MEAN drops weights <= 0, so values at the bottom of the
// range are passed just above zero.
const MIN_WEIGHT = 0.001;
// Below this zoom the sensor dots are hidden: hundreds of dots over the
// heatmap read as texture, not data.
const SENSOR_DOTS_MIN_ZOOM = 13;

const metersPerPixel = (zoom: number, latitude: number) =>
  (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// "/" draws the heatmap; "/contour" draws isotherm bands (test view).
export type VizMode = "heatmap" | "contour";

const Viz: React.FC<{ mode?: VizMode }> = ({ mode = "heatmap" }) => {
  const deckRef = useRef<any>(null);
  const theme = useTheme();

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // 0 = left, 1 = middle, 2 = right
    if (e.button === 1) {
      e.preventDefault();
    }
  }, []);

  const { viewState, setViewState, setViewport } = useMapStore();
  const valueState = useSensorValueStore();
  const { points, sensorType, period, lastQuery, viewChanged } = valueState;
  const domain = useMemo(
    () => resolveDomain(valueState),
    [points, sensorType, valueState.domainMode, valueState.customDomain]
  );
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

  // deck.gl HeatmapLayer, MEAN aggregation (an average, not sensor density),
  // used as is. Its shader colors [0, colorDomain[1]] (not [min, max] as
  // documented) and drops weights <= 0, so each value goes in as its position
  // in the domain (0..1). Known: MEAN divides by the kernel sum only where it
  // is above 1, so the edge around sensors shows a lower value. The colors
  // are the layer's default (YlOrRd); the legend shows the same.
  const heatmapLayer =
    mode === "heatmap" && hasValues && sensorType && domain
      ? new HeatmapLayer<SensorValue>({
          id: "sensor-heatmap",
          data: points,
          getPosition: (d) => [d.lon, d.lat],
          getWeight: (d) => Math.max(MIN_WEIGHT, domainPosition(d.value, domain)),
          aggregation: "MEAN",
          colorDomain: [MIN_WEIGHT, 1],
          radiusPixels: Math.min(
            MAX_RADIUS_PX,
            Math.max(8, HEATMAP_RADIUS_M / metersPerPixel(viewState.zoom, viewState.latitude))
          ),
          opacity: 0.8,
          updateTriggers: { getWeight: [domain[0], domain[1]] },
        })
      : null;

  // /contour: filled isotherm bands (see utils/contourField.ts). Each band is
  // "value >= its level", drawn low to high, colored at the middle of the band.
  const contourBands = useMemo(
    () => (mode === "contour" && domain ? buildContours(points, domain) : []),
    [mode, points, domain?.[0], domain?.[1]]
  );
  const contourLayer =
    mode === "contour" && contourBands.length && domain
      ? new GeoJsonLayer({
          id: "sensor-contours",
          data: contourBands.map((band, i) => {
            const next = contourBands[i + 1]?.t ?? 1;
            return { ...band.feature, properties: { ...band.feature.properties, tMid: (band.t + next) / 2 } };
          }),
          filled: true,
          stroked: true,
          getFillColor: (f: any) => [...heatmapColorAt(f.properties.tMid), 240],
          getLineColor: [...hexToRgb(theme.color.background), 140],
          lineWidthUnits: "pixels",
          getLineWidth: 1,
        })
      : null;

  // Sensor locations, only when zoomed in: plain faint dots that do not
  // compete with the heatmap colors. They carry the tooltip (value, period).
  const sensorLayer =
    hasValues && viewState.zoom >= SENSOR_DOTS_MIN_ZOOM
      ? new ScatterplotLayer<SensorValue>({
          id: "sensor-values",
          data: points,
          pickable: true,
          getPosition: (d) => [d.lon, d.lat],
          getFillColor: [...hexToRgb(theme.color.textPrimary), 150],
          radiusUnits: "pixels",
          getRadius: 2.5,
          stroked: false,
        })
      : null;

  const layers = [
    seoulLayer,
    heatmapLayer,
    contourLayer,
    drawLayer,
    sensorLayer,
    drawLabelLayer,
  ].filter(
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
      <ModeSwitch aria-label="지도 표현 방식">
        <ModeLink href="/" $active={mode === "heatmap"} aria-current={mode === "heatmap" ? "page" : undefined}>
          히트맵
        </ModeLink>
        <ModeLink href="/contour" $active={mode === "contour"} aria-current={mode === "contour" ? "page" : undefined}>
          등온선
        </ModeLink>
      </ModeSwitch>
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
