import styled from "styled-components";
import ChatInput from "./ChatInput";
import RowUser from "./RowUser";
import RowAI from "./RowAI";
import { useEffect, useRef, useState } from "react";
import { requestCommand } from "../../utils/claude";
import { applyMapView, boundsAfterMove, type TargetView } from "../../utils/mapCommands";
import { isInsideBounds, isInsideShape } from "../../utils/geo";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import useSensorStore from "../../store/sensorStore";
import useDrawStore from "../../store/drawStore";
import useSensorValueStore, { buildSensorValues } from "../../store/sensorValueStore";
import type { ChatTurn, Command, DrawShape } from "../../types/command";

const ChatContainer = styled.aside`
  flex: none;
  width: ${({ theme }) => theme.layout.chatWidth};
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: ${({ theme }) => theme.color.background};
  border-right: 1px solid ${({ theme }) => theme.color.borderSubtle01};

  @media (max-width: 960px) {
    width: 100%;
    height: 60vh;
    border-right: none;
  }
`;

const ChatHeader = styled.header`
  flex: none;
  padding: ${({ theme }) => `${theme.spacing.s05} ${theme.spacing.s05}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.borderSubtle01};

  h2 {
    ${({ theme }) => theme.type.headingCompact01}
    color: ${({ theme }) => theme.color.textPrimary};
  }

  p {
    ${({ theme }) => theme.type.helperText01}
    color: ${({ theme }) => theme.color.textHelper};
    margin-top: ${({ theme }) => theme.spacing.s02};
  }
`;

const ChatLog = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: ${({ theme }) => theme.spacing.s05};

  /* keep messages anchored to the bottom when the log is short */
  & > :first-child {
    margin-top: auto;
  }
`;

const ChatFooter = styled.div`
  flex: none;
  padding: ${({ theme }) => theme.spacing.s05};
  border-top: 1px solid ${({ theme }) => theme.color.borderSubtle01};
`;

export interface Chat {
  role: "user" | "assistant";
  content: string; // text shown in the chat
  raw?: string; // assistant only: the JSON command, sent back to Claude (REQ-LLM-07)
}

const normalizeDateTimeInput = (value?: string | null): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const withT = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const hasTimezone = /([+-]\d{2}:?\d{2}|Z)$/i.test(withT);
  if (hasTimezone) {
    return withT;
  }

  const segmentCount = withT.split(":").length;
  const withSeconds = segmentCount >= 3 ? withT : `${withT}:00`;
  return `${withSeconds}Z`;
};

// 을/를 by the last syllable's final consonant (온도를, 소음을).
const withObjectParticle = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? "을" : "를"}`;
};

// REQ-LLM-07: user text + the assistant's earlier JSON commands.
// Only answered exchanges and the newest message are sent. A message that was
// cancelled by a newer one, or that ended in an error, is left out; otherwise
// the model sees several requests at once and may answer an old one (AC-06).
const toApiTurns = (log: Chat[]): ChatTurn[] => {
  const turns: ChatTurn[] = [];
  log.forEach((entry, i) => {
    if (entry.role === "assistant") {
      if (entry.raw) turns.push({ role: "assistant", content: entry.raw });
      return;
    }
    const next = log[i + 1];
    const answered = next?.role === "assistant" && Boolean(next.raw);
    if (answered || i === log.length - 1) turns.push({ role: "user", content: entry.content });
  });
  return turns;
};

const applyDraw = (command: Command): DrawShape[] => {
  const { shapes, setShapes, clearShapes } = useDrawStore.getState();
  if (command.drawAction === "clear") {
    clearShapes();
    return [];
  }
  if (command.drawAction === "replace") {
    const valid = command.draw.filter((s) =>
      s.type === "circle" ? s.radiusMeters > 0 : s.points.length >= 3
    );
    setShapes(valid);
    return valid;
  }
  return shapes;
};

// Runs one command: moves the map, updates shapes, queries sensor values.
// Returns the result text for the chat, or null if a newer message cancelled it.
async function runCommand(command: Command, signal: AbortSignal): Promise<string | null> {
  let target: TargetView | null = null;
  if (command.mapView) target = applyMapView(command.mapView);
  const shapes = applyDraw(command);

  const type = command.sensorQuery?.value;
  const start = normalizeDateTimeInput(command.dateQuery?.startDateTime);
  const end = normalizeDateTimeInput(command.dateQuery?.endDateTime);
  if (!type || !start || !end) return ""; // nothing to query; the reply says what is missing

  // REQ-FLOW-03 / REQ-DRAW-04: drawn shapes win over the screen area.
  const { sensors, fetchEnvironmentAvgBySensors, setFilteredSensors } =
    useSensorStore.getState();
  const bounds = boundsAfterMove(target);
  const inArea = shapes.length
    ? sensors.filter((s) => shapes.some((shape) => isInsideShape(s, shape)))
    : sensors.filter((s) => isInsideBounds(s, bounds));
  setFilteredSensors(bounds);

  const areaName = shapes.length ? "그린 영역" : "화면 영역";
  if (inArea.length === 0) return `${areaName} 안에 센서가 없습니다.`;

  const rows = await fetchEnvironmentAvgBySensors(
    inArea.map((s) => s.serial),
    start,
    end,
    type,
    signal
  );
  if (signal.aborted) return null;
  if (!rows) return "데이터를 불러오지 못했습니다. 기간이 길면 시간이 초과될 수 있습니다.";

  const { points, removed } = buildSensorValues(rows, inArea, type);
  const valueStore = useSensorValueStore.getState();
  if (points.length === 0) {
    valueStore.clear();
    return removed
      ? `표시할 값이 없습니다. 센서 ${removed}개의 값이 모두 유효 범위를 벗어났습니다.`
      : "이 기간에는 데이터가 없습니다.";
  }

  valueStore.setValues(points, type, {
    start: command.dateQuery!.startDateTime,
    end: command.dateQuery!.endDateTime,
  });
  const { label } = SENSOR_RANGES[type];
  const removedText = removed
    ? `\n오류 값으로 보이는 센서 ${removed}개는 제외했습니다.`
    : "";
  return `${areaName}의 센서 ${points.length}개에서 평균 ${withObjectParticle(label)} 표시했습니다.${removedText}`;
}

export default function Chat() {
  const [chat, setChat] = useState<Chat[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [chat, isLoading]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleSend = async (text: string) => {
    // REQ-FLOW-02: a new message cancels the previous request.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const log: Chat[] = [...chat, { role: "user", content: text }];
    setChat(log);
    setIsLoading(true);

    const reply = (entry: Chat) => {
      if (!controller.signal.aborted) setChat((prev) => [...prev, entry]);
    };

    try {
      const result = await requestCommand(toApiTurns(log), controller.signal);
      if (controller.signal.aborted) return;
      if (!result.ok) {
        reply({ role: "assistant", content: result.message });
        return;
      }

      const outcome = await runCommand(result.command, controller.signal);
      if (outcome === null) return;
      reply({
        role: "assistant",
        content: [result.command.reply, outcome].filter(Boolean).join("\n"),
        raw: JSON.stringify(result.command),
      });
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      console.error("Chat request failed:", error);
      reply({ role: "assistant", content: "죄송합니다. 응답을 처리하지 못했습니다." });
    } finally {
      if (abortRef.current === controller) setIsLoading(false);
    }
  };

  return (
    <ChatContainer>
      <ChatHeader>
        <h2>Chat2Viz</h2>
        <p>지역, 기간, 데이터(온도·습도·소음)를 물어보세요.</p>
      </ChatHeader>
      <ChatLog ref={logRef} aria-live="polite">
        {chat.map((c, i) =>
          c.role === "user" ? (
            <RowUser key={`chat-${i}`} message={c.content} />
          ) : (
            <RowAI key={`chat-${i}`} message={c.content} />
          )
        )}
        {isLoading && <RowAI message="AI가 응답을 생성 중입니다..." pending />}
      </ChatLog>
      <ChatFooter>
        <ChatInput onSend={handleSend} busy={isLoading} />
      </ChatFooter>
    </ChatContainer>
  );
}
