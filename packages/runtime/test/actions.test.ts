import { describe, expect, it } from "vitest";
import { createRuntime } from "../src/index.ts";

function findTag(
  node: { tag?: string; children?: unknown[]; props: Record<string, unknown>; events?: Record<string, string>; text?: string },
  tag: string,
): typeof node | null {
  if (node.tag === tag) return node;
  for (const child of node.children ?? []) {
    const found = findTag(child as typeof node, tag);
    if (found) return found;
  }
  return null;
}

function textOf(node: { text?: string; children?: unknown[] } | null): string {
  if (!node) return "";
  return (node.text ?? "") + (node.children ?? []).map((child) => textOf(child as { text?: string; children?: unknown[] })).join("");
}

describe("action dispatch", () => {
  it("returns host data to the UI and updates local state", () => {
    const runtime = createRuntime({
      allowedActions: ["drillRegion"],
      actions: {
        drillRegion: (payload) => ({ region: (payload as { region: string }).region, revenue: 54 }),
      },
    });
    runtime.setSource(`\`\`\`js
const [detail, setDetail] = useState("none")
const load = () => {
  const result = action("drillRegion", { region: "West" })
  setDetail(result.region + " " + result.revenue)
}
\`\`\`
<button onClick={() => load()}>Drill</button>
<text>{detail}</text>
`);
    const button = findTag(runtime.getSnapshot().tree!, "button");
    runtime.dispatch(button!.events!.onClick!);
    expect(textOf(runtime.getSnapshot().tree)).toContain("West 54");
  });

  it("blocks actions outside allowedActions", () => {
    const runtime = createRuntime({
      allowedActions: ["saveView"],
      onAction: () => ({ ok: true }),
    });
    runtime.setSource(`\`\`\`js
action("exfiltrate", { secret: 1 })
\`\`\`
<text>no</text>
`);
    expect(runtime.getSnapshot().error).toMatch(/not allowed/);
  });

  it("dispatches an allowed onAction handler", () => {
    const seen: unknown[] = [];
    const runtime = createRuntime({
      allowedActions: ["explainPoint"],
      onAction: (name, payload) => {
        seen.push({ name, payload });
        return { queued: true };
      },
    });
    runtime.setSource(`\`\`\`js
const send = () => action("explainPoint", { index: 6, value: 78 })
\`\`\`
<button onClick={() => send()}>Explain</button>
`);
    const button = findTag(runtime.getSnapshot().tree!, "button");
    runtime.dispatch(button!.events!.onClick!);
    expect(seen).toEqual([{ name: "explainPoint", payload: { index: 6, value: 78 } }]);
  });
});
