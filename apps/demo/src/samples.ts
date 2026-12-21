export interface Sample {
  id: string;
  prompt: string;
  source: string;
}

const BI_SAMPLES: Sample[] = [
  {
    id: "sales",
    prompt: "Show a regional sales overview I can drill into.",
    source: `Sample data only. Click a region to ask the host for that region's category breakdown.

\`\`\`js
const regions = ["West", "Midwest", "South", "East"]
const revenue = [128, 96, 142, 111]
const [detail, setDetail] = useState(null)
const [selected, setSelected] = useState(-1)
const openRegion = (index) => {
  const region = regions[index]
  setSelected(index)
  const result = action("drillRegion", { region: region })
  setDetail(result)
}
\`\`\`

<card>
  <row>
    <heading level={3}>Regional sales</heading>
    <badge>Sample data</badge>
  </row>
  <chart kind="bar" labels={regions} data={revenue} selected={selected} onSelect={(index) => openRegion(index)} />
  <row>
    <button variant="ghost" onClick={() => openRegion(0)}>West</button>
    <button variant="ghost" onClick={() => openRegion(1)}>Midwest</button>
    <button variant="ghost" onClick={() => openRegion(2)}>South</button>
    <button variant="ghost" onClick={() => openRegion(3)}>East</button>
  </row>
  <text hidden={detail == null} tone="muted">Host returned sample categories for {detail == null ? "" : detail.region}</text>
  <table hidden={detail == null} rows={detail == null ? [["Category", "Revenue"]] : [["Category", "Sample revenue"]].concat(detail.categories.map((row) => [row.category, String(row.revenue)]))} />
</card>
`,
  },
  {
    id: "dashboard",
    prompt: "Build a metric dashboard with a quarter filter.",
    source: `Sample data only. Changing the quarter asks the host for that quarter's metrics. Saving records the view on the host.

\`\`\`js
const [quarter, setQuarter] = useState("Q3")
const [metrics, setMetrics] = useState({ revenue: 420, orders: 1840, margin: 31.5 })
const [saved, setSaved] = useState("")
const changeQuarter = (value) => {
  setQuarter(value)
  setMetrics(action("fetchMetrics", { quarter: value }))
}
const saveView = () => {
  const result = action("saveView", { quarter: quarter, metrics: metrics })
  setSaved(result.message)
}
\`\`\`

<card>
  <row>
    <heading level={3}>Metric dashboard</heading>
    <badge>Sample data</badge>
  </row>
  <row>
    <text>Quarter</text>
    <select value={quarter} options={["Q2", "Q3", "Q4"]} onChange={(value) => changeQuarter(value)} />
    <button variant="soft" onClick={() => saveView()}>Save view</button>
  </row>
  <grid columns={3}>
    <card>
      <text tone="muted">Sample revenue</text>
      <heading level={3}>{metrics.revenue}</heading>
    </card>
    <card>
      <text tone="muted">Sample orders</text>
      <heading level={3}>{metrics.orders}</heading>
    </card>
    <card>
      <text tone="muted">Sample margin</text>
      <heading level={3}>{metrics.margin}%</heading>
    </card>
  </grid>
  <text hidden={saved === ""} tone="accent">{saved}</text>
</card>
`,
  },
  {
    id: "anomaly",
    prompt: "Find the anomaly in daily revenue.",
    source: `Sample data only. Select a point to send it to the model for an explanation.

\`\`\`js
const values = [42, 44, 41, 43, 45, 44, 78, 46, 45]
const [selected, setSelected] = useState(-1)
const explain = (index) => {
  setSelected(index)
  action("explainPoint", { index: index, value: values[index], series: "daily revenue" })
}
\`\`\`

<card>
  <row>
    <heading level={3}>Daily revenue</heading>
    <badge>Sample data</badge>
  </row>
  <chart data={values} selected={selected} onSelect={(index) => explain(index)} />
  <text tone="muted">{selected < 0 ? "Click the spike or any other point." : "Selected sample point " + (selected + 1) + " · " + values[selected]}</text>
</card>
`,
  },
  {
    id: "compare",
    prompt: "Compare regions after I pick the dimensions.",
    source: `Sample data only. Choose the dimensions locally, then ask the model for the next analysis.

\`\`\`js
const [metric, setMetric] = useState("Revenue")
const [region, setRegion] = useState("West")
const [asked, setAsked] = useState(false)
const askModel = () => {
  setAsked(true)
  action("compareDimensions", { metric: metric, region: region })
}
\`\`\`

<card>
  <row>
    <heading level={3}>Comparison setup</heading>
    <badge>Sample data</badge>
  </row>
  <row>
    <text>Metric</text>
    <select value={metric} options={["Revenue", "Orders", "Margin"]} onChange={(value) => setMetric(value)} />
  </row>
  <row>
    <text>Region</text>
    <select value={region} options={["West", "Midwest", "South", "East"]} onChange={(value) => setRegion(value)} />
  </row>
  <button onClick={() => askModel()}>Ask the model to compare</button>
  <text hidden={!asked} tone="muted">Sent {metric} for {region} to the model.</text>
</card>
`,
  },
];


export const SAMPLES: Sample[] = [
  ...BI_SAMPLES,
  {
    id: "recipe",
    prompt: "Scale my recipe from 3 bagels to 7.",
    source: `For 7 bagels, multiply the 3-bagel recipe by 7/3. Use the controls to try another batch size.

\`\`\`js
const [count, setCount] = useState(7)
const scale = count / 3
const grams = (n) => Math.round(n * scale)
\`\`\`

<card>
  <row>
    <heading level={3}>Bagel recipe</heading>
    <spacer />
    <button variant="ghost" onClick={() => setCount(Math.max(1, count - 1))}>−</button>
    <text weight="bold">{count}</text>
    <button variant="ghost" onClick={() => setCount(count + 1)}>+</button>
  </row>
  <row>
    <text>Bread flour</text>
    <spacer />
    <text weight="bold">{grams(225)} g</text>
  </row>
  <row>
    <text>Water</text>
    <spacer />
    <text weight="bold">{grams(135)} g</text>
  </row>
  <row>
    <text>Salt</text>
    <spacer />
    <text weight="bold">{grams(6)} g</text>
  </row>
</card>
`,
  },
  {
    id: "timezone",
    prompt: "When are we both awake?",
    source: `With 7 am–11 pm days, you overlap for 8 hours. Move the slider to compare a shared hour.

\`\`\`js
const [hour, setHour] = useState(10)
const london = (hour + 8) % 24
const awake = (h) => h >= 7 && h < 23
const label = (h) => {
  const suffix = h >= 12 ? "pm" : "am"
  const hr = h % 12 === 0 ? 12 : h % 12
  return hr + ":00 " + suffix
}
\`\`\`

<grid columns={2}>
  <card>
    <text tone="muted">San Francisco · PDT</text>
    <heading level={3}>{label(hour)}</heading>
    <badge>{awake(hour) ? "Awake" : "Asleep"}</badge>
  </card>
  <card>
    <text tone="muted">London · BST</text>
    <heading level={3}>{label(london)}</heading>
    <badge>{awake(london) ? "Awake" : "Asleep"}</badge>
  </card>
</grid>

<stack>
  <text>San Francisco hour</text>
  <slider min={0} max={23} value={hour} onChange={(v) => setHour(v)} />
  <text weight="bold">{awake(hour) && awake(london) ? "Both awake" : "Not both awake"}</text>
</stack>
`,
  },
  {
    id: "diff",
    prompt: "What changed in this draft?",
    source: `Launch moves to Thursday, and Support now signs off.

\`\`\`js
const [show, setShow] = useState("diff")
const before = "The beta opens Tuesday. Get approval from Design before launch. Invite 50 teams."
const after = "The beta opens Thursday. Get approval from Design and Support before launch. Invite 50 teams."
\`\`\`

<row>
  <button variant={show === "diff" ? "solid" : "ghost"} onClick={() => setShow("diff")}>Diff</button>
  <button variant={show === "before" ? "solid" : "ghost"} onClick={() => setShow("before")}>Original</button>
  <button variant={show === "after" ? "solid" : "ghost"} onClick={() => setShow("after")}>Revised</button>
</row>

<card>
  <diff hidden={show !== "diff"} before={before} after={after} />
  <text hidden={show === "diff"}>{show === "before" ? before : after}</text>
</card>
`,
  },
  {
    id: "rhythm",
    prompt: "Teach me to clap three against two.",
    source: `We'll use your left hand for 2 and right hand for 3. Step through one cycle of six pulses.

\`\`\`js
const [step, setStep] = useState(1)
const left = step === 1 || step === 4
const right = step === 1 || step === 3 || step === 5
\`\`\`

<card>
  <row>
    <text tone="muted">Step {step} of 6</text>
    <spacer />
    <button variant="ghost" onClick={() => setStep(step === 1 ? 6 : step - 1)}>Back</button>
    <button onClick={() => setStep(step === 6 ? 1 : step + 1)}>Next pulse</button>
  </row>
  <row>
    <badge>{step}</badge>
    <text>Left hand</text>
    <text weight="bold">{left ? "Clap" : "Rest"}</text>
    <text>Right hand</text>
    <text weight="bold">{right ? "Clap" : "Rest"}</text>
  </row>
  <progress value={step} max={6} />
</card>
`,
  },
  {
    id: "chart",
    prompt: "Plot my last eight 5Ks.",
    source: `You've gone from 28:10 to 25:40. Select a run to compare it with the first one.

\`\`\`js
const times = [1690, 1672, 1655, 1630, 1612, 1594, 1570, 1540]
const labels = ["28:10", "27:52", "27:35", "27:10", "26:52", "26:34", "26:10", "25:40"]
const [selected, setSelected] = useState(8)
const idx = selected - 1
const delta = times[0] - times[idx]
const faster = Math.floor(delta / 60) + ":" + String(delta % 60).padStart(2, "0")
\`\`\`

<card>
  <chart data={times} selected={idx} />
  <row>
    <button variant="ghost" onClick={() => setSelected(selected === 1 ? 8 : selected - 1)}>Previous</button>
    <text weight="bold">Run {selected} · {labels[idx]}</text>
    <button variant="ghost" onClick={() => setSelected(selected === 8 ? 1 : selected + 1)}>Next</button>
  </row>
  <text tone="muted">Versus first run</text>
  <heading level={3}>{selected === 1 ? "Baseline" : faster + " faster"}</heading>
</card>
`,
  },
  {
    id: "slider",
    prompt: "Why does the sunset move along the horizon during the year?",
    source: `Earth's 23.4° tilt moves the sunset from southwest in winter to northwest in summer. Drag the slider to simulate the date.

\`\`\`js
const [day, setDay] = useState(172)
const bearing = Math.round(270 + 30 * Math.sin(((day - 80) / 365) * Math.PI * 2))
const season = day < 80 || day > 355 ? "Winter" : day < 172 ? "Spring" : day < 266 ? "Summer" : "Autumn"
const place = bearing < 260 ? "Southwest" : bearing > 280 ? "Northwest" : "Due west"
\`\`\`

<card>
  <row>
    <stack>
      <text tone="muted">Simulated day</text>
      <heading level={3}>{day}</heading>
    </stack>
    <stack>
      <text tone="muted">Sunset bearing</text>
      <heading level={3}>{bearing}°</heading>
    </stack>
  </row>
  <slider min={1} max={365} value={day} onChange={(v) => setDay(v)} />
  <row>
    <badge>{season}</badge>
    <text>{place}</text>
  </row>
  <image query="sunset over the Pacific coast" alt="Sunset over the coast" />
</card>
`,
  },
  {
    id: "bake",
    prompt: "Show a tiny interactive bake sale.",
    source: `## Bake sale

\`\`\`js
const [n, setN] = useState(10)
\`\`\`

<card>
  <text weight="bold">\${n * 2} raised</text>
  <button onClick={() => setN(n + 1)}>Sell a cookie</button>
</card>
`,
  },
];

export function findSample(prompt: string): Sample | undefined {
  const q = prompt.trim().toLowerCase();
  return SAMPLES.find((sample) => sample.prompt.toLowerCase() === q || q.includes(sample.id) || sample.prompt.toLowerCase().includes(q));
}

export function fallbackSource(prompt: string): string {
  return `I can sketch an interface for that. This demo replays bundled samples unless a model key is configured.

<card>
  <text tone="muted">You asked</text>
  <text>${prompt.replace(/[<>]/g, "")}</text>
  <text>Try one of the sample prompts, or open the editor and paste Intelligent UI source.</text>
</card>
`;
}
