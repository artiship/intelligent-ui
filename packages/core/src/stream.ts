import { compile } from "./compile.js";
import type { CompileOptions, CompiledProgram } from "./types.js";

export class StreamCompiler {
  private buffer = "";
  private finished = false;
  constructor(private readonly options: CompileOptions = {}) {}

  append(chunk: string): CompiledProgram {
    this.buffer += chunk;
    return this.snapshot();
  }

  finish(): CompiledProgram {
    this.finished = true;
    return this.snapshot();
  }

  snapshot(): CompiledProgram {
    return compile(this.buffer, { ...this.options, streaming: !this.finished });
  }

  get source(): string {
    return this.buffer;
  }
}

export function compileStream(chunks: Iterable<string>, options: CompileOptions = {}): CompiledProgram[] {
  const compiler = new StreamCompiler(options);
  const out: CompiledProgram[] = [];
  for (const chunk of chunks) out.push(compiler.append(chunk));
  out.push(compiler.finish());
  return out;
}
