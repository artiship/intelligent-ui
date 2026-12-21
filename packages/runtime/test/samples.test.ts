import { describe, expect, it } from "vitest";
import { createRuntime } from "../src/index.ts";
import { handleHostAction } from "../../../apps/demo/src/biData.ts";
import { SAMPLES } from "../../../apps/demo/src/samples.ts";

function findButton(
  node: { tag?: string; children?: unknown[]; events?: Record<string, string>; text?: string } | null,
  label: string,
): { events?: Record<string, string> } | null {
  if (!node) return null;
  if (node.tag === "button" && textOf(node) === label) return node;
  for (const child of node.children ?? []) {
    const found = findButton(child as typeof node, label);
    if (found) return found;
  }
  return null;
}

function findTag(
  node: { tag?: string; children?: unknown[]; events?: Record<string, string>; props?: Record<string, unknown> } | null,
  tag: string,
): { events?: Record<string, string>; props?: Record<string, unknown> } | null {
  if (!node) return null;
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

describe("demo samples", () => {
  for (const sample of SAMPLES) {
    it(`executes ${sample.id}`, () => {
      const runtime = createRuntime({
        resolveImage: async () => "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'></svg>",
        allowedActions: ["drillRegion", "fetchMetrics", "saveView", "explainPoint", "compareDimensions"],
        onAction: () => ({ ok: true }),
      });
      runtime.setSource(sample.source);
      const snap = runtime.getSnapshot();
      expect(snap.error).toBeNull();
      expect(snap.tree).toBeTruthy();
    });
  }

  it("updates the sales sample from a host drillRegion action", () => {
    const sample = SAMPLES.find((item) => item.id === "sales")!;
    const runtime = createRuntime({
      allowedActions: ["drillRegion", "fetchMetrics", "saveView", "explainPoint", "compareDimensions"],
      onAction: (name, payload) => handleHostAction(name, payload),
    });
    runtime.setSource(sample.source);
    const button = findButton(runtime.getSnapshot().tree, "West");
    runtime.dispatch(button!.events!.onClick!);
    const snap = runtime.getSnapshot();
    expect(snap.error).toBeNull();
    expect(textOf(snap.tree)).toContain("West");
    const table = findTag(snap.tree, "table");
    expect(table?.props?.hidden).toBe(false);
    expect(JSON.stringify(table?.props?.rows)).toContain("Hardware");
    expect(JSON.stringify(table?.props?.rows)).toContain("54");
  });

  it("updates the dashboard sample from a host fetchMetrics action", () => {
    const sample = SAMPLES.find((item) => item.id === "dashboard")!;
    const runtime = createRuntime({
      allowedActions: ["drillRegion", "fetchMetrics", "saveView", "explainPoint", "compareDimensions"],
      onAction: (name, payload) => handleHostAction(name, payload),
    });
    runtime.setSource(sample.source);
    const select = findTag(runtime.getSnapshot().tree, "select");
    runtime.dispatch(select!.events!.onChange!, "Q4");
    const snap = runtime.getSnapshot();
    expect(snap.error).toBeNull();
    expect(textOf(snap.tree)).toContain("465");
  });
});
