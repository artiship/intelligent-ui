import { describe, expect, it } from "vitest";
import { compile, parse } from "../src/index.ts";

describe("parse", () => {
  it("parses markdown, javascript, and jsx blocks", () => {
    const source = `## Bake sale

\`\`\`js
const [n, setN] = useState(10)
\`\`\`

<box>
  <text>\${n * 2} raised</text>
  <button onClick={() => setN(n + 1)}>Sell a cookie</button>
</box>
`;
    const doc = parse(source);
    expect(doc.blocks.map((b) => b.kind)).toEqual(["markdown", "js", "jsx"]);
    const js = doc.blocks[1];
    expect(js?.kind).toBe("js");
    if (js?.kind === "js") expect(js.code).toContain("useState(10)");
    const jsx = doc.blocks[2];
    expect(jsx?.kind).toBe("jsx");
    if (jsx?.kind === "jsx") {
      expect(jsx.node.tag).toBe("box");
      expect(jsx.node.children.some((c) => c.kind === "element" && c.node.tag === "button")).toBe(true);
    }
  });

  it("accepts the article bare useState form", () => {
    const doc = parse(`## Bake sale\n\nconst [n, setN] = useState(10)\n\n<text>\${n * 2} raised</text>\n`);
    expect(doc.blocks.map((b) => b.kind)).toEqual(["markdown", "js", "jsx"]);
  });

  it("parses expression props and bindings", () => {
    const doc = parse(`<slider value={n} min={0} max={10} onChange={(e) => setN(e)} />`);
    const block = doc.blocks[0];
    expect(block?.kind).toBe("jsx");
    if (block?.kind === "jsx") {
      const value = block.node.props.find((p) => p.name === "value");
      expect(value?.value).toEqual({ kind: "expr", code: "n" });
    }
  });

  it("compiles a program that returns helper calls", () => {
    const program = compile(`## Hi\n\n\`\`\`js\nconst [n, setN] = useState(1)\n\`\`\`\n\n<text>{n}</text>\n`);
    expect(program.code).toContain("useState");
    expect(program.code).toContain('h("text"');
    expect(program.diagnostics.filter((d) => d.level === "error")).toEqual([]);
  });
});
