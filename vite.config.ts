// vite.config.ts
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// In `npm run dev`, serve POST /api/claude from the Vite server with the same
// handler the Netlify Function uses, so the key stays out of the browser
// locally too. The key comes from ANTHROPIC_API_KEY in .env (no VITE_ prefix).
function claudeDevApi(apiKey: string | undefined): Plugin {
  return {
    name: "claude-dev-api",
    configureServer(server) {
      server.middlewares.use("/api/claude", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const { handleClaudeRequest } = await server.ssrLoadModule(
          "/server/claudeCommand.ts"
        );
        const { status, body } = await handleClaudeRequest(raw, apiKey);
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(body));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), claudeDevApi(env.ANTHROPIC_API_KEY)],
  };
});
