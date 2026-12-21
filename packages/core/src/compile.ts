import { analyzeExpression, analyzeJavaScript } from "./analyze.js";
import { markdownToNodes, type MdNode } from "./markdown.js";
import { parse } from "./parse.js";
import type {
  AsyncJob,
  CompileDiagnostic,
  CompileOptions,
  CompiledProgram,
  JsxChild,
  JsxElement,
  JsxProp,
} from "./types.js";
import { BUILTIN_COMPONENTS } from "./types.js";

export function compile(source: string, options: CompileOptions = {}): CompiledProgram {
  const streaming = Boolean(options.streaming);
  const doc = parse(source, { streaming });
  const diagnostics: CompileDiagnostic[] = [];
  const jobs: AsyncJob[] = [];
  const allowed = new Set<string>([...BUILTIN_COMPONENTS, ...(options.extraComponents ?? [])]);
  const parts: string[] = [];
  let jsReady = true;
  let jobSeq = 0;

  for (const block of doc.blocks) {
    if (block.kind === "js") {
      if (!block.complete) {
        jsReady = false;
        continue;
      }
      const analysis = analyzeJavaScript(block.code, "js block");
      if (!analysis.ok) {
        diagnostics.push(...analysis.errors.map((message) => ({ level: "error" as const, message })));
        parts.push(`/* blocked js: ${analysis.errors.join("; ")} */`);
        continue;
      }
      parts.push(block.code);
      continue;
    }
    if (block.kind === "markdown") {
      parts.push(`__nodes.push(...markdown(${JSON.stringify(block.text)}));`);
      continue;
    }
    const emitted = emitElement(block.node, allowed, diagnostics, jobs, () => `img_${jobSeq++}`);
    parts.push(`__nodes.push(${emitted});`);
  }

  const code = `"use strict";
const { useState, useMemo, action, h, markdown, fragment } = rt;
const __nodes = [];
${parts.join("\n")}
return __nodes.length === 1 ? __nodes[0] : fragment(__nodes);
`;

  return {
    version: 1,
    source,
    closedSource: doc.closedSource,
    code,
    jobs,
    diagnostics,
    complete: doc.complete && diagnostics.every((d) => d.level !== "error"),
    jsReady,
  };
}

function emitElement(
  node: JsxElement,
  allowed: Set<string>,
  diagnostics: CompileDiagnostic[],
  jobs: AsyncJob[],
  nextJob: () => string,
): string {
  if (node.tag === "fragment") {
    return `fragment([${node.children.map((c) => emitChild(c, allowed, diagnostics, jobs, nextJob)).join(", ")}])`;
  }
  if (!allowed.has(node.tag)) {
    diagnostics.push({
      level: "warning",
      message: `Unknown component <${node.tag}>; rendering as box`,
      span: node.span,
    });
  }
  const tag = allowed.has(node.tag) ? node.tag : "box";
  if (tag === "html") {
    const html = collectHtml(node);
    return `h("html", { html: ${JSON.stringify(html)} })`;
  }
  if (tag === "image") {
    const query = stringProp(node, "query") ?? stringProp(node, "alt");
    const src = stringProp(node, "src");
    if (query && !src) {
      const id = nextJob();
      jobs.push({ id, type: "image", query, alt: stringProp(node, "alt") });
      const props = emitProps(node.props, diagnostics);
      return `h("image", Object.assign(${props}, { jobId: ${JSON.stringify(id)}, query: ${JSON.stringify(query)} }))`;
    }
  }
  const props = emitProps(node.props, diagnostics);
  const children = node.children.map((c) => emitChild(c, allowed, diagnostics, jobs, nextJob)).filter(Boolean);
  return `h(${JSON.stringify(tag)}, ${props}${children.length ? ", " + children.join(", ") : ""})`;
}

function emitChild(
  child: JsxChild,
  allowed: Set<string>,
  diagnostics: CompileDiagnostic[],
  jobs: AsyncJob[],
  nextJob: () => string,
): string {
  if (child.kind === "text") {
    const interpolated = interpolate(child.value, diagnostics);
    return interpolated;
  }
  if (child.kind === "expr") {
    const analysis = analyzeExpression(child.code, "jsx expression");
    if (!analysis.ok) {
      diagnostics.push(...analysis.errors.map((message) => ({ level: "error" as const, message })));
      return `""`;
    }
    return `String(${child.code})`;
  }
  if (child.kind === "fragment") {
    return `fragment([${child.children.map((c) => emitChild(c, allowed, diagnostics, jobs, nextJob)).join(", ")}])`;
  }
  return emitElement(child.node, allowed, diagnostics, jobs, nextJob);
}

function emitProps(props: JsxProp[], diagnostics: CompileDiagnostic[]): string {
  if (!props.length) return "null";
  const fields = props.map((prop) => {
    const key = JSON.stringify(prop.name);
    if (prop.value.kind === "true") return `${key}: true`;
    if (prop.value.kind === "string") return `${key}: ${JSON.stringify(prop.value.value)}`;
    if (prop.value.kind === "number") return `${key}: ${prop.value.value}`;
    if (prop.value.kind === "boolean") return `${key}: ${prop.value.value}`;
    const analysis = analyzeExpression(prop.value.code, `prop ${prop.name}`);
    if (!analysis.ok) {
      diagnostics.push(...analysis.errors.map((message) => ({ level: "error" as const, message })));
      return `${key}: undefined`;
    }
    return `${key}: (${prop.value.code})`;
  });
  return `{ ${fields.join(", ")} }`;
}

function interpolate(text: string, diagnostics: CompileDiagnostic[]): string {
  if (!text.includes("${") && !/\{[A-Za-z_$]/.test(text)) {
    return JSON.stringify(text);
  }
  // Support ${expr} and leftover {expr} already handled as expr children.
  const parts: string[] = [];
  let i = 0;
  let buf = "";
  while (i < text.length) {
    if (text.startsWith("${", i)) {
      const end = findExprEnd(text, i + 2);
      if (end !== -1) {
        if (buf) {
          parts.push(JSON.stringify(buf));
          buf = "";
        }
        const code = text.slice(i + 2, end).trim();
        const analysis = analyzeExpression(code, "interpolation");
        if (!analysis.ok) {
          diagnostics.push(...analysis.errors.map((message) => ({ level: "error" as const, message })));
          parts.push(`""`);
        } else {
          parts.push(`String(${code})`);
        }
        i = end + 1;
        continue;
      }
    }
    buf += text[i];
    i += 1;
  }
  if (buf) parts.push(JSON.stringify(buf));
  if (parts.length === 1) return parts[0]!;
  return `(${parts.join(" + ")})`;
}

function findExprEnd(text: string, start: number): number {
  let depth = 1;
  let quote: string | null = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) {
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function stringProp(node: JsxElement, name: string): string | undefined {
  const prop = node.props.find((p) => p.name === name);
  if (!prop) return undefined;
  if (prop.value.kind === "string") return prop.value.value;
  return undefined;
}

function collectHtml(node: JsxElement): string {
  return node.children
    .map((child) => {
      if (child.kind === "text") return child.value;
      if (child.kind === "expr") return "";
      if (child.kind === "fragment") return child.children.map(() => "").join("");
      return serializeHtml(child.node);
    })
    .join("");
}

function serializeHtml(node: JsxElement): string {
  const props = node.props
    .map((prop) => {
      if (prop.value.kind === "true") return prop.name;
      if (prop.value.kind === "string") return `${prop.name}=${JSON.stringify(prop.value.value)}`;
      if (prop.value.kind === "number" || prop.value.kind === "boolean") return `${prop.name}="${prop.value.value}"`;
      return "";
    })
    .filter(Boolean)
    .join(" ");
  const open = props ? `<${node.tag} ${props}>` : `<${node.tag}>`;
  if (node.selfClosing) return props ? `<${node.tag} ${props} />` : `<${node.tag} />`;
  const inner = node.children
    .map((child) => {
      if (child.kind === "text") return child.value;
      if (child.kind === "element") return serializeHtml(child.node);
      return "";
    })
    .join("");
  return `${open}${inner}</${node.tag}>`;
}

export function markdownNodesToDebug(nodes: MdNode[]): MdNode[] {
  return nodes;
}

export { markdownToNodes };
