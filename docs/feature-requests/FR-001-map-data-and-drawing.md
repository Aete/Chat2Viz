# FR-001: Map Data Display, Map Drawing, and LLM Change

> **Note (2026-12-12):** This English draft is not updated. The decisions and
> later changes (value heatmap, adjustable color range, data coverage filter,
> drawn shapes do not filter, Vercel) are in
> [`FR-001-map-data-and-drawing.ko.md`](FR-001-map-data-and-drawing.ko.md).

- Status: DRAFT (for review by the project owner)
- Date: 2026-12-04
- Language: ASD-STE100 (Simplified Technical English)
- Scope: Web application "Chat2Viz" (DataTerrain)

> Note to the reviewer: Each item with **[DECIDE]** needs your decision.
> Delete the options that you do not want. Then return this document.

---

## 1. Purpose

This document gives the requirements for four changes:

1. Show the correct sensor data on the map.
2. Show the values on the map with an honest color scale.
3. Let the user or the LLM draw shapes on the map.
4. Replace the OpenAI model with the Claude model.

---

## 2. Current Condition (Test Results)

We did a test on 2026-12-04. The test used the area of Gangnam-gu and the date 2023-08-01.

### 2.1 The heatmap does not show data

The RPC `environment_avg_by_sensors` sends rows with two fields: `sensor_serial` and `avg_value`.
The heatmap store reads the fields `serial` and `temperature_avg`.
These names are not the same. Thus the store finds no values, and the map shows no heatmap.
This error occurs for all queries.

### 2.2 The data contains values that are not valid

The test query sent 138 rows. 19 rows had the value -40. Some rows had the value 0.
A temperature of -40 °C or 0 °C on 2023-08-01 is not possible. These values are sensor error codes.
The application does not remove these values.

### 2.3 Long date ranges cause a time-out

A query for one day is satisfactory. A query for one month or one year stops with the error "statement timeout".

### 2.4 The heatmap shows sensor density, not values

The `HeatmapLayer` adds the weights of points that are near each other.
Thus an area with many sensors looks hot, also when the temperature is low.
The application also scales the values from 0 to 1 in the visible area only.
Thus the same temperature can have a different color in a different area.

### 2.5 The LLM integration is not stable

- The OpenAI account has no credits. The API sends the error 429.
- The application sends the history of the chat to the model. The assistant messages in the history are display text, not JSON. This can cause the model to send text that is not JSON.
- The application does not request a JSON output format.
- The application waits a fixed time of 2500 ms after the map moves. If the user moves the map during this time, the application uses the incorrect area.

---

## 3. Requirements

### 3.1 REQ-DATA: Correct sensor data

| ID | Requirement |
|---|---|
| REQ-DATA-01 | The application must read the fields `sensor_serial` and `avg_value` from the RPC result. |
| REQ-DATA-02 | The application must remove values that are not valid before it shows them. |
| REQ-DATA-03 | The limits for valid values must be in one configuration file. **[DECIDE]** Use these limits: temperature -30 °C to 45 °C, humidity 0 % to 100 %, noise 20 dB to 130 dB. |
| REQ-DATA-04 | The application must tell the user how many sensors it removed. |
| REQ-DATA-05 | A query for a long date range must not stop with a time-out. **[DECIDE]** Select one option: (A) Use the yearly median data from `pipeline/sample/environment_2023_yearly_median.csv` in a new table. (B) Add pre-calculated monthly and daily tables in Supabase. (C) Limit the date range to 7 days and tell the user. |

### 3.2 REQ-VIS: Honest value display

| ID | Requirement |
|---|---|
| REQ-VIS-01 | The map must show the value of each sensor, not the density of sensors. **[DECIDE]** Select one option: (A) A colored circle at each sensor. (B) A hexagon grid with the mean value in each cell. (C) Areas of the city districts (gu or dong) with the mean value. |
| REQ-VIS-02 | The color scale must use fixed limits for each data type. The color for a value must be the same in all areas. |
| REQ-VIS-03 | The map must show a legend. The legend must show the data type, the unit, the minimum value, and the maximum value. |
| REQ-VIS-04 | When the user puts the pointer on a sensor or a cell, the map must show a tooltip. The tooltip must show the value, the unit, and the date range. |
| REQ-VIS-05 | The colors must follow the `dataviz` skill rules and the tokens in `DESIGN.md`. |

### 3.3 REQ-DRAW: Draw on the map

**[DECIDE]** Select one or more of these modes:

- **Mode A: The user draws.** The user draws a polygon or a circle with the mouse. The application uses this shape as the query area. The shape replaces the visible area of the screen.
- **Mode B: The LLM draws.** The user asks for a shape in the chat. Example: "Show a circle of 1 km around Gangnam Station." The LLM sends the shape in its JSON. The application draws the shape on the map.

| ID | Requirement | Mode |
|---|---|---|
| REQ-DRAW-01 | The user must be able to draw a polygon on the map. | A |
| REQ-DRAW-02 | The user must be able to draw a circle with a center and a radius. | A |
| REQ-DRAW-03 | The user must be able to delete a shape. | A |
| REQ-DRAW-04 | The application must use the selected shape as the query area for the sensors. | A, B |
| REQ-DRAW-05 | The LLM output must have a field `draw`. This field contains a list of shapes (point, line, circle, polygon) and a label for each shape. | B |
| REQ-DRAW-06 | The application must draw all shapes with the tokens in `DESIGN.md`. The shape line must be 2 px. The fill must be transparent or 16 % opacity. | A, B |
| REQ-DRAW-07 | The application must keep the shapes in one store, for example `drawStore`. The `Viz` component must read this store. | A, B |

### 3.4 REQ-LLM: Change to Claude

| ID | Requirement |
|---|---|
| REQ-LLM-01 | The application must use the Claude API with the official SDK `@anthropic-ai/sdk`. The application must not use the OpenAI SDK. |
| REQ-LLM-02 | The model must be `claude-opus-5-5`. |
| REQ-LLM-03 | The request must use structured outputs (`output_config.format` with a JSON schema). The schema must have the fields `mapView`, `dateQuery`, `sensorQuery`, and `draw`. |
| REQ-LLM-04 | The request must not send `temperature`. This model does not accept it. |
| REQ-LLM-05 | The request must set the effort level. **[DECIDE]** Select `low` (faster, less cost) or `medium` (the default of this model). |
| REQ-LLM-06 | The request must use the server-side fallback (`fallbacks: "default"`). Thus another model can answer if the first model refuses the request. |
| REQ-LLM-07 | The chat history that the application sends to the model must contain the JSON outputs of the model, not the display text. |
| REQ-LLM-08 | The API key must not be in the browser. **[DECIDE]** Select one option: (A) Use a Netlify Function as a proxy. The key stays on the server. (B) Keep the key in the browser for the demo only (`dangerouslyAllowBrowser`). Anyone can then see the key. |
| REQ-LLM-09 | The application must show a clear error message in the chat when the API sends an error (for example 401, 429, or 529). |

### 3.5 REQ-FLOW: Stable sequence

| ID | Requirement |
|---|---|
| REQ-FLOW-01 | The application must start the sensor query when the map movement is complete. It must not use a fixed time. |
| REQ-FLOW-02 | When the user sends a new message, the application must cancel the previous query. |
| REQ-FLOW-03 | If the LLM output does not contain a location, the application must use the current area or the drawn shape. |

---

## 4. Items Not in Scope

- Mobile layout.
- The `Terrain/` module (THREE.js).
- The `Panel/` component and the Recoil state.
- A new design system. The application continues to use Carbon (see `DESIGN.md`).

---

## 5. Acceptance Criteria

| ID | Test | Expected result |
|---|---|---|
| AC-01 | Ask: "강남구 2023년 8월 1일 온도 보여줘". | The map moves to Gangnam-gu. The map shows sensor values and a legend. |
| AC-02 | Look at the data for AC-01. | The map does not show the values -40 or 0. The chat tells the number of removed sensors. |
| AC-03 | Ask for the same date in two different districts. | The same temperature has the same color in the two districts. |
| AC-04 | Ask for one month of data. | The application does not stop with a time-out. |
| AC-05 | Draw a polygon (Mode A) or ask for a circle (Mode B). | The map shows the shape. The query uses only the sensors in the shape. |
| AC-06 | Send three messages quickly. | The map shows only the result of the last message. |
| AC-07 | Look at the network requests in the browser. | **[DECIDE]** If REQ-LLM-08 option A: the browser does not send the API key. |
| AC-08 | Run `npm run build`. | The build is satisfactory with no TypeScript errors. |

---

## 6. Open Questions

1. Do you want the history of the chat to stay after a page reload?
2. Do you want to compare two data types (for example temperature and noise) at the same time?
3. Do you want to export the drawn shapes (for example as GeoJSON)?
