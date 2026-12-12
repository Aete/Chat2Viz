// Browser side of the Claude call. The request goes to /api/claude
// (Netlify Function in production, Vite middleware in dev); no API key here.
import type { ChatTurn, CommandResult } from "../types/command";

export async function requestCommand(
  messages: ChatTurn[],
  signal?: AbortSignal
): Promise<CommandResult> {
  let res: Response;
  try {
    res = await fetch("/api/claude", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    return { ok: false, message: "서버에 연결하지 못했습니다. 네트워크를 확인해 주세요." };
  }

  try {
    return (await res.json()) as CommandResult;
  } catch {
    if (res.status === 404) {
      return { ok: false, message: "Claude API 경로(/api/claude)를 찾지 못했습니다." };
    }
    if (res.status === 504 || res.status === 502) {
      return { ok: false, message: "응답 시간이 초과되었습니다. 다시 시도해 주세요." };
    }
    return { ok: false, message: `서버 오류(${res.status})가 발생했습니다.` };
  }
}
