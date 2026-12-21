import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { SYSTEM_PROMPT } from "../../packages/core/src/spec.ts";

function llmPlugin(): Plugin {
  return {
    name: "intelligent-ui-llm",
    configureServer(server) {
      server.middlewares.use("/api/status", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ live: Boolean(process.env.OPENAI_API_KEY || process.env.INTELLIGENT_UI_API_KEY) }));
      });
      server.middlewares.use("/api/chat", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("POST only");
          return;
        }
        const key = process.env.OPENAI_API_KEY || process.env.INTELLIGENT_UI_API_KEY;
        if (!key) {
          res.statusCode = 400;
          res.end("No API key configured");
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          prompt?: string;
          action?: { name: string; payload: unknown; state: unknown };
        };
        const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
        const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
        const upstream = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model,
            stream: true,
            messages: [
              {
                role: "system",
                content: `${SYSTEM_PROMPT}
Host actions available in this demo: drillRegion, fetchMetrics, saveView, explainPoint, compareDimensions.
Use action(name, payload) only when the host or model must respond. Keep sliders and local filters in useState.
Label every number as sample data.`,
              },
              {
                role: "user",
                content: body.action
                  ? `${body.prompt ?? ""}\n\nThe user triggered action ${body.action.name}.\nPayload: ${JSON.stringify(body.action.payload)}\nCurrent UI state: ${JSON.stringify(body.action.state)}\nWrite the next Intelligent UI answer.`
                  : (body.prompt ?? ""),
              },
            ],
          }),
        });
        res.statusCode = upstream.status;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        if (!upstream.body) {
          res.end(await upstream.text());
          return;
        }
        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (data === "[DONE]") continue;
            try {
              const json = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
              const text = json.choices?.[0]?.delta?.content;
              if (text) res.write(text);
            } catch {
              // Ignore malformed SSE lines.
            }
          }
        }
        res.end();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), llmPlugin()],
  resolve: {
    alias: {
      "@intelligent-ui/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)),
      "@intelligent-ui/runtime": fileURLToPath(new URL("../../packages/runtime/src/index.ts", import.meta.url)),
      "@intelligent-ui/renderer-web": fileURLToPath(new URL("../../packages/renderer-web/src/index.ts", import.meta.url)),
      "@intelligent-ui/vanilla": fileURLToPath(new URL("../../packages/vanilla/src/index.ts", import.meta.url)),
      "@intelligent-ui/react": fileURLToPath(new URL("../../packages/react/src/index.tsx", import.meta.url)),
    },
  },
  server: {
    port: 4173,
  },
});
