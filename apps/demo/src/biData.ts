/** Clearly labeled sample dataset used by the demo host. Not live business data. */
export const SAMPLE_DATA_LABEL = "Sample data";

export const REGION_SALES = [
  { region: "West", revenue: 128 },
  { region: "Midwest", revenue: 96 },
  { region: "South", revenue: 142 },
  { region: "East", revenue: 111 },
];

export const REGION_CATEGORIES: Record<string, Array<{ category: string; revenue: number }>> = {
  West: [
    { category: "Hardware", revenue: 54 },
    { category: "Software", revenue: 41 },
    { category: "Services", revenue: 33 },
  ],
  Midwest: [
    { category: "Hardware", revenue: 38 },
    { category: "Software", revenue: 29 },
    { category: "Services", revenue: 29 },
  ],
  South: [
    { category: "Hardware", revenue: 61 },
    { category: "Software", revenue: 47 },
    { category: "Services", revenue: 34 },
  ],
  East: [
    { category: "Hardware", revenue: 44 },
    { category: "Software", revenue: 39 },
    { category: "Services", revenue: 28 },
  ],
};

export const QUARTER_METRICS: Record<string, { revenue: number; orders: number; margin: number }> = {
  Q2: { revenue: 388, orders: 1710, margin: 30.2 },
  Q3: { revenue: 420, orders: 1840, margin: 31.5 },
  Q4: { revenue: 465, orders: 2012, margin: 33.1 },
};

export const DAILY_REVENUE = [42, 44, 41, 43, 45, 44, 78, 46, 45];

export const HOST_ACTIONS = ["drillRegion", "fetchMetrics", "saveView"] as const;
export const MODEL_ACTIONS = ["explainPoint", "compareDimensions"] as const;
export const ALLOWED_ACTIONS = [...HOST_ACTIONS, ...MODEL_ACTIONS];

export function handleHostAction(name: string, payload: unknown): unknown {
  const data = (payload ?? {}) as Record<string, unknown>;
  if (name === "drillRegion") {
    const region = String(data.region ?? "");
    return {
      label: SAMPLE_DATA_LABEL,
      region,
      categories: REGION_CATEGORIES[region] ?? [],
    };
  }
  if (name === "fetchMetrics") {
    const quarter = String(data.quarter ?? "Q3");
    return {
      label: SAMPLE_DATA_LABEL,
      quarter,
      ...(QUARTER_METRICS[quarter] ?? QUARTER_METRICS.Q3),
    };
  }
  if (name === "saveView") {
    return {
      ok: true,
      label: SAMPLE_DATA_LABEL,
      savedAs: `sample-view-${String(data.quarter ?? "Q3")}`,
      message: "Host saved this sample view.",
    };
  }
  return null;
}
