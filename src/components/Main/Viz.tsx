import styled from "styled-components";
import { useCallback, useEffect, useRef } from "react";

import DeckGL from "@deck.gl/react";
import { GeoJsonLayer, MapViewState } from "deck.gl";
import { useMapStore, useUIStore } from "../../store";
import Map, { MapRef } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";

// types
import { FeatureCollection } from "geojson";

// datasets
import seoulBoundary from "../../utils/data/seoul_simplified.json";

const Container = styled.div`
  position: sticky;
  flex: 1;
  min-width: 0;
  height: 100vh;
  top: 0;
  right: 0;

  // prevent overscroll-wheel drags from bubbling to the page
  overscroll-behavior: contain;

  @media (max-width: 960px) {
    position: relative;
    flex: none;
    width: 100%;
  }
`;

const ChartToggleButton = styled.button<{ $active: boolean }>`
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 10;
  padding: 8px 14px;
  border: 1px solid ${({ $active }) => ($active ? "#2979ff" : "#444")};
  border-radius: 20px;
  background: ${({ $active }) => ($active ? "#2979ff" : "rgba(0, 0, 0, 0.7)")};
  color: #fff;
  font-size: 14px;
  cursor: pointer;

  &:hover {
    border-color: #2979ff;
  }
`;

const Viz: React.FC = () => {
  const deckRef = useRef<any>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // 0 = left, 1 = middle, 2 = right
    if (e.button === 1) {
      e.preventDefault();
    }
  }, []);

  const { viewState, setViewState, setViewport } = useMapStore();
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

  const SeoulGeoJsonLayer = new GeoJsonLayer({
    id: "seoul-geojson",
    data: seoulBoundary as FeatureCollection,
    pickable: true,
    getLineColor: [255, 255, 255],
    getLineWidth: 100,
    filled: false,
  });

  const MAP_STYLE =
    "https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json";

  const layers = [SeoulGeoJsonLayer];

  return (
    <Container onMouseDown={handleMouseDown}>
      <DeckGL
        ref={deckRef}
        viewState={viewState}
        controller={true}
        layers={layers}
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
    </Container>
  );
};

export default Viz;
