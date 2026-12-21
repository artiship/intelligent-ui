import { describe, expect, it, vi } from "vitest";
import { mountIntelligentUI } from "../src/index.ts";

describe("vanilla mount", () => {
  it("mounts a response and preserves interaction", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const ui = mountIntelligentUI(host);
    ui.setSource(`\`\`\`js
const [n, setN] = useState(4)
\`\`\`
<button onClick={() => setN(n + 1)}>More</button>
<text>{n} bagels</text>
`);
    expect(host.textContent).toContain("4 bagels");
    host.querySelector("button")!.click();
    await vi.waitFor(() => {
      expect(host.textContent).toContain("5 bagels");
    });
    ui.destroy();
  });
});
