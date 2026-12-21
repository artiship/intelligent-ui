import { SYSTEM_PROMPT, buildSystemPrompt } from "@intelligent-ui/core";
import { createRuntime, type RuntimeOptions, type RuntimeSnapshot } from "@intelligent-ui/runtime";
import {
  createStyledWebRenderer,
  type CustomRenderer,
  type ThemeTokens,
  type WebRenderer,
} from "@intelligent-ui/renderer-web";

export { SYSTEM_PROMPT, buildSystemPrompt };
export type { ThemeTokens, CustomRenderer, RuntimeSnapshot };

export interface MountOptions extends RuntimeOptions {
  source?: string;
  theme?: ThemeTokens;
  components?: Record<string, CustomRenderer>;
  onUpdate?: (snapshot: RuntimeSnapshot) => void;
}

export interface IntelligentUIHandle {
  setSource(source: string, streaming?: boolean): RuntimeSnapshot;
  push(chunk: string): RuntimeSnapshot;
  finish(): RuntimeSnapshot;
  getSnapshot(): RuntimeSnapshot;
  setTheme(theme: ThemeTokens): void;
  destroy(): void;
}

export function mountIntelligentUI(container: HTMLElement, options: MountOptions = {}): IntelligentUIHandle {
  const runtime = createRuntime(options);
  const renderer: WebRenderer = createStyledWebRenderer(container, {
    theme: options.theme,
    components: options.components,
    dispatch: (eventId, payload) => runtime.dispatch(eventId, payload),
  });
  runtime.attach({
    render(tree) {
      renderer.render(tree);
      options.onUpdate?.(runtime.getSnapshot());
    },
    destroy() {
      renderer.destroy();
    },
  });
  if (options.source) runtime.setSource(options.source);

  return {
    setSource(source, streaming = false) {
      const snap = runtime.setSource(source, streaming);
      options.onUpdate?.(snap);
      return snap;
    },
    push(chunk) {
      const snap = runtime.push(chunk);
      options.onUpdate?.(snap);
      return snap;
    },
    finish() {
      const snap = runtime.finish();
      options.onUpdate?.(snap);
      return snap;
    },
    getSnapshot() {
      return runtime.getSnapshot();
    },
    setTheme(theme) {
      renderer.setTheme(theme);
    },
    destroy() {
      runtime.destroy();
    },
  };
}

export class IntelligentUIElement extends HTMLElement {
  private handle: IntelligentUIHandle | null = null;

  static get observedAttributes(): string[] {
    return ["source"];
  }

  connectedCallback(): void {
    if (!this.handle) {
      this.handle = mountIntelligentUI(this, {
        source: this.getAttribute("source") ?? "",
      });
    }
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null): void {
    if (name === "source" && this.handle && value != null) this.handle.setSource(value);
  }

  disconnectedCallback(): void {
    this.handle?.destroy();
    this.handle = null;
  }

  push(chunk: string): void {
    this.handle?.push(chunk);
  }

  finish(): void {
    this.handle?.finish();
  }
}

export function defineIntelligentUIElement(tag = "intelligent-ui"): void {
  if (typeof customElements === "undefined") return;
  if (!customElements.get(tag)) customElements.define(tag, IntelligentUIElement);
}
