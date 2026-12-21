import { describe, expect, it, vi } from "vitest";

async function waitForText(host: HTMLElement, text: string) {
  await vi.waitFor(() => {
    expect(host.textContent).toContain(text);
  });
}
import { createRuntime } from "@intelligent-ui/runtime";
import { createStyledWebRenderer } from "../src/index.ts";

describe("web renderer", () => {
  it("renders primitives and updates after a click", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [n, setN] = useState(2)
\`\`\`
<button onClick={() => setN(n + 1)}>Add</button>
<text>{n}</text>
`);
    expect(host.textContent).toContain("Add");
    expect(host.textContent).toContain("2");
    host.querySelector("button")!.click();
    await waitForText(host, "3");
  });

  it("reuses whitespace text nodes so a slider is not moved during updates", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [day, setDay] = useState(10)
\`\`\`
<card>
  <heading level={3}>{day}</heading>

  <slider min={1} max={30} value={day} onChange={(v) => setDay(v)} />
</card>
`);
    const slider = host.querySelector("input.iui-slider") as HTMLInputElement;
    const card = slider.parentElement!;
    const before = [...card.childNodes];
    slider.dataset.dragging = "true";
    slider.value = "16";
    slider.dispatchEvent(new Event("input"));
    expect(host.querySelector("input.iui-slider")).toBe(slider);
    expect([...card.childNodes]).toEqual(before);
    await waitForText(host, "16");
  });

  it("keeps the same slider node across continuous changes", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [day, setDay] = useState(10)
\`\`\`
<slider min={1} max={30} value={day} onChange={(v) => setDay(v)} />
<text>{day}</text>
`);
    const slider = host.querySelector("input.iui-slider") as HTMLInputElement;
    slider.dataset.dragging = "true";
    slider.value = "11";
    slider.dispatchEvent(new Event("input"));
    const same = host.querySelector("input.iui-slider");
    expect(same).toBe(slider);
    slider.value = "18";
    slider.dispatchEvent(new Event("input"));
    expect(host.querySelector("input.iui-slider")).toBe(slider);
    await waitForText(host, "18");
  });

  it("fires chart selection", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime({
      allowedActions: ["drillRegion"],
      onAction: () => ({ ok: true }),
    });
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [picked, setPicked] = useState(-1)
\`\`\`
<chart kind="bar" labels={["West", "East"]} data={[12, 18]} selected={picked} onSelect={(index) => setPicked(index)} />
<text>{picked}</text>
`);
    const hit = host.querySelector("[data-index='1']");
    hit!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await waitForText(host, "1");
  });

  it("renders a diff and a chart", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host);
    runtime.attach(renderer);
    runtime.setSource(`<diff before="opens Tuesday" after="opens Thursday" />
<chart data={[3, 5, 4, 8]} selected={2} />`);
    expect(host.querySelector(".iui-diff")?.textContent).toContain("Thursday");
    expect(host.querySelector("svg")).toBeTruthy();
  });

  it("keeps the progress bar node and updates its width", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [step, setStep] = useState(1)
\`\`\`
<progress value={step} max={6} />
<button onClick={() => setStep(4)}>Next</button>
`);
    const bar = host.querySelector(".iui-progress span");
    host.querySelector("button")!.click();
    expect(host.querySelector(".iui-progress span")).toBe(bar);
    expect((bar as HTMLElement).style.width).toBe(`${(4 / 6) * 100}%`);
  });

  it("marks a segmented button row and glides a highlight", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const runtime = createRuntime();
    const renderer = createStyledWebRenderer(host, {
      dispatch: (id, payload) => runtime.dispatch(id, payload),
    });
    runtime.attach(renderer);
    runtime.setSource(`\`\`\`js
const [show, setShow] = useState("diff")
\`\`\`
<row>
  <button variant={show === "diff" ? "solid" : "ghost"} onClick={() => setShow("diff")}>Diff</button>
  <button variant={show === "before" ? "solid" : "ghost"} onClick={() => setShow("before")}>Original</button>
</row>
`);
    const row = host.querySelector(".iui-row")!;
    expect(row.classList.contains("iui-segmented")).toBe(true);
    expect(row.querySelector(".iui-glide")).toBeTruthy();
    const glide = row.querySelector(".iui-glide");
    [...row.querySelectorAll("button")][1]!.click();
    expect(row.querySelector(".iui-glide")).toBe(glide);
    expect(host.querySelector("input.iui-slider")).toBeNull();
  });
});
