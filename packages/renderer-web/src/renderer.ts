import type { RenderNode, Renderer } from "@intelligent-ui/runtime";
import { diffWords } from "./diff.js";
import { applyTheme, type ThemeTokens } from "./theme.js";

export type CustomRenderer = (
  node: RenderNode,
  context: { dispatch: (event: string, payload?: unknown) => void },
) => HTMLElement;

export interface WebRendererOptions {
  theme?: ThemeTokens;
  components?: Record<string, CustomRenderer>;
  dispatch?: (eventId: string, payload?: unknown) => void;
  cssText?: string;
}

const STYLE_ID = "intelligent-ui-styles";

export class WebRenderer implements Renderer {
  private mounted = new Map<string, HTMLElement | Text>();
  private nextMounted = new Map<string, HTMLElement | Text>();

  constructor(
    private readonly container: HTMLElement,
    private readonly options: WebRendererOptions = {},
  ) {
    this.container.classList.add("iui-root");
    applyTheme(this.container, options.theme);
    injectStyles(options.cssText);
  }

  setTheme(theme: ThemeTokens): void {
    applyTheme(this.container, theme);
  }

  render(tree: RenderNode): void {
    this.nextMounted = new Map();
    const next = this.renderNode(tree);
    const current = this.container.firstChild;
    if (current !== next) {
      this.container.replaceChildren(next);
    }
    this.mounted = this.nextMounted;
    enhanceSegmented(this.container);
    requestAnimationFrame(() => enhanceSegmented(this.container));
  }

  destroy(): void {
    this.container.replaceChildren();
    this.mounted.clear();
    this.nextMounted.clear();
  }

  private renderNode(node: RenderNode): HTMLElement | Text {
    if (node.kind === "text") {
      const existing = this.mounted.get(node.key);
      if (existing && existing.nodeType === Node.TEXT_NODE) {
        setTextContent(existing as Text, node.text ?? "");
        this.nextMounted.set(node.key, existing);
        return existing;
      }
      const created = document.createTextNode(node.text ?? "");
      this.nextMounted.set(node.key, created);
      return created;
    }

    if (node.kind === "fragment") {
      const existing = this.mounted.get(node.key);
      const frag = existing instanceof HTMLElement && existing.dataset.iuiTag === "fragment"
        ? existing
        : document.createElement("div");
      frag.dataset.iuiKey = node.key;
      frag.dataset.iuiTag = "fragment";
      frag.style.display = "contents";
      this.syncChildren(frag, node.children);
      this.nextMounted.set(node.key, frag);
      return frag;
    }

    const tag = node.tag ?? "box";
    const custom = this.options.components?.[tag];
    if (custom) {
      const el = custom(node, {
        dispatch: (event, payload) => {
          const id = node.events?.[event];
          if (id) this.options.dispatch?.(id, payload);
        },
      });
      el.dataset.iuiKey = node.key;
      this.nextMounted.set(node.key, el);
      return el;
    }

    const existing = this.mounted.get(node.key);
    const reused = existing instanceof HTMLElement && existing.dataset.iuiTag === tag;
    const el = reused ? existing : createElement(tag);
    const wasHidden = reused ? el.hidden : false;
    el.dataset.iuiKey = node.key;
    el.dataset.iuiTag = tag;
    const fire = (event: string, payload?: unknown) => {
      const id = node.events?.[event];
      if (id) this.options.dispatch?.(id, payload);
    };
    applyProps(el, tag, node, fire);
    if (tag === "chart") {
      renderChart(el, node.props, (index) => fire("onSelect", index));
    }
    if (!isVoid(tag)) this.syncChildren(el, node.children);
    if (!reused || (wasHidden && !el.hidden)) el.classList.add("iui-rise");
    this.nextMounted.set(node.key, el);
    return el;
  }

  private syncChildren(parent: HTMLElement, children: RenderNode[]): void {
    const nextNodes = children.map((child) => this.renderNode(child));
    const contentNodes = () =>
      [...parent.childNodes].filter((node) => !(node instanceof HTMLElement && node.dataset.iuiDeco === "true"));
    for (let i = 0; i < nextNodes.length; i++) {
      const want = nextNodes[i]!;
      const have = contentNodes()[i];
      if (have !== want) parent.insertBefore(want, have ?? parent.querySelector(":scope > [data-iui-deco]"));
    }
    let content = contentNodes();
    while (content.length > nextNodes.length) {
      parent.removeChild(content[content.length - 1]!);
      content = contentNodes();
    }
  }
}

function createElement(tag: string): HTMLElement {
  switch (tag) {
    case "heading":
      return document.createElement("h2");
    case "button":
      return document.createElement("button");
    case "slider": {
      const input = document.createElement("input");
      input.type = "range";
      return input;
    }
    case "checkbox":
    case "toggle": {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      label.appendChild(input);
      label.appendChild(document.createElement("span"));
      return label;
    }
    case "input":
      return document.createElement("input");
    case "select":
      return document.createElement("select");
    case "image":
      return document.createElement("img");
    case "divider":
      return document.createElement("hr");
    case "table":
      return document.createElement("table");
    case "chart":
      return document.createElement("div");
    case "html":
      return document.createElement("iframe");
    case "text":
      return document.createElement("span");
    default:
      return document.createElement("div");
  }
}

function applyProps(
  el: HTMLElement,
  tag: string,
  node: RenderNode,
  fire: (event: string, payload?: unknown) => void,
): void {
  const props = node.props;
  if (tag === "slider" && (el as HTMLInputElement).dataset.dragging === "true") {
    const input = el as HTMLInputElement & { _iuiFire?: (event: string, payload?: unknown) => void };
    input._iuiFire = fire;
    return;
  }
  const kept = ["iui-rise", "iui-pop", "iui-segmented"].filter((name) => el.classList.contains(name));
  el.className = classFor(tag);
  for (const name of kept) el.classList.add(name);
  if (props.variant != null) el.dataset.variant = String(props.variant);
  if (props.tone != null) el.dataset.tone = String(props.tone);
  if (props.weight != null) el.dataset.weight = String(props.weight);
  if (props.italic != null) el.dataset.italic = String(props.italic);
  if (props.inline != null) el.dataset.inline = String(props.inline);
  if (props.level != null) el.dataset.level = String(props.level);
  if (typeof props.gap === "number") el.style.gap = `${props.gap}px`;
  if (typeof props.columns === "number") el.style.setProperty("--iui-cols", String(props.columns));
  if (typeof props.padding === "number") el.style.padding = `${props.padding}px`;
  el.hidden = Boolean(props.hidden);
  el.style.display = props.hidden ? "none" : "";

  if (tag === "heading") {
    const level = Math.min(6, Math.max(1, Number(props.level ?? 2)));
    if (el.tagName !== `H${level}`) {
      // Keep the existing node; visual level is handled by data attribute.
    }
    el.dataset.level = String(level);
  }

  if (tag === "text" && typeof props.href === "string") {
    const anchor = el;
    if (anchor.tagName !== "A") {
      // href text stays a paragraph-like node with a nested link via text content only
    }
    el.setAttribute("data-href", props.href);
  }

  if (tag === "button") {
    const button = el as HTMLButtonElement;
    button.type = "button";
    button.disabled = Boolean(props.disabled);
    button.onclick = () => fire("onClick");
  }

  if (tag === "slider") {
    const input = el as HTMLInputElement & { _iuiFire?: (event: string, payload?: unknown) => void };
    input._iuiFire = fire;
    // Bind once. Reassigning handlers or rewriting attributes during a drag
    // cancels the native gesture after the first input event.
    if (input.dataset.bound !== "true") {
      input.dataset.bound = "true";
      input.addEventListener("pointerdown", () => {
        input.dataset.dragging = "true";
      });
      const endDrag = () => {
        input.dataset.dragging = "false";
      };
      input.addEventListener("pointerup", endDrag);
      input.addEventListener("pointercancel", endDrag);
      input.addEventListener("blur", endDrag);
      input.addEventListener("input", () => {
        input._iuiFire?.("onChange", Number(input.value));
      });
    }
    if (input.dataset.dragging === "true") return;
    input.min = String(props.min ?? 0);
    input.max = String(props.max ?? 100);
    input.step = String(props.step ?? 1);
    if (props.value != null && document.activeElement !== input) {
      input.value = String(props.value);
    }
  }

  if (tag === "checkbox" || tag === "toggle") {
    const input = el.querySelector("input")!;
    const span = el.querySelector("span")!;
    input.checked = Boolean(props.checked);
    span.textContent = String(props.label ?? "");
    input.onchange = () => fire("onChange", input.checked);
  }

  if (tag === "input") {
    const input = el as HTMLInputElement;
    input.placeholder = String(props.placeholder ?? "");
    if (document.activeElement !== input) input.value = String(props.value ?? "");
    input.oninput = () => fire("onChange", input.value);
  }

  if (tag === "select") {
    const select = el as HTMLSelectElement;
    const options = Array.isArray(props.options) ? props.options.map(String) : [];
    select.replaceChildren(
      ...options.map((opt) => {
        const option = document.createElement("option");
        option.value = opt;
        option.textContent = opt;
        return option;
      }),
    );
    if (props.value != null) select.value = String(props.value);
    select.onchange = () => fire("onChange", select.value);
  }

  if (tag === "image") {
    const img = el as HTMLImageElement;
    const src = typeof props.src === "string" ? props.src : "";
    img.alt = String(props.alt ?? props.query ?? "");
    if (src) {
      img.src = src;
      img.className = "iui-image";
      img.dataset.pending = "false";
    } else {
      img.removeAttribute("src");
      img.alt = String(props.query ?? props.alt ?? "Image");
      img.className = "iui-image";
      img.dataset.pending = "true";
    }
  }

  if (tag === "progress") {
    const value = Number(props.value ?? 0);
    const max = Number(props.max ?? 100);
    let bar = el.querySelector("span");
    if (!bar) {
      bar = document.createElement("span");
      el.appendChild(bar);
    }
    bar.style.width = `${Math.max(0, Math.min(100, (value / Math.max(max, 1)) * 100))}%`;
  }

  if (tag === "badge") {
    // children supply the label
  }

  if (tag === "table") {
    renderTable(el as HTMLTableElement, props);
  }

  if (tag === "chart") {
    // Chart drawing needs the event bridge, so it runs after applyProps.
  }

  if (tag === "diff") {
    renderDiff(el, props);
  }

  if (tag === "html") {
    const iframe = el as HTMLIFrameElement;
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("referrerpolicy", "no-referrer");
    const html = String(props.html ?? "");
    const css = collectThemeCss(el);
    iframe.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>
      :root { ${css} }
      html, body { margin: 0; padding: 12px; font-family: var(--iui-font, sans-serif); color: var(--iui-fg, #1c1917); background: var(--iui-card, #fff); }
    </style></head><body>${html}</body></html>`;
  }

  if (tag === "icon") {
    el.textContent = String(props.name ?? "•");
  }
}

function renderTable(table: HTMLTableElement, props: RenderNode["props"]): void {
  const rows = Array.isArray(props.rows) ? (props.rows as unknown as string[][]) : [];
  table.replaceChildren();
  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    for (const cell of row) {
      const cellEl = document.createElement(index === 0 ? "th" : "td");
      cellEl.textContent = String(cell);
      tr.appendChild(cellEl);
    }
    table.appendChild(tr);
  });
}

function renderChart(el: HTMLElement, props: RenderNode["props"], onSelect: (index: number) => void): void {
  const raw = Array.isArray(props.data) ? props.data : [];
  const values = raw.map((item) => (typeof item === "number" ? item : Number((item as { y?: number }).y ?? 0)));
  const labels = Array.isArray(props.labels) ? props.labels.map(String) : values.map((_, i) => String(i + 1));
  const width = 320;
  const height = 188;
  const pad = 24;
  const selected = typeof props.selected === "number" ? props.selected : -1;
  const kind = props.kind === "bar" ? "bar" : "line";
  const signature = `${kind}:${values.length}`;
  const existing = el.querySelector("svg");
  const reuse = existing?.getAttribute("data-signature") === signature;

  if (!reuse) {
    el.innerHTML = `<svg class="iui-chart iui-chart-draw" viewBox="0 0 ${width} ${height}" role="img" data-signature="${signature}"></svg>`;
  }
  const svg = el.querySelector("svg")!;
  svg.classList.toggle("iui-chart-draw", !reuse);

  if (kind === "bar") {
    const max = Math.max(...values, 1);
    const slot = (width - pad * 2) / Math.max(1, values.length);
    values.forEach((value, i) => {
      const barHeight = Math.max(2, (value / max) * (height - pad * 2));
      const x = pad + i * slot + slot * 0.2;
      const y = height - pad - barHeight;
      let group = svg.querySelector(`[data-index="${i}"]`);
      if (!group) {
        group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        group.setAttribute("data-index", String(i));
        group.setAttribute("class", "iui-chart-hit");
        group.setAttribute("tabindex", "0");
        group.setAttribute("role", "button");
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("class", "iui-chart-bar iui-chart-mark");
        rect.setAttribute("rx", "5");
        const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
        label.setAttribute("class", "iui-chart-label");
        label.setAttribute("text-anchor", "middle");
        group.append(rect, label);
        svg.appendChild(group);
        bindChartHit(group, i, onSelect);
      }
      const rect = group.querySelector("rect")!;
      const label = group.querySelector("text")!;
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(slot * 0.6));
      rect.setAttribute("height", String(barHeight));
      const chosen = selected >= 0 && i === selected;
      rect.setAttribute("fill", chosen ? "var(--iui-accent)" : "var(--iui-fg)");
      rect.style.opacity = selected < 0 || chosen ? "1" : "0.38";
      label.setAttribute("x", String(x + slot * 0.3));
      label.setAttribute("y", String(height - 6));
      label.textContent = labels[i] ?? "";
      group.setAttribute("aria-label", `${labels[i] ?? `Item ${i + 1}`}: ${value}`);
      group.setAttribute("aria-pressed", i === selected ? "true" : "false");
      if (i === selected) rect.classList.add("iui-pop");
      else rect.classList.remove("iui-pop");
      bindChartHit(group, i, onSelect);
    });
  } else {
    const dataMin = Math.min(...values, 0);
    const dataMax = Math.max(...values, 1);
    const padValue = Math.max(1, (dataMax - dataMin) * 0.15);
    const min = dataMin - padValue;
    const max = dataMax + padValue;
    const points = values.map((value, i) => {
      const x = pad + (i * (width - pad * 2)) / Math.max(1, values.length - 1);
      const y = height - pad - ((value - min) / Math.max(1e-6, max - min)) * (height - pad * 2);
      return { x, y, value, i };
    });
    const pathData = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
    let path = svg.querySelector("path");
    if (!path) {
      path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "iui-chart-line");
      path.setAttribute("pathLength", "1");
      svg.appendChild(path);
    }
    path.setAttribute("d", pathData);
    points.forEach((point) => {
      let group = svg.querySelector(`[data-index="${point.i}"]`);
      if (!group) {
        group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        group.setAttribute("data-index", String(point.i));
        group.setAttribute("class", "iui-chart-hit");
        group.setAttribute("tabindex", "0");
        group.setAttribute("role", "button");
        const hit = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        hit.setAttribute("r", "12");
        hit.setAttribute("fill", "transparent");
        const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("class", "iui-chart-dot iui-chart-mark");
        group.append(hit, dot);
        svg.appendChild(group);
      }
      const hit = group.querySelector("circle")!;
      const dot = group.querySelector(".iui-chart-dot")!;
      hit.setAttribute("cx", String(point.x));
      hit.setAttribute("cy", String(point.y));
      dot.setAttribute("cx", String(point.x));
      dot.setAttribute("cy", String(point.y));
      dot.setAttribute("r", point.i === selected ? "5.5" : "3.5");
      dot.setAttribute("fill", point.i === selected ? "var(--iui-accent)" : "var(--iui-fg)");
      group.setAttribute("aria-label", `Point ${point.i + 1}: ${point.value}`);
      group.setAttribute("aria-pressed", point.i === selected ? "true" : "false");
      if (point.i === selected) dot.classList.add("iui-pop");
      else dot.classList.remove("iui-pop");
      bindChartHit(group, point.i, onSelect);
    });
  }
}

function bindChartHit(group: Element, index: number, onSelect: (index: number) => void): void {
  const node = group as SVGElement & { _iuiSelect?: (index: number) => void; _iuiBound?: boolean };
  node._iuiSelect = onSelect;
  if (node._iuiBound) return;
  node._iuiBound = true;
  node.addEventListener("click", () => node._iuiSelect?.(index));
  node.addEventListener("keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      node._iuiSelect?.(index);
    }
  });
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[ch] ?? ch);
}

const textTweens = new WeakMap<Text, number>();

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function parseNumeric(text: string): { value: number; prefix: string; suffix: string; decimals: number } | null {
  const match = text.match(/^(\s*)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const suffix = match[3] ?? "";
  if (suffix.length > 12 || /\d/.test(suffix)) return null;
  const raw = match[2] ?? "0";
  return {
    value: Number(raw),
    prefix: match[1] ?? "",
    suffix,
    decimals: raw.includes(".") ? (raw.split(".")[1]?.length ?? 0) : 0,
  };
}

function setTextContent(node: Text, next: string): void {
  const current = node.textContent ?? "";
  if (current === next) return;
  const from = parseNumeric(current);
  const to = parseNumeric(next);
  const dragging = typeof document !== "undefined" && Boolean(document.querySelector("input.iui-slider[data-dragging='true']"));
  if (!from || !to || dragging || prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
    textTweens.delete(node);
    node.textContent = next;
    return;
  }
  const token = (textTweens.get(node) ?? 0) + 1;
  textTweens.set(node, token);
  const started = performance.now();
  const duration = 220;
  const tick = (now: number) => {
    if (textTweens.get(node) !== token) return;
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - (1 - t) ** 3;
    if (t >= 1) {
      node.textContent = next;
      return;
    }
    const value = from.value + (to.value - from.value) * eased;
    const shown = to.decimals > 0 ? value.toFixed(to.decimals) : String(Math.round(value));
    node.textContent = `${to.prefix}${shown}${to.suffix}`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function enhanceSegmented(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>(".iui-row").forEach((row) => {
    const buttons = [...row.children].filter(
      (child): child is HTMLButtonElement => child instanceof HTMLButtonElement && child.classList.contains("iui-button"),
    );
    const content = [...row.children].filter((child) => !(child instanceof HTMLElement && child.dataset.iuiDeco === "true"));
    const segmented =
      buttons.length >= 2 &&
      content.length === buttons.length &&
      buttons.some((button) => button.dataset.variant === "ghost") &&
      buttons.some((button) => button.dataset.variant !== "ghost");
    let glide = row.querySelector<HTMLElement>(":scope > .iui-glide");
    if (!segmented) {
      row.classList.remove("iui-segmented");
      glide?.remove();
      return;
    }
    row.classList.add("iui-segmented");
    if (!glide) {
      glide = document.createElement("span");
      glide.className = "iui-glide";
      glide.dataset.iuiDeco = "true";
      glide.setAttribute("aria-hidden", "true");
      row.appendChild(glide);
    }
    const active = buttons.find((button) => button.dataset.variant !== "ghost") ?? buttons[0]!;
    const rowBox = row.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    glide.style.width = `${box.width}px`;
    glide.style.height = `${box.height}px`;
    glide.style.transform = `translate(${box.left - rowBox.left}px, ${box.top - rowBox.top}px)`;
  });
}

function renderDiff(el: HTMLElement, props: RenderNode["props"]): void {
  const before = String(props.before ?? "");
  const after = String(props.after ?? "");
  const parts = diffWords(before, after);
  el.replaceChildren();
  const line = document.createElement("div");
  for (const part of parts) {
    if (part.type === "same") line.append(part.text);
    else {
      const mark = document.createElement(part.type === "add" ? "ins" : "del");
      mark.textContent = part.text;
      line.appendChild(mark);
    }
  }
  el.appendChild(line);
}

function classFor(tag: string): string {
  return `iui-${tag}`;
}

function isVoid(tag: string): boolean {
  return ["slider", "input", "image", "divider", "progress", "chart", "table", "diff", "html", "select", "icon"].includes(tag);
}

function injectStyles(cssText?: string): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = cssText ?? "";
  document.head.appendChild(style);
}

function collectThemeCss(el: HTMLElement): string {
  const root = el.closest(".iui-root") as HTMLElement | null;
  if (!root) return "";
  const styles = getComputedStyle(root);
  const names = ["--iui-font", "--iui-fg", "--iui-card", "--iui-accent", "--iui-border"];
  return names.map((name) => `${name}: ${styles.getPropertyValue(name)};`).join(" ");
}

export function createWebRenderer(container: HTMLElement, options?: WebRendererOptions): WebRenderer {
  return new WebRenderer(container, options);
}
