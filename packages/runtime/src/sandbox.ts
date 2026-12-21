import { analyzeJavaScript } from "@intelligent-ui/core";

const SHADOWED = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "Worker",
  "SharedWorker",
  "importScripts",
  "window",
  "document",
  "globalThis",
  "self",
  "parent",
  "top",
  "frames",
  "process",
  "require",
  "module",
  "exports",
  "Deno",
  "Bun",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "navigator",
  "location",
  "history",
];

export function executeProgram(code: string, rt: unknown): unknown {
  const wrapped = `return (function(rt){\n${code}\n})(rt);`;
  const analysis = analyzeJavaScript(wrapped, "program");
  if (!analysis.ok) {
    throw new Error(analysis.errors.join("\n"));
  }
  const shadows = SHADOWED.map((name) => `const ${name} = undefined;`).join("\n");
  const factory = new Function(
    "rt",
    `"use strict";
${shadows}
${code}`,
  );
  return factory(rt);
}

export function createSandboxGlobals(): Record<string, undefined> {
  const out: Record<string, undefined> = {};
  for (const name of SHADOWED) out[name] = undefined;
  return out;
}
