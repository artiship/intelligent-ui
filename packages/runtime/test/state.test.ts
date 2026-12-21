import { describe, expect, it } from "vitest";
import { createRuntime } from "../src/index.ts";

function textOf(node: { text?: string; children?: unknown[] } | null): string {
  if (!node) return "";
  const self = node.text ?? "";
  const kids = (node.children ?? []).map((c) => textOf(c as { text?: string; children?: unknown[] })).join("");
  return self + kids;
}

describe("state preservation across streaming updates", () => {
  it("keeps a slider value when more of the response arrives", () => {
    const runtime = createRuntime();
    runtime.push("```js\nconst [n, setN] = useState(10)\n```\n");
    runtime.push('<slider value={n} min={0} max={100} onChange={(v) => setN(v)} />\n');
    const first = runtime.getSnapshot().tree;
    expect(first).toBeTruthy();
    const slider = findTag(first!, "slider");
    expect(slider?.props.value).toBe(10);
    const eventId = slider?.events?.onChange;
    expect(eventId).toBeTruthy();
    runtime.dispatch(eventId!, 42);
    expect(findTag(runtime.getSnapshot().tree!, "slider")?.props.value).toBe(42);

    runtime.push("<text>More of the answer is still arriving.</text>\n");
    const after = findTag(runtime.getSnapshot().tree!, "slider");
    expect(after?.props.value).toBe(42);
    expect(textOf(runtime.getSnapshot().tree)).toContain("More of the answer");
  });

  it("keeps button state while later markdown streams in", () => {
    const runtime = createRuntime();
    runtime.setSource(
      "```js\nconst [n, setN] = useState(1)\n```\n<button onClick={() => setN(n + 1)}>Add</button>\n",
      true,
    );
    const button = findTag(runtime.getSnapshot().tree!, "button");
    runtime.dispatch(button!.events!.onClick!);
    runtime.push("## Later\n\nThe rest of the explanation.\n");
    const snap = runtime.getSnapshot();
    expect(snap.state[0]).toBe(2);
    expect(textOf(snap.tree)).toContain("The rest of the explanation.");
  });
});

function findTag(node: { tag?: string; children?: unknown[]; props: Record<string, unknown>; events?: Record<string, string> }, tag: string): typeof node | null {
  if (node.tag === tag) return node;
  for (const child of node.children ?? []) {
    const found = findTag(child as typeof node, tag);
    if (found) return found;
  }
  return null;
}
