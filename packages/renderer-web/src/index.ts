import { cssText } from "./css-text.js";
import { WebRenderer, createWebRenderer, type CustomRenderer, type WebRendererOptions } from "./renderer.js";
import { applyTheme, defaultTheme, type ThemeTokens } from "./theme.js";

export { WebRenderer, createWebRenderer, applyTheme, defaultTheme };
export type { CustomRenderer, WebRendererOptions, ThemeTokens };
export { cssText as intelligentUiCss };

export function ensureIntelligentUiStyles(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById("intelligent-ui-styles")) return;
  const style = document.createElement("style");
  style.id = "intelligent-ui-styles";
  style.textContent = cssText;
  document.head.appendChild(style);
}

export function createStyledWebRenderer(container: HTMLElement, options: WebRendererOptions = {}): WebRenderer {
  ensureIntelligentUiStyles();
  return createWebRenderer(container, { ...options, cssText });
}
