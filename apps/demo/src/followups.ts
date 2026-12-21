import { DAILY_REVENUE } from "./biData";

const COMPARE_TABLES: Record<string, { header: string; rows: string[][] }> = {
  Revenue: {
    header: "Sample revenue",
    rows: [
      ["West", "128"],
      ["Midwest", "96"],
      ["South", "142"],
      ["East", "111"],
    ],
  },
  Orders: {
    header: "Sample orders",
    rows: [
      ["West", "540"],
      ["Midwest", "390"],
      ["South", "500"],
      ["East", "620"],
    ],
  },
  Margin: {
    header: "Sample margin",
    rows: [
      ["West", "34.2"],
      ["Midwest", "29.5"],
      ["South", "31.8"],
      ["East", "30.1"],
    ],
  },
};

export function followUpSource(name: string, payload: unknown): string {
  const data = (payload ?? {}) as Record<string, unknown>;
  if (name === "explainPoint") {
    const index = Number(data.index ?? -1);
    const value = Number(data.value ?? DAILY_REVENUE[index] ?? 0);
    const spike = index === 6;
    return `Sample data only. ${spike ? "Point 7 is the anomaly: sample revenue jumps to 78, well above the low-40s baseline." : `Point ${index + 1} is ${value}, inside the usual sample range. The spike is point 7 at 78.`}

<card>
  <row>
    <heading level={3}>Anomaly explanation</heading>
    <badge>Sample data</badge>
  </row>
  <text>${spike ? "The selected point is the outlier. Nearby days stay between 41 and 46, so 78 is not ordinary noise in this sample." : "This selected point does not explain the jump. The unusual sample value is day 7 at 78."}</text>
  <chart data={[42, 44, 41, 43, 45, 44, 78, 46, 45]} selected={${spike ? 6 : index}} />
</card>
`;
  }
  if (name === "compareDimensions") {
    const metric = String(data.metric ?? "Revenue").replace(/[<>]/g, "");
    const region = String(data.region ?? "West").replace(/[<>]/g, "");
    const table = COMPARE_TABLES[metric] ?? COMPARE_TABLES.Revenue;
    const leader = table.rows.reduce((best, row) => (Number(row[1]) > Number(best[1]) ? row : best));
    const focus = table.rows.find((row) => row[0] === region) ?? table.rows[0]!;
    return `Sample data only. You asked to compare ${metric} with ${region} as the focus region.

<card>
  <row>
    <heading level={3}>${metric} comparison</heading>
    <badge>Sample data</badge>
  </row>
  <text>In this sample, ${region} ${metric.toLowerCase()} is ${focus[1]}. ${leader[0]} leads sample ${metric.toLowerCase()} at ${leader[1]}.</text>
  <table rows={${JSON.stringify([["Region", table.header], ...table.rows])}} />
</card>
`;
  }
  return `<text>No bundled follow-up for ${name.replace(/[<>]/g, "")}.</text>`;
}
