export type Primitive =
  | string
  | number
  | boolean
  | null
  | undefined;

export interface UINode {
  kind: "element" | "text" | "fragment";
  tag?: string;
  props: Record<string, unknown>;
  children: UINode[];
  key: string;
  text?: string;
}

export interface RenderNode {
  kind: "element" | "text" | "fragment";
  tag?: string;
  props: Record<string, Primitive | Primitive[] | Record<string, Primitive>>;
  children: RenderNode[];
  key: string;
  text?: string;
  events?: Record<string, string>;
}

export interface Renderer {
  render(tree: RenderNode): void;
  destroy?(): void;
}

export type ActionHandler = (payload: unknown) => unknown | Promise<unknown>;

export interface RuntimeOptions {
  actions?: Record<string, ActionHandler>;
  allowedActions?: string[];
  onAction?: (name: string, payload: unknown) => unknown | Promise<unknown>;
  resolveImage?: (query: string, jobId: string) => Promise<string | null> | string | null;
  extraComponents?: string[];
  onError?: (error: Error) => void;
}

export interface RuntimeSnapshot {
  source: string;
  tree: RenderNode | null;
  state: unknown[];
  error: string | null;
  streaming: boolean;
}
