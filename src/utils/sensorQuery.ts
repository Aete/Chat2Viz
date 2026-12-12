// Queries the average value of every sensor inside a screen area and puts
// the result on the map. Used by the chat (after the map moves) and by the
// recompute button (for the current view).
import { SENSOR_RANGES } from "../config/sensorRanges";
import useSensorStore from "../store/sensorStore";
import useSensorValueStore, {
  buildSensorValues,
  type SensorQuery,
} from "../store/sensorValueStore";
import { isInsideBounds, type Bounds } from "./geo";

// 을/를 by the last syllable's final consonant (온도를, 소음을).
const withObjectParticle = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? "을" : "를"}`;
};

// A sensor must have data for at least this share of the asked range (days,
// or hours for ranges under a day), or its average leans toward the part it
// reported. 75% is the usual minimum data completeness for a valid mean
// (US EPA). For 2023 it keeps 886 of 1116 sensors for the year; no sensor
// has all 365 days, so 100% would keep none.
export const MIN_COVERAGE = 0.75;

// Only one query runs at a time: a newer one (chat or button) cancels it.
let current: AbortController | null = null;

// Returns the result text, or null if a newer query or `signal` cancelled it.
export async function runSensorQuery(
  query: SensorQuery,
  bounds: Bounds,
  signal?: AbortSignal
): Promise<string | null> {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  const forward = () => controller.abort();
  signal?.addEventListener("abort", forward);

  const valueStore = useSensorValueStore.getState();
  valueStore.startQuery(query);

  try {
    // All sensors on screen; drawn shapes only mark places, they do not filter.
    const { sensors, fetchEnvironmentAvgBySensors, setFilteredSensors } =
      useSensorStore.getState();
    const inArea = sensors.filter((s) => isInsideBounds(s, bounds));
    setFilteredSensors(bounds);
    if (inArea.length === 0) return "화면 영역 안에 센서가 없습니다.";

    const rows = await fetchEnvironmentAvgBySensors(
      inArea.map((s) => s.serial),
      query.start,
      query.end,
      query.type,
      controller.signal
    );
    if (controller.signal.aborted) return null;
    if (!rows) return "데이터를 불러오지 못했습니다. 기간이 길면 시간이 초과될 수 있습니다.";

    const { points, removed, incomplete } = buildSensorValues(
      rows,
      inArea,
      query.type,
      MIN_COVERAGE
    );
    const incompleteText = incomplete
      ? `기간 중 데이터가 ${MIN_COVERAGE * 100}% 미만인 센서 ${incomplete}개는 제외했습니다.`
      : "";
    if (points.length === 0) {
      valueStore.clear();
      if (incomplete && !removed) {
        return `표시할 값이 없습니다. ${incompleteText}`;
      }
      return removed
        ? `표시할 값이 없습니다. 센서 ${removed}개의 값이 모두 유효 범위를 벗어났습니다.`
        : "이 기간에는 데이터가 없습니다.";
    }

    valueStore.setValues(points, query.type, query.period);
    const { label } = SENSOR_RANGES[query.type];
    const notes = [
      incompleteText,
      removed ? `오류 값으로 보이는 센서 ${removed}개는 제외했습니다.` : "",
    ].filter(Boolean);
    return [
      `화면 영역의 센서 ${points.length}개에서 평균 ${withObjectParticle(label)} 표시했습니다.`,
      ...notes,
    ].join("\n");
  } finally {
    signal?.removeEventListener("abort", forward);
    if (current === controller) {
      current = null;
      useSensorValueStore.getState().setQuerying(false);
    }
  }
}
