import { describe, expect, it } from "vitest";
import { autoClose, compile, parse, StreamCompiler } from "../src/index.ts";

describe("streaming auto-close", () => {
  it("closes incomplete jsx once the start tag is complete", () => {
    const closed = autoClose("## Hello\n\n<box>\n  <text>Hi");
    expect(closed).toContain("</text>");
    expect(closed).toContain("</box>");
    const doc = parse("## Hello\n\n<box>\n  <text>Hi", { streaming: true });
    const jsx = doc.blocks.find((b) => b.kind === "jsx");
    expect(jsx?.kind).toBe("jsx");
    if (jsx?.kind === "jsx") {
      expect(jsx.node.tag).toBe("box");
      expect(jsx.node.complete).toBe(true);
    }
  });

  it("drops an incomplete start tag", () => {
    const closed = autoClose("<box>\n  <slid");
    expect(closed).toContain("<box>");
    expect(closed).toContain("</box>");
    expect(closed).not.toContain("<slid");
  });

  it("closes unclosed markdown emphasis", () => {
    expect(autoClose("Hello **world")).toBe("Hello **world**");
  });

  it("does not execute an unfinished javascript fence", () => {
    const program = compile("```js\nconst [n, setN] = useState(1", { streaming: true });
    expect(program.jsReady).toBe(false);
    expect(program.code).not.toContain("useState(1)");
  });

  it("renders a control after its javascript block closes mid-stream", () => {
    const compiler = new StreamCompiler();
    compiler.append("```js\nconst [n, setN] = useState(3)\n```\n");
    const mid = compiler.append("<button onClick={() => setN(n + 1)}>Add</button>");
    expect(mid.jsReady).toBe(true);
    expect(mid.code).toContain("useState(3)");
    expect(mid.code).toContain('h("button"');
    expect(mid.closedSource).toContain("</button>");
  });

  it("extracts an image job from a query prop", () => {
    const program = compile(`<image query="Eiffel Tower" alt="Eiffel Tower" />`);
    expect(program.jobs).toHaveLength(1);
    expect(program.jobs[0]?.query).toBe("Eiffel Tower");
  });
});
