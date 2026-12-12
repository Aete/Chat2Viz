import styled from "styled-components";
import ChatInput from "./ChatInput";
import RowUser from "./RowUser";
import RowAI from "./RowAI";
import { useEffect, useRef, useState } from "react";
import { requestCommand } from "../../utils/claude";
import { applyMapView, boundsAfterMove, type TargetView } from "../../utils/mapCommands";
import { runSensorQuery } from "../../utils/sensorQuery";
import useDrawStore from "../../store/drawStore";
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
  applyDraw(command);

  const type = command.sensorQuery?.value;
  const start = normalizeDateTimeInput(command.dateQuery?.startDateTime);
  const end = normalizeDateTimeInput(command.dateQuery?.endDateTime);
  if (!type || !start || !end) return ""; // nothing to query; the reply says what is missing

  // Every sensor in the screen area after the move; shapes do not filter.
  return runSensorQuery(
    {
      type,
      start,
      end,
      period: {
        start: command.dateQuery!.startDateTime,
        end: command.dateQuery!.endDateTime,
      },
    },
    boundsAfterMove(target),
    signal
  );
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
