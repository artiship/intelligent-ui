import { markdownToNodes, type MdNode } from "@intelligent-ui/core";
import type { Primitive, RenderNode, UINode } from "./types.js";

export function createHelpers(hooks: HookRuntime) {
  const h = (tag: string, props: Record<string, unknown> | null, ...children: unknown[]): UINode => ({
    kind: "element",
    tag,
    props: props ?? {},
    children: flatten(children),
    key: "",
  });

  const fragment = (children: unknown[]): UINode => ({
    kind: "fragment",
    props: {},
    children: flatten(children),
    key: "",
  });

  const markdown = (source: string): UINode[] => markdownToNodes(source).map(mdToUi);

  return {
    h,
    fragment,
    markdown,
    useState: hooks.useState.bind(hooks),
    useMemo: hooks.useMemo.bind(hooks),
  };
}

export class HookRuntime {
  private slots: unknown[] = [];
  private cursor = 0;
  private memo: unknown[] = [];

  begin(): void {
    this.cursor = 0;
  }

  snapshot(): unknown[] {
    return this.slots.map((value) => cloneState(value));
  }

  useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] {
    const index = this.cursor++;
    if (!(index in this.slots)) {
      this.slots[index] = typeof initial === "function" ? (initial as () => T)() : initial;
    }
    const setState = (next: T | ((prev: T) => T)) => {
      const prev = this.slots[index] as T;
      const value = typeof next === "function" ? (next as (prev: T) => T)(prev) : next;
      if (!Object.is(prev, value)) {
        this.slots[index] = value;
        this.schedule?.();
      }
    };
    return [this.slots[index] as T, setState];
  }

  useMemo<T>(factory: () => T, deps: unknown[]): T {
    const index = this.cursor++;
    const prev = this.memo[index] as { deps: unknown[]; value: T } | undefined;
    if (prev && deps.length === prev.deps.length && deps.every((d, i) => Object.is(d, prev.deps[i]))) {
      this.slots[index] = prev.value;
      return prev.value;
    }
    const value = factory();
    this.memo[index] = { deps, value };
    this.slots[index] = value;
    return value;
  }

  schedule: (() => void) | null = null;
}

function mdToUi(node: MdNode): UINode {
  if (node.type === "text") {
    return { kind: "text", props: {}, children: [], key: "", text: node.value };
  }
  return {
    kind: "element",
    tag: node.tag,
    props: node.props,
    children: node.children.map(mdToUi),
    key: "",
  };
}

function flatten(children: unknown[]): UINode[] {
  const out: UINode[] = [];
  for (const child of children) {
    if (child == null || child === false || child === true) continue;
    if (Array.isArray(child)) {
      out.push(...flatten(child));
      continue;
    }
    if (typeof child === "object" && child && "kind" in (child as UINode)) {
      out.push(child as UINode);
      continue;
    }
    out.push({ kind: "text", props: {}, children: [], key: "", text: String(child) });
  }
  return out;
}

export function assignKeys(node: UINode, path = "r"): UINode {
  node.key = path;
  node.children.forEach((child, i) => assignKeys(child, `${path}.${i}`));
  return node;
}

export function toRenderNode(
  node: UINode,
  bindEvent: (handler: (...args: unknown[]) => unknown) => string,
  imageSrc: (jobId: string) => string | undefined,
): RenderNode {
  if (node.kind === "text") {
    return { kind: "text", props: {}, children: [], key: node.key, text: node.text ?? "" };
  }
  const props: RenderNode["props"] = {};
  const events: Record<string, string> = {};
  for (const [name, value] of Object.entries(node.props)) {
    if (typeof value === "function") {
      events[name] = bindEvent(value as (...args: unknown[]) => unknown);
      continue;
    }
    if (isSerializable(value)) props[name] = value as RenderNode["props"][string];
  }
  if (node.tag === "image" && typeof node.props.jobId === "string") {
    const src = imageSrc(node.props.jobId);
    if (src) props.src = src;
  }
  return {
    kind: node.kind,
    tag: node.tag,
    props,
    children: node.children.map((child) => toRenderNode(child, bindEvent, imageSrc)),
    key: node.key,
    events: Object.keys(events).length ? events : undefined,
  };
}

function isSerializable(value: unknown): boolean {
  if (value == null) return true;
  const t = typeof value;
  if (t === "string" || t === "number" || t === "boolean") return true;
  if (Array.isArray(value)) return value.every(isSerializable);
  if (t === "object") {
    return Object.values(value as Record<string, unknown>).every(
      (v) => v == null || ["string", "number", "boolean"].includes(typeof v),
    );
  }
  return false;
}

function cloneState(value: unknown): unknown {
  if (value == null || typeof value !== "object") return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export function findNode(node: RenderNode, key: string): RenderNode | null {
  if (node.key === key) return node;
  for (const child of node.children) {
    const found = findNode(child, key);
    if (found) return found;
  }
  return null;
}

export type { Primitive };
