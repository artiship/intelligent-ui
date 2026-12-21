import type { JsxChild, JsxElement, JsxProp, JsxPropValue, SourceSpan } from "./types.js";

const TAG_START = /^[A-Za-z][A-Za-z0-9_-]*/;

export function looksLikeJsxStart(source: string, index: number): boolean {
  if (source[index] !== "<") return false;
  const next = source[index + 1];
  if (!next) return false;
  if (next === ">") return true; // fragment
  if (next === "/") return false;
  return /[A-Za-z]/.test(next);
}

export function parseJsxElement(
  source: string,
  start: number,
  streaming: boolean,
): { node: JsxElement; end: number } | null {
  if (!looksLikeJsxStart(source, start) && !(source[start] === "<" && source[start + 1] === ">")) {
    return null;
  }
  const parsed = parseElement(source, start, streaming);
  return parsed;
}

function parseElement(
  source: string,
  start: number,
  streaming: boolean,
): { node: JsxElement; end: number } | null {
  if (source.startsWith("<>", start)) {
    const children = parseChildren(source, start + 2, "", streaming);
    return {
      node: {
        tag: "fragment",
        props: [],
        children: children.children,
        selfClosing: false,
        complete: children.closed,
        span: { start, end: children.end },
      },
      end: children.end,
    };
  }

  if (source[start] !== "<") return null;
  let i = start + 1;
  const tagMatch = TAG_START.exec(source.slice(i));
  if (!tagMatch) return null;
  const tag = tagMatch[0];
  i += tag.length;

  const props: JsxProp[] = [];
  let selfClosing = false;
  let startComplete = false;

  while (i < source.length) {
    i = skipWs(source, i);
    if (source.startsWith("/>", i)) {
      selfClosing = true;
      startComplete = true;
      i += 2;
      break;
    }
    if (source[i] === ">") {
      startComplete = true;
      i += 1;
      break;
    }
    const attr = parseAttr(source, i, streaming);
    if (!attr) {
      // Incomplete attribute while streaming: start tag is not complete.
      return {
        node: {
          tag,
          props,
          children: [],
          selfClosing: false,
          complete: false,
          span: { start, end: source.length },
        },
        end: source.length,
      };
    }
    props.push(attr.prop);
    i = attr.end;
  }

  if (!startComplete) {
    return {
      node: {
        tag,
        props,
        children: [],
        selfClosing: false,
        complete: false,
        span: { start, end: source.length },
      },
      end: source.length,
    };
  }

  if (selfClosing) {
    return {
      node: {
        tag,
        props,
        children: [],
        selfClosing: true,
        complete: true,
        span: { start, end: i },
      },
      end: i,
    };
  }

  const kids = parseChildren(source, i, tag, streaming);
  return {
    node: {
      tag,
      props,
      children: kids.children,
      selfClosing: false,
      complete: kids.closed || streaming,
      span: { start, end: kids.end },
    },
    end: kids.end,
  };
}

function parseChildren(
  source: string,
  start: number,
  tag: string,
  streaming: boolean,
): { children: JsxChild[]; end: number; closed: boolean } {
  const children: JsxChild[] = [];
  let i = start;
  let text = "";

  const flushText = () => {
    if (text) {
      children.push({ kind: "text", value: text });
      text = "";
    }
  };

  while (i < source.length) {
    if (tag === "" && source.startsWith("</>", i)) {
      flushText();
      return { children, end: i + 3, closed: true };
    }
    if (tag && source.startsWith(`</${tag}`, i)) {
      const after = i + 2 + tag.length;
      let j = skipWs(source, after);
      if (source[j] === ">") {
        flushText();
        return { children, end: j + 1, closed: true };
      }
      if (streaming && j >= source.length) {
        flushText();
        return { children, end: source.length, closed: true };
      }
    }
    if (source[i] === "<" && source[i + 1] === "/") {
      // Closing a different tag: stop so the parent can close.
      flushText();
      return { children, end: i, closed: streaming };
    }
    if (looksLikeJsxStart(source, i) || source.startsWith("<>", i)) {
      flushText();
      const child = parseElement(source, i, streaming);
      if (!child) {
        text += source[i];
        i += 1;
        continue;
      }
      if (!child.node.complete && !streaming) {
        children.push({ kind: "element", node: child.node });
        return { children, end: child.end, closed: false };
      }
      if (!child.node.complete && streaming) {
        // Incomplete nested start tag: omit it until the tag finishes.
        return { children, end: source.length, closed: true };
      }
      children.push({ kind: "element", node: child.node });
      i = child.end;
      continue;
    }
    if (source[i] === "{") {
      flushText();
      const expr = readBalanced(source, i, "{", "}");
      if (!expr) {
        if (streaming) {
          return { children, end: source.length, closed: true };
        }
        text += source[i];
        i += 1;
        continue;
      }
      const code = expr.inner.trim();
      if (!(code.startsWith("/*") && code.endsWith("*/"))) {
        children.push({ kind: "expr", code });
      }
      i = expr.end;
      continue;
    }
    text += source[i];
    i += 1;
  }

  flushText();
  return { children, end: source.length, closed: streaming };
}

function parseAttr(
  source: string,
  start: number,
  streaming: boolean,
): { prop: JsxProp; end: number } | null {
  const nameMatch = /^[A-Za-z_:][A-Za-z0-9_:\-.]*/.exec(source.slice(start));
  if (!nameMatch) return null;
  const name = nameMatch[0];
  let i = start + name.length;
  i = skipWs(source, i);
  if (source[i] !== "=") {
    return { prop: { name, value: { kind: "true" } }, end: i };
  }
  i += 1;
  i = skipWs(source, i);
  if (i >= source.length) return streaming ? null : null;
  const value = parseAttrValue(source, i, streaming);
  if (!value) return null;
  return { prop: { name, value: value.value }, end: value.end };
}

function parseAttrValue(
  source: string,
  start: number,
  streaming: boolean,
): { value: JsxPropValue; end: number } | null {
  const ch = source[start];
  if (ch === '"' || ch === "'") {
    const end = source.indexOf(ch, start + 1);
    if (end === -1) return streaming ? null : { value: { kind: "string", value: source.slice(start + 1) }, end: source.length };
    return { value: { kind: "string", value: source.slice(start + 1, end) }, end: end + 1 };
  }
  if (ch === "{") {
    const expr = readBalanced(source, start, "{", "}");
    if (!expr) return null;
    const code = expr.inner.trim();
    if (/^-?\d+(\.\d+)?$/.test(code)) {
      return { value: { kind: "number", value: Number(code) }, end: expr.end };
    }
    if (code === "true") return { value: { kind: "boolean", value: true }, end: expr.end };
    if (code === "false") return { value: { kind: "boolean", value: false }, end: expr.end };
    return { value: { kind: "expr", code }, end: expr.end };
  }
  const bare = /^[^\s>]+/.exec(source.slice(start));
  if (!bare) return null;
  return { value: { kind: "string", value: bare[0] }, end: start + bare[0].length };
}

export function readBalanced(
  source: string,
  start: number,
  open: string,
  close: string,
): { inner: string; end: number } | null {
  if (source[start] !== open) return null;
  let depth = 0;
  let i = start;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i]!;
    if (quote) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        return { inner: source.slice(start + 1, i), end: i + 1 };
      }
    }
    i += 1;
  }
  return null;
}

function skipWs(source: string, i: number): number {
  while (i < source.length && /\s/.test(source[i]!)) i += 1;
  return i;
}

export function serializeJsx(node: JsxElement): string {
  if (node.tag === "fragment") {
    return `<>${node.children.map(serializeChild).join("")}</>`;
  }
  const props = node.props
    .map((prop) => {
      if (prop.value.kind === "true") return prop.name;
      if (prop.value.kind === "string") return `${prop.name}=${JSON.stringify(prop.value.value)}`;
      if (prop.value.kind === "number") return `${prop.name}={${prop.value.value}}`;
      if (prop.value.kind === "boolean") return `${prop.name}={${prop.value.value}}`;
      return `${prop.name}={${prop.value.code}}`;
    })
    .join(" ");
  const open = props ? `<${node.tag} ${props}` : `<${node.tag}`;
  if (node.selfClosing) return `${open} />`;
  return `${open}>${node.children.map(serializeChild).join("")}</${node.tag}>`;
}

function serializeChild(child: JsxChild): string {
  if (child.kind === "text") return child.value;
  if (child.kind === "expr") return `{${child.code}}`;
  if (child.kind === "fragment") return `<>${child.children.map(serializeChild).join("")}</>`;
  return serializeJsx(child.node);
}

export function spanOf(start: number, end: number): SourceSpan {
  return { start, end };
}
