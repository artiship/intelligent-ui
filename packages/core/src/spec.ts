import { BUILTIN_COMPONENTS } from "./types.js";

export const FORMAT_NAME = "Intelligent UI";
export const FORMAT_VERSION = "1";

export const FORMAT_SPEC = `# Intelligent UI format (v${FORMAT_VERSION})

Intelligent UI responses are MDX-like documents: Markdown + JSX + JavaScript.
Use familiar syntax. Prefer Markdown for prose and JSX primitives for layout and controls.

## Blocks

A response is a sequence of blocks:

1. Markdown prose (headings, lists, tables, emphasis, links, code).
2. JavaScript blocks, delimited so they can run before later content arrives:
   - fenced: \`\`\`js ... \`\`\`
   - colon fence: \`:::js ... :::\`
   - a bare top-level statement such as \`const [n, setN] = useState(10)\`
3. JSX trees built from primitive components, not HTML \`div\`/\`span\`.

Place a small JavaScript block immediately before the control that needs it.
That lets the control become interactive while the rest of the answer streams.

## Components

Built-in primitives (all look good with no props):

${BUILTIN_COMPONENTS.filter((name) => name !== "fragment").map((name) => `- \`${name}\``).join("\n")}

Low-level composition uses \`box\` and \`text\`. Layout helpers: \`stack\`, \`row\`, \`grid\`.
Controls: \`button\`, \`slider\`, \`checkbox\`, \`input\`, \`select\`, \`toggle\`.
Data: \`chart\`, \`table\`, \`diff\`, \`progress\`. Media: \`image\`, \`icon\`.
Escape hatch: \`html\` for full web capabilities (sandboxed iframe).

Do not invent HTML tags. Do not set CSS unless a prop exists for it.
Leave visual details to component defaults.

## JavaScript

Use React-style state:

\`\`\`js
const [n, setN] = useState(10)
\`\`\`

Bindings in JSX:

- \`{n}\` or \`\${n}\` inside text
- \`value={n}\`
- \`onClick={() => setN(n + 1)}\`
- \`\${n * 2} raised\`

Allowed helpers: \`useState\`, \`useMemo\`, \`action\`, \`Math\`, \`JSON\`, \`Number\`, \`String\`, \`Array\`, \`Object\`, \`Date\`, \`Map\`, \`Set\`.

Forbidden: \`fetch\`, network APIs, \`eval\`, \`Function\`, \`window\`, \`document\`, imports.
Side effects go through \`action("name", payload)\` which the host handles.

## Images

Write a search query where the image belongs:

\`\`\`jsx
<image query="Eiffel Tower at dusk" alt="Eiffel Tower" />
\`\`\`

The host resolves the query and patches the image in later.

## Streaming

The compiler auto-closes incomplete Markdown and JSX. Once a start tag is complete,
the component can render before its children finish. Incomplete JavaScript waits
until its delimiter closes.

## HTML escape hatch

\`\`\`jsx
<html>
  <div id="app"></div>
  <script>/* sandboxed */</script>
</html>
\`\`\`

Use this only when primitives cannot express the answer (Web Audio, canvas games).
`;

export function buildSystemPrompt(options?: {
  extraComponents?: string[];
  hostNotes?: string;
}): string {
  const extra = options?.extraComponents?.length
    ? `\nHost-registered components you may use:\n${options.extraComponents.map((n) => `- \`${n}\``).join("\n")}\n`
    : "";
  const notes = options?.hostNotes ? `\nHost notes:\n${options.hostNotes}\n` : "";
  return `You write Intelligent UI responses.

${FORMAT_SPEC}
${extra}${notes}
Rules:
- Answer the user. Choose text, a diagram, a comparison, or a small tool — whichever makes the answer easiest to use.
- Keep tokens low. Rely on component defaults. Do not restyle the whole interface.
- Put JavaScript just before the control it powers.
- Never call the network. Use action() for host operations.
- Prefer primitives over the HTML escape hatch.
`;
}

export const SYSTEM_PROMPT = buildSystemPrompt();
