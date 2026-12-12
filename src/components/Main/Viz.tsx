import styled, { useTheme } from "styled-components";
import { useCallback, useMemo, useRef } from "react";

import DeckGL from "@deck.gl/react";
import {
  GeoJsonLayer,
  MapViewState,
  PickingInfo,
  ScatterplotLayer,
  TextLayer,
} from "deck.gl";
import { useMapStore } from "../../store/mapStore";
import useSensorValueStore, { type SensorValue } from "../../store/sensorValueStore";
import useDrawStore from "../../store/drawStore";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import { colorFor, hexToRgb } from "../../utils/colorScale";
import { shapeToRing } from "../../utils/geo";
import type { DrawShape } from "../../types/command";
import Legend from "./Legend";
import Map from "react-map-gl/mapbox";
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
    width: 100%;
    height: 100vh;
  }
`;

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
  const { points, sensorType, period } = useSensorValueStore();
  const shapes = useDrawStore((s) => s.shapes);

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

  // REQ-VIS-01 (A): one colored circle per sensor, fixed scale.
  const sensorLayer =
    sensorType && points.length
      ? new ScatterplotLayer<SensorValue>({
          id: "sensor-values",
          data: points,
          pickable: true,
          getPosition: (d) => [d.lon, d.lat],
          getFillColor: (d) => colorFor(sensorType, d.value),
          radiusUnits: "pixels",
          getRadius: 7,
          stroked: true,
          getLineColor: hexToRgb(theme.color.background),
          lineWidthUnits: "pixels",
          getLineWidth: 1,
          updateTriggers: { getFillColor: [sensorType] },
        })
      : null;

  const layers = [seoulLayer, drawLayer, sensorLayer, drawLabelLayer].filter(Boolean);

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
        onViewStateChange={({ viewState }) => {
          setViewState(viewState as MapViewState);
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
          mapboxAccessToken={import.meta.env.VITE_MAPBOX_TOKEN}
          mapStyle={MAP_STYLE}
        />
      </DeckGL>
      <Legend />
    </Container>
  );
};

export default Viz;
