import * as acorn from "acorn";

const FORBIDDEN_IDS = new Set([
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "Worker",
  "SharedWorker",
  "importScripts",
  "eval",
  "Function",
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
  "chrome",
  "Buffer",
]);

const FORBIDDEN_MEMBERS = new Set([
  "constructor",
  "__proto__",
  "prototype",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__",
]);

export interface AnalyzeResult {
  ok: boolean;
  errors: string[];
}

export function analyzeJavaScript(code: string, label = "javascript"): AnalyzeResult {
  const errors: string[] = [];
  let ast: acorn.Node;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: "latest",
      sourceType: "script",
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
    });
  } catch (err) {
    return { ok: false, errors: [`${label}: ${(err as Error).message}`] };
  }
  walk(ast, (node) => {
    const n = node as acorn.Node & Record<string, unknown>;
    if (n.type === "Identifier" && typeof n.name === "string" && FORBIDDEN_IDS.has(n.name)) {
      errors.push(`${label}: forbidden identifier '${n.name}'`);
    }
    if (n.type === "MemberExpression") {
      const prop = n.property as acorn.Node & { name?: string; value?: unknown };
      if (!n.computed && prop?.type === "Identifier" && prop.name && FORBIDDEN_MEMBERS.has(prop.name)) {
        errors.push(`${label}: forbidden member '${prop.name}'`);
      }
      if (n.computed && prop?.type === "Literal" && typeof prop.value === "string" && FORBIDDEN_MEMBERS.has(prop.value)) {
        errors.push(`${label}: forbidden member '${prop.value}'`);
      }
    }
    if (n.type === "ImportExpression" || n.type === "ImportDeclaration") {
      errors.push(`${label}: imports are not allowed`);
    }
    if (n.type === "MetaProperty") {
      errors.push(`${label}: meta properties are not allowed`);
    }
    if (n.type === "WithStatement") {
      errors.push(`${label}: with statements are not allowed`);
    }
  });
  return { ok: errors.length === 0, errors };
}

export function analyzeExpression(code: string, label = "expression"): AnalyzeResult {
  return analyzeJavaScript(`(${code})`, label);
}

function walk(node: unknown, visit: (node: acorn.Node) => void): void {
  if (!node || typeof node !== "object") return;
  const n = node as acorn.Node & Record<string, unknown>;
  if (typeof n.type === "string") visit(n);
  for (const key of Object.keys(n)) {
    if (key === "type" || key === "start" || key === "end" || key === "loc") continue;
    const value = n[key];
    if (Array.isArray(value)) {
      for (const item of value) walk(item, visit);
    } else if (value && typeof value === "object" && "type" in (value as object)) {
      walk(value, visit);
    }
  }
}

export function isForbiddenIdentifier(name: string): boolean {
  return FORBIDDEN_IDS.has(name);
}
