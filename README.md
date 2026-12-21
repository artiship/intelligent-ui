# Intelligent UI

An open-source implementation of the response system described in OpenAI's engineering post [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) (December 18, 2026).

Intelligent UI lets a model answer with an interface designed for that answer: Markdown for prose, JSX primitives for layout and controls, and JavaScript for state. This repository packages that pipeline so any host app can embed it. The host supplies the model stream, the theme, and the allowed actions.

This is an independent reimplementation. It follows the architecture in the article. It is not affiliated with OpenAI, and it does not include ChatGPT's trained models, native mobile renderers, or production hardening.

## Architecture

The article describes three pieces in the response stack. This library maps them as follows:

| Article | Package | Role |
| --- | --- | --- |
| Response format | `@intelligent-ui/core` | MDX-like Markdown + JSX + JavaScript, format spec, and system prompt |
| Server-side compiler | `@intelligent-ui/core` | Auto-closes incomplete Markdown and JSX, compiles a stream into a JavaScript program, and starts image jobs from `<image query="...">` |
| Client runtime | `@intelligent-ui/runtime` | Runs the program in a sandbox, tracks `useState`, preserves state across streaming updates, and reconciles UI trees |
| Platform renderer | `@intelligent-ui/renderer-web` | Draws the same tree with web primitives and design-system defaults |
| Host embedding | `@intelligent-ui/vanilla`, `@intelligent-ui/react`, `@intelligent-ui/vue` | Mount the runtime in any web stack |

```
model tokens
    │
    ▼
compiler  ──►  JavaScript program + image jobs
    │
    ▼
sandboxed runtime  ──►  UI updates + allowed actions
    │
    ▼
renderer (web today; other platforms can consume the same tree)
```

## Packages

- `@intelligent-ui/core` — parser, streaming auto-close, compiler, sandbox analysis, format spec
- `@intelligent-ui/runtime` — execution, hooks, state preservation, reconciler, action API
- `@intelligent-ui/renderer-web` — web renderer, default styles, theme tokens, HTML escape hatch
- `@intelligent-ui/vanilla` — `mountIntelligentUI()` and the `<intelligent-ui>` custom element
- `@intelligent-ui/react` — `<IntelligentUI />`
- `@intelligent-ui/vue` — Vue 3 component
- `apps/demo` — chat demo with sample responses, source/preview toggle, and a live editor

## Install

From this monorepo:

```bash
npm install
npm run build
npm test
npm run dev
```

The demo runs at `http://localhost:4173`. It replays bundled sample responses with simulated streaming, so it works without an API key.

The demo also shows `action()`. BI samples use a labeled sample dataset. Some actions are handled by the host and update the current UI. Others are sent back to the model, or to a bundled follow-up when no API key is set. An action log shows the name, payload, and result.

To call a real model, set an OpenAI-compatible key before starting the demo:

```bash
export OPENAI_API_KEY=...
export OPENAI_BASE_URL=https://api.openai.com/v1   # optional
export OPENAI_MODEL=gpt-4o-mini                    # optional
npm run dev
```

The demo server adds the Intelligent UI system prompt and streams the model text to the browser. The library itself never talks to a model.

## Embed in a project

### Vanilla JavaScript or Web Component

```js
import { mountIntelligentUI, defineIntelligentUIElement } from "@intelligent-ui/vanilla";

const ui = mountIntelligentUI(document.getElementById("answer"), {
  theme: { accent: "#0f766e" },
  actions: {
    save: (payload) => hostSave(payload),
  },
  allowedActions: ["save"],
  resolveImage: (query) => lookupImage(query),
});

for await (const chunk of modelStream) ui.push(chunk);
ui.finish();

defineIntelligentUIElement();
```

```html
<intelligent-ui source="# Hello"></intelligent-ui>
```

### React

```jsx
import { IntelligentUI } from "@intelligent-ui/react";

<IntelligentUI
  source={source}
  streaming={isStreaming}
  theme={{ accent: "#7c3aed" }}
  actions={{ save: (payload) => hostSave(payload) }}
  allowedActions={["save"]}
  resolveImage={(query) => lookupImage(query)}
/>
```

### Vue

```vue
<script setup>
import { IntelligentUI } from "@intelligent-ui/vue";
</script>

<template>
  <IntelligentUI :source="source" :streaming="streaming" :resolve-image="lookupImage" />
</template>
```

Give the model `SYSTEM_PROMPT` or `buildSystemPrompt()` from `@intelligent-ui/core`. Any provider works: OpenAI-compatible APIs, Anthropic, a local model, or a static file. The host only needs to feed text chunks into `push()`.

## Format

A response is Markdown, delimited JavaScript, and JSX primitives.

````md
## Bake sale

```js
const [n, setN] = useState(10)
```

<card>
  <text>${n * 2} raised</text>
  <button onClick={() => setN(n + 1)}>Sell a cookie</button>
</card>
````

JavaScript may also be written as a bare `const [n, setN] = useState(10)` line, or inside `:::js` fences. Place a small JavaScript block just before the control that needs it so the control can work while the rest of the answer is still streaming.

Built-in primitives include `box`, `text`, `stack`, `row`, `grid`, `card`, `button`, `slider`, `checkbox`, `input`, `select`, `chart`, `table`, `diff`, `image`, and `html`. Components are meant to look finished with no props set.

`<image query="Eiffel Tower" />` asks the host to resolve a picture and patch it in later.

`<html>...</html>` is the escape hatch for canvas, Web Audio, or other full web capabilities. It renders in a sandboxed iframe and inherits the host theme tokens.

## Theming and custom components

```js
mountIntelligentUI(el, {
  theme: {
    mode: "dark",
    accent: "#f59e0b",
    radius: "12px",
    font: "Georgia, serif",
  },
  components: {
    sparkline: (node) => {
      const canvas = document.createElement("canvas");
      // draw node.props
      return canvas;
    },
  },
  extraComponents: ["sparkline"],
});
```

Pass the extra component names into `buildSystemPrompt({ extraComponents: ["sparkline"] })` so the model knows it may use them.

The default web theme is intentionally quiet: hairline borders, soft cards, and short motion. New pieces rise in, numbers tween when they change, progress and charts ease to the next value, and `prefers-reduced-motion` turns movement into a fade. Pass `theme={{ mode: "dark" }}` for the dark palette.

## Security model

Model-authored JavaScript runs with a restricted bridge:

- `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `window`, `document`, `eval`, and imports are rejected
- the only side effect is `action(name, payload)`, and the host decides which names exist
- HTML escape-hatch content runs in an iframe with `sandbox="allow-scripts"` and no same-origin access
- image lookup is performed by the host, not by the model program

This is a practical sandbox for embedding, not a substitute for a browser-grade isolate or a full red-team program.

## Streaming and state

While tokens arrive, the compiler supplies implicit end tags once a start tag is complete, and it closes unfinished Markdown. Incomplete start tags and unfinished JavaScript blocks wait. If the user moves a slider, later chunks reuse the same `useState` slots, so the control stays where the user left it.

## Limitations

- The web renderer is the only renderer in this release. The runtime emits a serializable tree so a native renderer can be added later.
- The format is inferred from the public article. OpenAI has not published the exact ChatGPT grammar, component list, or compiler output.
- Conditional UI is expressed with state, `hidden`, or host actions. JSX inside arbitrary JavaScript expressions is limited.
- The sandbox blocks known escape hatches. It does not claim the same isolation as ChatGPT's production runtime.
- Native mobile views, maps, and platform navigation are out of scope.

## 中文说明

这是 OpenAI Intelligent UI 的开源实现，做成可嵌入任何项目的库，而不是绑定某一个产品的独立应用。

- 宿主应用提供模型输出流、主题和允许的 action。
- 核心包负责解析、流式补全标签、编译。
- 运行时在沙箱中执行，并在流式更新时保留滑块等控件状态。
- Web 渲染器提供默认样式；React、Vue 和原生 JavaScript 都可以接入。
- 演示应用无需 API key，会回放内置示例；设置 `OPENAI_API_KEY` 后可改为真实模型流式输出。
- 演示里的 BI 示例使用标注过的示例数据。部分 `action()` 由宿主直接返回数据或保存确认，部分会把操作交回模型并追加下一条界面回答。

## License

MITNC-1.0 (MIT + No Claude)
