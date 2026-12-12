// Netlify Function: POST /api/claude (REQ-LLM-08).
// Set ANTHROPIC_API_KEY in Netlify → Site configuration → Environment variables.
import { handleClaudeRequest } from "../../server/claudeCommand";

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  const { status, body } = await handleClaudeRequest(
    await req.text(),
    process.env.ANTHROPIC_API_KEY
  );
  return Response.json(body, { status });
};

export const config = { path: "/api/claude" };
