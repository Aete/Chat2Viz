// Server-side Claude call (REQ-LLM-08). Runs in the Vercel Function
// (api/claude.ts) and in the Vite dev server (vite.config.ts).
// The API key never reaches the browser.
import Anthropic from "@anthropic-ai/sdk";
import type { ChatTurn, Command, CommandResult } from "../src/types/command";

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 20;
const MAX_CHARS = 4000;

const SYSTEM_PROMPT = `
You turn chat messages into commands for a map app that shows Seoul S-DoT sensor data
(temperature, humidity, noise) for the year 2023. The user writes in Korean.

Fields:
- reply: one short Korean sentence that says what the app will do (for example "강남구로 이동해 8월 1일 온도를 보여드릴게요."). Do not invent sensor values; the app adds the results.
  If information is missing, ask for it here (for example which data or which date).
- mapView: where to move the map, or null if the user names no place.
  center = the place's center, zoom = 15 for a station or street, 13-14 for a dong or gu, 11 for all of Seoul. placeName = the Korean name.
- dateQuery: the time range, or null if the user gives no time.
  Always use the year 2023. Format "YYYY-MM-DD HH:mm". startDateTime is inclusive, endDateTime is exclusive.
  One hour → hourly (end = start + 1 hour). One day → daily (00:00 to next day 00:00). A week → weekly. A month → monthly. A year → yearly.
  Time words: 오전 → 09:00, 오후 → 14:00, 저녁 → 18:00, 밤 → 22:00, unless the user gives an exact time.
- sensorQuery: which data, or null. 온도 → temperature, 습도 → humidity, 소음 → noise.
- drawAction and draw: shapes that mark an area of interest on the map. They are only shown; the app always queries every sensor on screen.
  Draw only when the user asks for an area such as "반경 1km", "이 구역", "한강변을 따라".
  "replace" = the shapes in draw replace the old shapes. "clear" = the user asks to remove the shapes (draw = []). "keep" = do not change the shapes (draw = []).
  circle: center and radiusMeters, points = []. polygon: at least 3 points in order, center = rough centroid, radiusMeters = 0.
  label: a short Korean label, for example "강남역 1km".
  When you draw, also set mapView so the shape fits on the screen.

Earlier assistant turns in the conversation are your own earlier commands as JSON. Use them as context:
if the user changes only one thing ("습도로 바꿔줘", "다음 날은?"), keep the other fields from the previous command.
`.trim();

const LAT_LON = {
  type: "object",
  properties: { lat: { type: "number" }, lon: { type: "number" } },
  required: ["lat", "lon"],
  additionalProperties: false,
} as const;

// REQ-LLM-03. All fields are required; "no value" is null, so the model always
// returns the same shape. Unions: 3 (limit 16). Optional params: 0 (limit 24).
const COMMAND_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    mapView: {
      anyOf: [
        {
          type: "object",
          properties: {
            center: LAT_LON,
            zoom: { type: "number" },
            placeName: { type: "string" },
          },
          required: ["center", "zoom", "placeName"],
          additionalProperties: false,
        },
        { type: "null" },
      ],
    },
    dateQuery: {
      anyOf: [
        {
          type: "object",
          properties: {
            unit: { type: "string", enum: ["yearly", "monthly", "weekly", "daily", "hourly"] },
            startDateTime: { type: "string" },
            endDateTime: { type: "string" },
          },
          required: ["unit", "startDateTime", "endDateTime"],
          additionalProperties: false,
        },
        { type: "null" },
      ],
    },
    sensorQuery: {
      anyOf: [
        {
          type: "object",
          properties: {
            value: { type: "string", enum: ["temperature", "humidity", "noise"] },
          },
          required: ["value"],
          additionalProperties: false,
        },
        { type: "null" },
      ],
    },
    drawAction: { type: "string", enum: ["keep", "replace", "clear"] },
    draw: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["circle", "polygon"] },
          label: { type: "string" },
          center: LAT_LON,
          radiusMeters: { type: "number" },
          points: { type: "array", items: LAT_LON },
        },
        required: ["type", "label", "center", "radiusMeters", "points"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "mapView", "dateQuery", "sensorQuery", "drawAction", "draw"],
  additionalProperties: false,
} as const;

interface HandlerResult {
  status: number;
  body: CommandResult;
}

const fail = (status: number, message: string): HandlerResult => ({
  status,
  body: { ok: false, message },
});

function parseTurns(rawBody: string): ChatTurn[] | null {
  try {
    const body = JSON.parse(rawBody);
    const messages: unknown = body?.messages;
    if (!Array.isArray(messages) || messages.length === 0) return null;
    const turns = messages.slice(-MAX_TURNS).map((m) => {
      if (
        (m?.role !== "user" && m?.role !== "assistant") ||
        typeof m?.content !== "string"
      ) {
        throw new Error("bad turn");
      }
      return { role: m.role, content: m.content.slice(0, MAX_CHARS) } as ChatTurn;
    });
    // The API needs the first turn to be the user's.
    while (turns.length && turns[0].role !== "user") turns.shift();
    return turns.length ? turns : null;
  } catch {
    return null;
  }
}

// REQ-LLM-09: one clear Korean message per failure type.
function errorResult(error: unknown): HandlerResult {
  if (error instanceof Anthropic.AuthenticationError) {
    return fail(502, "서버의 Claude API 키가 올바르지 않습니다. 관리자에게 알려 주세요.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return fail(429, "요청이 많습니다. 잠시 후 다시 시도해 주세요.");
  }
  if (error instanceof Anthropic.APIError) {
    if (error.status === 529) {
      return fail(503, "Claude 서버가 혼잡합니다. 잠시 후 다시 시도해 주세요.");
    }
    if (error.status && error.status >= 500) {
      return fail(502, "Claude 서버에 일시적인 문제가 있습니다. 다시 시도해 주세요.");
    }
    return fail(502, `Claude API 오류(${error.status ?? "알 수 없음"})가 발생했습니다.`);
  }
  return fail(500, "Claude를 호출하지 못했습니다. 네트워크를 확인해 주세요.");
}

export async function handleClaudeRequest(
  rawBody: string,
  apiKey: string | undefined
): Promise<HandlerResult> {
  if (!apiKey) {
    return fail(500, "서버에 ANTHROPIC_API_KEY가 설정되지 않았습니다.");
  }
  const messages = parseTurns(rawBody);
  if (!messages) return fail(400, "잘못된 요청입니다.");

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      messages,
      output_config: {
        effort: "low", // REQ-LLM-05
        format: { type: "json_schema", schema: COMMAND_SCHEMA },
      },
      // REQ-LLM-06: if the model declines, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (response.stop_reason === "refusal") {
      return fail(200, "이 요청은 처리할 수 없습니다. 다르게 질문해 주세요.");
    }
    if (response.stop_reason === "max_tokens") {
      return fail(502, "응답이 너무 길어 중간에 끊겼습니다. 질문을 나눠서 보내 주세요.");
    }

    // Thinking blocks come first; the JSON is in the text block.
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const command = JSON.parse(text) as Command;
    return { status: 200, body: { ok: true, command } };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return fail(502, "Claude 응답을 해석하지 못했습니다. 다시 시도해 주세요.");
    }
    console.error("Claude request failed:", error);
    return errorResult(error);
  }
}
