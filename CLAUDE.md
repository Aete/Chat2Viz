# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**DataTerrain (Chat2Viz)** — An LLM-powered interface for exploring Seoul's urban environmental sensor data. Users chat with Claude (Opus 5.5) to navigate an interactive map (DeckGL + Mapbox) and visualize S-DoT sensor data (temperature, humidity, noise) fetched from Supabase.

Live demo: https://chat2viz-seoul.vercel.app/ (Vercel project `chat2viz-seoul`, functions in `icn1`; pushes to `main` deploy to production)

## Commands

- `npm run dev` — Start Vite dev server
- `npm run build` — TypeScript check + Vite build (`tsc && vite build`)
- `npm run preview` — Preview production build

No test framework or linter is configured. TypeScript strict mode (`noUnusedLocals`, `noUnusedParameters`) serves as the primary code quality check.

## Architecture

### Data Flow

```
User chat input → POST /api/claude (server/claudeCommand.ts; Vercel Function in prod,
                  Vite middleware in dev) → Claude claude-opus-5-5, structured JSON output
  → applyMapView() starts flyTo; bounds come from the target view (no fixed delay)
  → runSensorQuery() (src/utils/sensorQuery.ts): every sensor in the screen area;
    drawStore shapes are only drawn, they do not filter
  → fetchEnvironmentAvgBySensors() → Supabase RPC sensor_avg_by_period, 500 sensors
    per call (PostgREST returns at most 1000 rows); falls back to
    environment_avg_by_sensors if the new RPC is not deployed
  → buildSensorValues() drops sensors with coverage < MIN_COVERAGE (0.75, share of
    days in the range with data; hours under a day) and values outside
    src/config/sensorRanges.json
  → Viz draws a deck.gl HeatmapLayer (aggregation MEAN, not density) + small
    dots per sensor with tooltip + Legend (min/max editable, default = fixed range)
```

Moving the map by hand does not requery: a "이 화면에서 다시 계산" button
reruns the last query (`lastQuery` in `sensorValueStore`) for the current view.
HeatmapLayer is used as is, with its default colors (YlOrRd; the legend uses
`heatmapGradient()`). Its shader (9.1.11 and 9.4.2, unlike its docs) colors
`[0, colorDomain[1]]` and drops weights <= 0, so values go in as their 0..1
position in the domain. Accepted: in MEAN mode it divides by the kernel sum
only where that sum is above 1, so the glow at the edge shows a lower value.
Radius 3 km on the ground (Gaussian sigma ~0.17 of it), at most 300 px (the
documented 100 px max is only checked in debug mode). Color range: 5–95 % of
the values by default (`domainMode` in `sensorValueStore`); sensor dots only
from zoom 13.

A new chat message aborts the previous request (AbortController). Assistant turns
keep the raw JSON command in `raw`; that JSON, not the display text, is sent back as history.
Requirements and decisions: `docs/feature-requests/FR-001-map-data-and-drawing.ko.md`.

### State Management (Hybrid)

- **Zustand** (`src/store/`): Map viewport state (`mapStore`), sensor list/filtering and the RPC call (`sensorStore`), per-sensor values on the map (`sensorValueStore`), area-of-interest shapes (`drawStore`)
- **Recoil** (`src/atoms/`): Layer visualization state (color/height column selections for DeckGL layers)

### Key Modules

- `server/claudeCommand.ts` — Claude call (`@anthropic-ai/sdk`, server only): system prompt, JSON schema (`reply`, `mapView`, `dateQuery`, `sensorQuery`, `drawAction`, `draw`), effort `low`, server-side fallback, Korean error messages. Keep the schema in step with `src/types/command.ts`
- `api/claude.ts` — Vercel Function at `/api/claude` (`vercel.json`, maxDuration 60 s); `vite.config.ts` serves the same handler in dev. Relative imports reachable from `api/` need a `.js` extension: Vercel runs them as native ESM (`"type": "module"`). `netlify/functions/claude.ts` is legacy, to be removed
- `src/utils/claude.ts` — browser `requestCommand()`: `fetch("/api/claude")`, no key
- `src/config/sensorRanges.json` — valid value limits and fixed color-scale limits; also read by the pipeline
- `pipeline/build_environment_tables.py` — rebuilds hourly/daily/monthly tables (restores AM/PM from row order); SQL in `supabase/migrations/`
- `src/utils/supabase.ts` — Supabase client; main RPC is `environment_avg_by_sensors()`
- `src/utils/mapCommands.ts` — `applyMapView()` (flyTo) and `boundsAfterMove()` (bounds of the target view)
- `src/utils/helper.ts` — D3 scales (color via YlOrRd, height) and Seoul Mercator projection
- `src/Terrain/` — THREE.js mesh generation and custom DeckGL layer (experimental)
- `pipeline/` — Python/Jupyter notebooks for data preprocessing (sensor metadata, hex grids, environment data)

### Contour test view (`/contour`)

No router: `App.tsx` reads `location.pathname`; `/contour` renders the same
app with `Viz mode="contour"` (vercel.json rewrites it to index.html). After
code137-5/urban-flow: values are IDW-interpolated (ε 800 m) onto a ~150 m grid
in the browser, cells over 1.5 km from any sensor stay empty, and `d3.contours`
cuts filled bands at `d3.ticks` over the color domain (`src/utils/contourField.ts`).
urban-flow itself preprocesses offline and draws a 3D contour terrain with a
custom shader; that part is not ported.

### Component Layout

App renders Landing (welcome screen) and Dashboard side-by-side (no router). Dashboard splits into Chat (left, 400px) and Viz (right, sticky DeckGL map with GeoJsonLayer for Seoul boundary).

### Core Types (`src/types/index.ts`)

- `SDotData` — Sensor readings (temp_celsius, humidity, defacto_pop, lat/lon)
- `PointData` — Visualization data (heightData, colorData, lat/lon)
- `Column` enum — Maps to database column names; used for layer configuration
- `MapCommand` — Structured map animation payload from the LLM

## Environment Variables

Requires `.env` (`VITE_`-prefixed keys are exposed to the browser):

- `ANTHROPIC_API_KEY` — Claude API key, server only (no `VITE_` prefix, never in the bundle). Locally read by `vite.config.ts`; in production it is set in the Vercel project's environment variables, together with the three `VITE_` keys below
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_KEY` — Supabase anonymous key
- `VITE_MAPBOX_TOKEN` — Mapbox public token (`pk.*`) for the base map; keep it out of the source (GitHub push protection blocks it)

## Tech Stack

React 18 + TypeScript + Vite, styled-components for CSS-in-JS, DeckGL/Mapbox/Three.js for visualization, Zustand + Recoil for state, Anthropic SDK for chat, Supabase for data persistence. Deployed on Vercel.
