import { looksLikeJsxStart, readBalanced } from "./jsx.js";

/**
 * Close incomplete Markdown and JSX so a partial stream can render.
 * Incomplete JSX start tags are dropped. Complete start tags get implicit end tags.
 * Incomplete JavaScript fences are closed so the source is well-formed, but the
 * parser still marks those blocks incomplete until the original delimiter arrives
 * or the stream finishes.
 */
export function autoClose(source: string): string {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const fence = matchFenceOpen(source, i);
    if (fence) {
      const close = findFenceClose(source, fence.contentStart, fence.marker);
      if (close === -1) {
        out += source.slice(i) + (source.endsWith("\n") ? "" : "\n") + fence.marker;
        return out;
      }
      out += source.slice(i, close + fence.marker.length);
      i = close + fence.marker.length;
      continue;
    }
    const colon = matchColonOpen(source, i);
    if (colon) {
      const close = source.indexOf("\n:::", colon.contentStart);
      if (close === -1 && !source.slice(colon.contentStart).includes(":::")) {
        out += source.slice(i) + (source.endsWith("\n") ? "" : "\n") + ":::";
        return out;
      }
    }
    if (looksLikeJsxStart(source, i) || source.startsWith("<>", i)) {
      const closed = closeJsxFrom(source, i);
      out += closed.text;
      i = closed.end;
      if (closed.truncated) return out;
      continue;
    }
    out += source[i];
    i += 1;
  }
  return closeMarkdown(out);
}

function closeMarkdown(source: string): string {
  let text = source;
  text = closeUnbalanced(text, "**");
  text = closeUnbalanced(text, "__");
  text = closeInlineCode(text);
  text = closeUnbalancedFence(text);
  return text;
}

function closeUnbalanced(source: string, token: string): string {
  let count = 0;
  let i = 0;
  while (i < source.length) {
    if (source.startsWith(token, i)) {
      count += 1;
      i += token.length;
      continue;
    }
    i += 1;
  }
  return count % 2 === 1 ? source + token : source;
}

function closeInlineCode(source: string): string {
  let ticks = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] === "`" && source[i - 1] !== "\\") ticks += 1;
  }
  return ticks % 2 === 1 ? source + "`" : source;
}

function closeUnbalancedFence(source: string): string {
  const lines = source.split("\n");
  let open: string | null = null;
  for (const line of lines) {
    const m = /^(```+|~~~+)/.exec(line);
    if (!m) continue;
    if (!open) open = m[1]!;
    else if (line.startsWith(open)) open = null;
  }
  return open ? source + (source.endsWith("\n") ? "" : "\n") + open : source;
}

function closeJsxFrom(source: string, start: number): { text: string; end: number; truncated: boolean } {
  const stack: string[] = [];
  let i = start;
  let emitted = "";
  while (i < source.length) {
    if (source.startsWith("<>", i)) {
      stack.push("");
      emitted += "<>";
      i += 2;
      continue;
    }
    if (source.startsWith("</>", i)) {
      if (stack[stack.length - 1] === "") stack.pop();
      emitted += "</>";
      i += 3;
      if (stack.length === 0) return { text: emitted, end: i, truncated: false };
      continue;
    }
    if (source[i] === "<" && source[i + 1] === "/") {
      const tag = readTagName(source, i + 2);
      if (!tag) {
        // Incomplete close tag: drop it and close the stack.
        emitted += closeStack(stack);
        return { text: emitted, end: source.length, truncated: true };
      }
      const gt = source.indexOf(">", i);
      if (gt === -1) {
        emitted += closeStack(stack);
        return { text: emitted, end: source.length, truncated: true };
      }
      if (stack[stack.length - 1] === tag) stack.pop();
      emitted += source.slice(i, gt + 1);
      i = gt + 1;
      if (stack.length === 0) return { text: emitted, end: i, truncated: false };
      continue;
    }
    if (looksLikeJsxStart(source, i)) {
      const tag = readTagName(source, i + 1);
      if (!tag) {
        emitted += closeStack(stack);
        return { text: emitted, end: source.length, truncated: true };
      }
      const tagEnd = scanStartTag(source, i);
      if (!tagEnd.complete) {
        // Start tag is incomplete: omit it, close parents.
        emitted += closeStack(stack);
        return { text: emitted, end: source.length, truncated: true };
      }
      emitted += source.slice(i, tagEnd.end);
      if (!tagEnd.selfClosing) stack.push(tag);
      i = tagEnd.end;
      if (stack.length === 0) return { text: emitted, end: i, truncated: false };
      continue;
    }
    if (source[i] === "{") {
      const expr = readBalanced(source, i, "{", "}");
      if (!expr) {
        emitted += closeStack(stack);
        return { text: emitted, end: source.length, truncated: true };
      }
      emitted += source.slice(i, expr.end);
      i = expr.end;
      continue;
    }
    emitted += source[i];
    i += 1;
  }
  emitted += closeStack(stack);
  return { text: emitted, end: source.length, truncated: stack.length > 0 };
}

function closeStack(stack: string[]): string {
  let out = "";
  for (let i = stack.length - 1; i >= 0; i--) {
    const tag = stack[i]!;
    out += tag === "" ? "</>" : `</${tag}>`;
  }
  return out;
}

function scanStartTag(
  source: string,
  start: number,
): { complete: boolean; selfClosing: boolean; end: number } {
  let i = start + 1;
  const tag = readTagName(source, i);
  if (!tag) return { complete: false, selfClosing: false, end: source.length };
  i += tag.length;
  while (i < source.length) {
    while (i < source.length && /\s/.test(source[i]!)) i += 1;
    if (source.startsWith("/>", i)) return { complete: true, selfClosing: true, end: i + 2 };
    if (source[i] === ">") return { complete: true, selfClosing: false, end: i + 1 };
    const name = /^[A-Za-z_:][A-Za-z0-9_:\-.]*/.exec(source.slice(i));
    if (!name) return { complete: false, selfClosing: false, end: source.length };
    i += name[0].length;
    while (i < source.length && /\s/.test(source[i]!)) i += 1;
    if (source[i] !== "=") continue;
    i += 1;
    while (i < source.length && /\s/.test(source[i]!)) i += 1;
    if (i >= source.length) return { complete: false, selfClosing: false, end: source.length };
    const ch = source[i]!;
    if (ch === '"' || ch === "'") {
      const end = source.indexOf(ch, i + 1);
      if (end === -1) return { complete: false, selfClosing: false, end: source.length };
      i = end + 1;
      continue;
    }
    if (ch === "{") {
      const expr = readBalanced(source, i, "{", "}");
      if (!expr) return { complete: false, selfClosing: false, end: source.length };
      i = expr.end;
      continue;
    }
    const bare = /^[^\s>]+/.exec(source.slice(i));
    if (!bare) return { complete: false, selfClosing: false, end: source.length };
    i += bare[0].length;
  }
  return { complete: false, selfClosing: false, end: source.length };
}

function readTagName(source: string, start: number): string | null {
  const m = /^[A-Za-z][A-Za-z0-9_-]*/.exec(source.slice(start));
  return m ? m[0] : null;
}

function matchFenceOpen(
  source: string,
  i: number,
): { marker: string; contentStart: number } | null {
  if (i !== 0 && source[i - 1] !== "\n") return null;
  const m = /^(```+|~~~+)([^\n]*)\n?/.exec(source.slice(i));
  if (!m) return null;
  return { marker: m[1]!, contentStart: i + m[0].length };
}

function findFenceClose(source: string, from: number, marker: string): number {
  let i = from;
  while (i < source.length) {
    if ((i === 0 || source[i - 1] === "\n") && source.startsWith(marker, i)) return i;
    i += 1;
  }
  return -1;
}

function matchColonOpen(source: string, i: number): { contentStart: number } | null {
  if (i !== 0 && source[i - 1] !== "\n") return null;
  if (!source.startsWith(":::js", i) && !source.startsWith(":::javascript", i)) return null;
  const nl = source.indexOf("\n", i);
  return { contentStart: nl === -1 ? source.length : nl + 1 };
}
