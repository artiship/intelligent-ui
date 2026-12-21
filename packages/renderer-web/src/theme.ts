export interface ThemeTokens {
  font?: string;
  mono?: string;
  bg?: string;
  fg?: string;
  muted?: string;
  card?: string;
  border?: string;
  accent?: string;
  accentFg?: string;
  accentSoft?: string;
  radius?: string;
  gap?: string;
  mode?: "light" | "dark";
}

const MAP: Record<keyof Omit<ThemeTokens, "mode">, string> = {
  font: "--iui-font",
  mono: "--iui-mono",
  bg: "--iui-bg",
  fg: "--iui-fg",
  muted: "--iui-muted",
  card: "--iui-card",
  border: "--iui-border",
  accent: "--iui-accent",
  accentFg: "--iui-accent-fg",
  accentSoft: "--iui-accent-soft",
  radius: "--iui-radius",
  gap: "--iui-gap",
};

export function applyTheme(element: HTMLElement, theme?: ThemeTokens): void {
  if (!theme) return;
  if (theme.mode) element.dataset.theme = theme.mode;
  for (const [key, cssVar] of Object.entries(MAP)) {
    const value = theme[key as keyof typeof MAP];
    if (value) element.style.setProperty(cssVar, value);
  }
}

export const defaultTheme: ThemeTokens = {
  accent: "#0f6e67",
  radius: "18px",
  mode: "light",
};
