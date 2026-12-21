import { autoClose } from "./autoclose.js";
import { looksLikeJsxStart, parseJsxElement } from "./jsx.js";
import type { Block, ParseOptions, ParsedDocument } from "./types.js";

const BARE_JS = /^(const|let|var|function|async function|class)\b/;

export function parse(source: string, options: ParseOptions = {}): ParsedDocument {
  const streaming = Boolean(options.streaming);
  const closedSource = streaming ? autoClose(source) : source;
  const blocks = parseBlocks(closedSource, source, streaming);
  const complete = !streaming || source === closedSource || endsCleanly(source);
  return { source, closedSource, blocks, complete, streaming };
}

function parseBlocks(closed: string, original: string, streaming: boolean): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < closed.length) {
    if (closed[i] === "\n") {
      i += 1;
      continue;
    }
    const fence = readFence(closed, i, original, streaming);
    if (fence) {
      blocks.push(fence.block);
      i = fence.end;
      continue;
    }
    const colon = readColon(closed, i, original, streaming);
    if (colon) {
      blocks.push(colon.block);
      i = colon.end;
      continue;
    }
    if (atLineStart(closed, i) && (looksLikeJsxStart(closed, i) || closed.startsWith("<>", i))) {
      const parsed = parseJsxElement(closed, i, true);
      if (parsed && (parsed.node.complete || parsed.node.props.length > 0 || parsed.node.children.length > 0 || parsed.node.selfClosing)) {
        if (parsed.node.complete) {
          blocks.push({
            kind: "jsx",
            node: parsed.node,
            complete: true,
            span: parsed.node.span,
          });
          i = Math.max(parsed.end, i + 1);
          continue;
        }
      }
    }
    if (isBareJsLine(closed, i)) {
      const bare = readBareJs(closed, i, original, streaming);
      blocks.push(bare.block);
      i = bare.end;
      continue;
    }
    const md = readMarkdown(closed, i);
    if (md.text.trim()) {
      blocks.push({
        kind: "markdown",
        text: md.text,
        complete: true,
        span: { start: i, end: md.end },
      });
    }
    i = Math.max(md.end, i + 1);
  }
  return blocks;
}

function readFence(
  source: string,
  i: number,
  original: string,
  streaming: boolean,
): { block: Block; end: number } | null {
  if (!atLineStart(source, i)) return null;
  const open = /^(```+|~~~+)([^\n]*)\n/.exec(source.slice(i));
  if (!open) return null;
  const marker = open[1]!;
  const lang = open[2]!.trim().toLowerCase();
  const contentStart = i + open[0].length;
  let close = -1;
  let search = contentStart;
  while (search <= source.length) {
    if (atLineStart(source, search) && source.startsWith(marker, search)) {
      close = search;
      break;
    }
    const nl = source.indexOf("\n", search);
    if (nl === -1) break;
    search = nl + 1;
  }
  const contentEnd = close === -1 ? source.length : close;
  let after = close === -1 ? source.length : close + marker.length;
  if (source[after] === "\n") after += 1;
  const code = source.slice(contentStart, contentEnd).replace(/\n$/, "");
  const originallyClosed = originalFenceClosed(original, marker);
  const isJs = lang === "js" || lang === "javascript" || lang === "jsx-script";
  if (isJs) {
    return {
      block: {
        kind: "js",
        code,
        complete: originallyClosed || !streaming,
        delimiter: "fence",
        span: { start: i, end: after },
      },
      end: after,
    };
  }
  return {
    block: {
      kind: "markdown",
      text: source.slice(i, after),
      complete: originallyClosed || !streaming,
      span: { start: i, end: after },
    },
    end: after,
  };
}

function originalFenceClosed(original: string, marker: string): boolean {
  const lines = original.split("\n");
  let count = 0;
  for (const line of lines) {
    if (line.startsWith(marker)) count += 1;
  }
  return count >= 2 && count % 2 === 0;
}

function readColon(
  source: string,
  i: number,
  original: string,
  streaming: boolean,
): { block: Block; end: number } | null {
  if (!atLineStart(source, i)) return null;
  if (!source.startsWith(":::js", i) && !source.startsWith(":::javascript", i)) return null;
  const nl = source.indexOf("\n", i);
  const contentStart = nl === -1 ? source.length : nl + 1;
  const close = source.indexOf("\n:::", contentStart);
  const contentEnd = close === -1 ? source.length : close;
  let after = close === -1 ? source.length : close + 4;
  if (source[after] === "\n") after += 1;
  const originallyClosed = /\n:::\s*$/.test(original) || original.includes("\n:::");
  return {
    block: {
      kind: "js",
      code: source.slice(contentStart, contentEnd).replace(/\n$/, ""),
      complete: originallyClosed || !streaming,
      delimiter: "colon",
      span: { start: i, end: after },
    },
    end: after,
  };
}

function isBareJsLine(source: string, i: number): boolean {
  if (!atLineStart(source, i)) return false;
  const nl = source.indexOf("\n", i);
  const line = source.slice(i, nl === -1 ? source.length : nl);
  return BARE_JS.test(line.trim()) && /[=({]/.test(line);
}

function readBareJs(
  source: string,
  i: number,
  original: string,
  streaming: boolean,
): { block: Block; end: number } {
  let end = i;
  while (end < source.length) {
    const nl = source.indexOf("\n", end);
    const lineEnd = nl === -1 ? source.length : nl;
    const line = source.slice(end, lineEnd);
    const trimmed = line.trim();
    if (
      end !== i &&
      (trimmed === "" ||
        looksLikeJsxStart(trimmed, 0) ||
        trimmed.startsWith("#") ||
        trimmed.startsWith("```") ||
        trimmed.startsWith(":::"))
    ) {
      break;
    }
    end = nl === -1 ? source.length : nl + 1;
    if (nl === -1) break;
  }
  const code = source.slice(i, end).trim();
  const partial = streaming && !original.endsWith("\n") && original.trimEnd().endsWith(code.split("\n").at(-1) ?? code);
  return {
    block: {
      kind: "js",
      code,
      complete: !partial,
      delimiter: "bare",
      span: { start: i, end },
    },
    end,
  };
}

function readMarkdown(source: string, i: number): { text: string; end: number } {
  let end = i;
  while (end < source.length) {
    if (end > i && atLineStart(source, end)) {
      if (looksLikeJsxStart(source, end) || source.startsWith("<>", end)) break;
      if (source.startsWith("```", end) || source.startsWith("~~~", end) || source.startsWith(":::js", end)) break;
      if (isBareJsLine(source, end)) break;
    }
    const nl = source.indexOf("\n", end);
    if (nl === -1) {
      end = source.length;
      break;
    }
    end = nl + 1;
  }
  return { text: source.slice(i, end), end: Math.max(end, i + 1) };
}

function atLineStart(source: string, i: number): boolean {
  return i === 0 || source[i - 1] === "\n";
}

function endsCleanly(source: string): boolean {
  const closed = autoClose(source);
  return closed === source || closed.replace(/\s+$/g, "") === source.replace(/\s+$/g, "");
}
