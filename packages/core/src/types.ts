export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface SourceSpan {
  start: number;
  end: number;
}

export type JsxPropValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "expr"; code: string }
  | { kind: "true" };

export interface JsxProp {
  name: string;
  value: JsxPropValue;
}

export type JsxChild =
  | { kind: "text"; value: string }
  | { kind: "expr"; code: string }
  | { kind: "element"; node: JsxElement }
  | { kind: "fragment"; children: JsxChild[] };

export interface JsxElement {
  tag: string;
  props: JsxProp[];
  children: JsxChild[];
  selfClosing: boolean;
  complete: boolean;
  span: SourceSpan;
}

export type Block =
  | {
      kind: "markdown";
      text: string;
      complete: boolean;
      span: SourceSpan;
    }
  | {
      kind: "js";
      code: string;
      complete: boolean;
      delimiter: "fence" | "colon" | "bare";
      span: SourceSpan;
    }
  | {
      kind: "jsx";
      node: JsxElement;
      complete: boolean;
      span: SourceSpan;
    };

export interface ParsedDocument {
  source: string;
  closedSource: string;
  blocks: Block[];
  complete: boolean;
  streaming: boolean;
}

export interface AsyncJob {
  id: string;
  type: "image";
  query: string;
  alt?: string;
}

export interface CompileDiagnostic {
  level: "error" | "warning";
  message: string;
  span?: SourceSpan;
}

export interface CompiledProgram {
  version: 1;
  source: string;
  closedSource: string;
  code: string;
  jobs: AsyncJob[];
  diagnostics: CompileDiagnostic[];
  complete: boolean;
  jsReady: boolean;
}

export interface CompileOptions {
  streaming?: boolean;
  extraComponents?: string[];
}

export interface ParseOptions {
  streaming?: boolean;
}

export const BUILTIN_COMPONENTS = [
  "box",
  "text",
  "stack",
  "row",
  "grid",
  "spacer",
  "divider",
  "heading",
  "button",
  "slider",
  "checkbox",
  "input",
  "select",
  "toggle",
  "image",
  "icon",
  "chart",
  "table",
  "diff",
  "progress",
  "badge",
  "card",
  "html",
  "fragment",
] as const;

export type BuiltinComponent = (typeof BUILTIN_COMPONENTS)[number];
