import { describe, expect, it } from "vitest";
import { handleHostAction } from "../src/biData.ts";
import { followUpSource } from "../src/followups.ts";
import { SAMPLES } from "../src/samples.ts";

describe("BI demo data", () => {
  it("includes the BI sample prompts", () => {
    const ids = SAMPLES.map((sample) => sample.id);
    expect(ids).toEqual(expect.arrayContaining(["sales", "dashboard", "anomaly", "compare"]));
    for (const sample of SAMPLES.filter((item) => ["sales", "dashboard", "anomaly", "compare"].includes(item.id))) {
      expect(sample.source).toContain("Sample data");
      expect(sample.source).toContain("action(");
    }
  });

  it("returns labeled sample rows for host actions", () => {
    expect(handleHostAction("drillRegion", { region: "West" })).toMatchObject({
      label: "Sample data",
      region: "West",
    });
    expect(handleHostAction("fetchMetrics", { quarter: "Q4" })).toMatchObject({
      label: "Sample data",
      quarter: "Q4",
      revenue: 465,
    });
    expect(handleHostAction("saveView", { quarter: "Q3" })).toMatchObject({ ok: true });
  });

  it("builds a follow-up answer for a model action", () => {
    const source = followUpSource("explainPoint", { index: 6, value: 78 });
    expect(source).toContain("anomaly");
    expect(source).toContain("Sample data");
  });

  it("builds a comparison follow-up for the chosen metric", () => {
    const source = followUpSource("compareDimensions", { metric: "Orders", region: "South" });
    expect(source).toContain("Orders comparison");
    expect(source).toContain("Sample orders");
    expect(source).toContain("East leads sample orders");
    expect(source).toContain("Sample data");
  });
});
