import { describe, expect, it } from "vitest";
import { compile } from "@intelligent-ui/core";
import { createRuntime, executeProgram } from "../src/index.ts";

describe("sandbox restrictions", () => {
  it("rejects fetch in model-authored javascript", () => {
    const program = compile('```js\nfetch("https://example.com")\n```\n<text>hi</text>\n');
    expect(program.diagnostics.some((d) => d.message.includes("fetch"))).toBe(true);
  });

  it("blocks fetch even if it reaches the executor", () => {
    expect(() =>
      executeProgram('return fetch("https://example.com")', {}),
    ).toThrow(/fetch|undefined|not a function/i);
  });

  it("blocks window and document access", () => {
    const program = compile("```js\nconst x = window.location\n```\n");
    expect(program.diagnostics.some((d) => d.level === "error")).toBe(true);
    expect(() => executeProgram("return document.title", {})).toThrow();
  });

  it("blocks eval and Function", () => {
    expect(compile('```js\neval("1")\n```\n').diagnostics.some((d) => d.level === "error")).toBe(true);
    expect(() => executeProgram('return Function("return 1")()', {})).toThrow();
  });

  it("allows host actions and rejects unknown ones", () => {
    const seen: unknown[] = [];
    const runtime = createRuntime({
      allowedActions: ["save"],
      actions: {
        save: (payload) => {
          seen.push(payload);
          return true;
        },
      },
    });
    runtime.setSource('```js\naction("save", { ok: true })\n```\n<text>saved</text>\n');
    expect(seen).toEqual([{ ok: true }]);

    const blocked = createRuntime({ allowedActions: ["save"] });
    blocked.setSource('```js\naction("exfiltrate", { secret: 1 })\n```\n<text>no</text>\n');
    expect(blocked.getSnapshot().error).toMatch(/not allowed/);
  });

  it("does not expose network APIs on the runtime bridge", () => {
    const runtime = createRuntime();
    runtime.setSource("<text>ok</text>");
    expect(runtime.getSnapshot().error).toBeNull();
    expect(() => executeProgram("return XMLHttpRequest", {})).toThrow();
    expect(() => executeProgram("return WebSocket", {})).toThrow();
  });
});
