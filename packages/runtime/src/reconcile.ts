import type { RenderNode } from "./types.js";

export type Patch =
  | { op: "replace"; key: string; node: RenderNode }
  | { op: "props"; key: string; props: RenderNode["props"]; events?: Record<string, string> }
  | { op: "text"; key: string; text: string }
  | { op: "children"; key: string; children: RenderNode[] };

export function reconcile(prev: RenderNode | null, next: RenderNode): Patch[] {
  if (!prev) return [{ op: "replace", key: next.key, node: next }];
  const patches: Patch[] = [];
  walk(prev, next, patches);
  return patches;
}

function walk(prev: RenderNode, next: RenderNode, patches: Patch[]): void {
  if (prev.kind !== next.kind || prev.tag !== next.tag || prev.key !== next.key) {
    patches.push({ op: "replace", key: prev.key, node: next });
    return;
  }
  if (prev.kind === "text") {
    if (prev.text !== next.text) patches.push({ op: "text", key: next.key, text: next.text ?? "" });
    return;
  }
  if (!sameJson(prev.props, next.props) || !sameJson(prev.events ?? {}, next.events ?? {})) {
    patches.push({ op: "props", key: next.key, props: next.props, events: next.events });
  }
  const prevKeys = prev.children.map((c) => c.key).join("|");
  const nextKeys = next.children.map((c) => c.key).join("|");
  if (prev.children.length !== next.children.length || prevKeys !== nextKeys) {
    patches.push({ op: "children", key: next.key, children: next.children });
    return;
  }
  for (let i = 0; i < next.children.length; i++) {
    walk(prev.children[i]!, next.children[i]!, patches);
  }
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
