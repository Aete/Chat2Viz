// Vercel Function: POST /api/claude (REQ-LLM-08). Same handler as the
// Netlify Function and the Vite dev middleware.
// Set ANTHROPIC_API_KEY in Vercel → Project → Settings → Environment Variables.
// The .js extension is required: Vercel runs this file as native ESM
// ("type": "module"), which does not resolve extensionless imports.
import { handleClaudeRequest } from "../server/claudeCommand.js";

export async function POST(req: Request): Promise<Response> {
  const { status, body } = await handleClaudeRequest(
    await req.text(),
    process.env.ANTHROPIC_API_KEY
  );
  return Response.json(body, { status });
}
