import { compile, StreamCompiler, type CompiledProgram } from "@intelligent-ui/core";
import { reconcile, type Patch } from "./reconcile.js";
import { executeProgram } from "./sandbox.js";
import { assignKeys, createHelpers, HookRuntime, toRenderNode } from "./tree.js";
import type { ActionHandler, RenderNode, Renderer, RuntimeOptions, RuntimeSnapshot, UINode } from "./types.js";

export class IntelligentRuntime {
  private hooks = new HookRuntime();
  private stream: StreamCompiler;
  private source = "";
  private streaming = false;
  private tree: RenderNode | null = null;
  private uiTree: UINode | null = null;
  private handlers = new Map<string, (...args: unknown[]) => unknown>();
  private handlerSeq = 0;
  private images = new Map<string, string>();
  private pendingJobs = new Set<string>();
  private error: string | null = null;
  private renderer: Renderer | null = null;
  private rendering = false;
  private queued = false;

  constructor(private readonly options: RuntimeOptions = {}) {
    this.stream = new StreamCompiler({ extraComponents: options.extraComponents });
    this.hooks.schedule = () => this.rerender();
  }

  attach(renderer: Renderer): void {
    this.renderer = renderer;
    if (this.tree) renderer.render(this.tree);
  }

  setSource(source: string, streaming = false): RuntimeSnapshot {
    this.source = source;
    this.streaming = streaming;
    this.stream = new StreamCompiler({ extraComponents: this.options.extraComponents });
    if (source) this.stream.append(source);
    if (!streaming) this.stream.finish();
    this.run(this.stream.snapshot());
    return this.getSnapshot();
  }

  push(chunk: string): RuntimeSnapshot {
    this.streaming = true;
    this.source += chunk;
    this.run(this.stream.append(chunk));
    return this.getSnapshot();
  }

  finish(): RuntimeSnapshot {
    this.streaming = false;
    this.run(this.stream.finish());
    return this.getSnapshot();
  }

  dispatch(eventId: string, payload?: unknown): void {
    const handler = this.handlers.get(eventId);
    if (!handler) return;
    try {
      handler(payload);
    } catch (err) {
      this.fail(err);
    }
  }

  getSnapshot(): RuntimeSnapshot {
    return {
      source: this.source,
      tree: this.tree,
      state: this.hooks.snapshot(),
      error: this.error,
      streaming: this.streaming,
    };
  }

  destroy(): void {
    this.renderer?.destroy?.();
    this.renderer = null;
    this.handlers.clear();
  }

  private rerender(): void {
    if (this.rendering) {
      this.queued = true;
      return;
    }
    this.run(compile(this.source, { streaming: this.streaming, extraComponents: this.options.extraComponents }));
  }

  private run(program: CompiledProgram): void {
    this.rendering = true;
    this.error = null;
    try {
      if (program.diagnostics.some((d) => d.level === "error")) {
        this.error = program.diagnostics.filter((d) => d.level === "error").map((d) => d.message).join("\n");
      }
      this.startJobs(program);
      const helpers = createHelpers(this.hooks);
      const rt = Object.freeze({
        ...helpers,
        action: (name: string, payload?: unknown) => this.invokeAction(name, payload),
      });
      this.hooks.begin();
      const result = executeProgram(program.code, rt);
      const ui = normalizeResult(result);
      assignKeys(ui);
      this.uiTree = ui;
      this.handlers = new Map();
      this.handlerSeq = 0;
      const renderTree = toRenderNode(
        ui,
        (handler) => {
          const id = `e${this.handlerSeq++}`;
          this.handlers.set(id, handler);
          return id;
        },
        (jobId) => this.images.get(jobId),
      );
      const patches: Patch[] = reconcile(this.tree, renderTree);
      this.tree = renderTree;
      if (this.renderer) this.renderer.render(renderTree);
      void patches;
    } catch (err) {
      this.fail(err);
    } finally {
      this.rendering = false;
      if (this.queued) {
        this.queued = false;
        this.rerender();
      }
    }
  }

  private startJobs(program: CompiledProgram): void {
    const resolve = this.options.resolveImage;
    if (!resolve) return;
    for (const job of program.jobs) {
      if (this.images.has(job.id) || this.pendingJobs.has(job.id)) continue;
      this.pendingJobs.add(job.id);
      Promise.resolve(resolve(job.query, job.id))
        .then((src) => {
          this.pendingJobs.delete(job.id);
          if (src) {
            this.images.set(job.id, src);
            this.rerender();
          }
        })
        .catch(() => {
          this.pendingJobs.delete(job.id);
        });
    }
  }

  private invokeAction(name: string, payload: unknown): unknown {
    if (typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_.:-]*$/.test(name)) {
      throw new Error("Invalid action name");
    }
    const allowed = this.options.allowedActions;
    if (allowed && !allowed.includes(name)) {
      throw new Error(`Action '${name}' is not allowed`);
    }
    const handler: ActionHandler | undefined = this.options.actions?.[name];
    if (handler) return handler(payload);
    if (this.options.onAction) return this.options.onAction(name, payload);
    throw new Error(`No host handler for action '${name}'`);
  }

  private fail(err: unknown): void {
    const error = err instanceof Error ? err : new Error(String(err));
    this.error = error.message;
    this.options.onError?.(error);
  }
}

function normalizeResult(result: unknown): UINode {
  if (result && typeof result === "object" && "kind" in (result as UINode)) {
    return result as UINode;
  }
  if (Array.isArray(result)) {
    return { kind: "fragment", props: {}, children: result as UINode[], key: "" };
  }
  return { kind: "text", props: {}, children: [], key: "", text: result == null ? "" : String(result) };
}

export function createRuntime(options?: RuntimeOptions): IntelligentRuntime {
  return new IntelligentRuntime(options);
}
