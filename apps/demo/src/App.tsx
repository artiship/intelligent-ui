import { useEffect, useMemo, useRef, useState } from "react";
import { IntelligentUI } from "@intelligent-ui/react";
import { SYSTEM_PROMPT } from "@intelligent-ui/core";
import { ALLOWED_ACTIONS, HOST_ACTIONS, MODEL_ACTIONS, handleHostAction } from "./biData";
import { followUpSource } from "./followups";
import { SAMPLES, fallbackSource, findSample } from "./samples";
import { resolveImage } from "./resolveImage";
import { chunkText, streamLive } from "./stream";
import "./styles.css";

type Mode = "chat" | "editor";

interface Turn {
  id: number;
  prompt: string;
  source: string;
  streaming: boolean;
}

interface ActionLogEntry {
  id: number;
  name: string;
  payload: unknown;
  route: "host" | "model";
  result?: unknown;
}

export function App() {
  const [mode, setMode] = useState<Mode>("chat");
  const [prompt, setPrompt] = useState(SAMPLES[0]!.prompt);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [showSource, setShowSource] = useState(false);
  const [editor, setEditor] = useState(SAMPLES[0]!.source);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<ActionLogEntry[]>([]);
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const nextId = useRef(1);
  const nextLogId = useRef(1);
  const turnState = useRef<Record<number, unknown[]>>({});
  const busyRef = useRef(false);
  const queuedFollowUp = useRef<{ name: string; payload: unknown; state: unknown; logId: number } | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((res) => res.json())
      .then((data: { live?: boolean }) => setLive(Boolean(data.live)))
      .catch(() => setLive(false));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  const theme = useMemo(() => ({ mode: dark ? ("dark" as const) : ("light" as const) }), [dark]);

  const latest = turns[turns.length - 1];
  const latestRef = useRef<HTMLElement | null>(null);
  const logRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    latestRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length, latest?.streaming]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [log]);

  async function streamInto(id: number, source: string) {
    for await (const chunk of chunkText(source)) {
      setTurns((prev) => prev.map((turn) => (turn.id === id ? { ...turn, source: turn.source + chunk } : turn)));
    }
  }

  async function ask(text: string, actionContext?: { name: string; payload: unknown; state: unknown }) {
    const trimmed = text.trim();
    if (!trimmed || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const id = nextId.current++;
    setTurns((prev) => [...prev, { id, prompt: trimmed, source: "", streaming: true }]);
    try {
      if (live) {
        await streamLive(trimmed, (chunk) => {
          setTurns((prev) => prev.map((turn) => (turn.id === id ? { ...turn, source: turn.source + chunk } : turn)));
        }, actionContext);
      } else if (actionContext) {
        await streamInto(id, followUpSource(actionContext.name, actionContext.payload));
      } else {
        const sample = findSample(trimmed);
        await streamInto(id, sample?.source ?? fallbackSource(trimmed));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setTurns((prev) =>
        prev.map((turn) => (turn.id === id ? { ...turn, source: `<text>Could not reach the model: ${message}</text>` } : turn)),
      );
    } finally {
      setTurns((prev) => prev.map((turn) => (turn.id === id ? { ...turn, streaming: false } : turn)));
      busyRef.current = false;
      setBusy(false);
      if (actionContext) {
        setLog((prev) =>
          prev.map((entry) =>
            entry.name === actionContext.name && entry.result && typeof entry.result === "object" && "queued" in entry.result
              ? { ...entry, result: { followUp: "rendered", name: actionContext.name, state: actionContext.state } }
              : entry,
          ),
        );
      }
      const queued = queuedFollowUp.current;
      if (queued) {
        queuedFollowUp.current = null;
        void ask(`Follow up on ${queued.name}`, { name: queued.name, payload: queued.payload, state: queued.state });
      }
    }
  }

  function onTurnAction(turnId: number, name: string, payload: unknown) {
    const route = (MODEL_ACTIONS as readonly string[]).includes(name) ? "model" : "host";
    const entryId = nextLogId.current++;
    setLog((prev) => [...prev, { id: entryId, name, payload, route }]);

    if ((HOST_ACTIONS as readonly string[]).includes(name)) {
      const result = handleHostAction(name, payload);
      setLog((prev) => prev.map((entry) => (entry.id === entryId ? { ...entry, result } : entry)));
      return result;
    }

    const state = turnState.current[turnId] ?? [];
    setLog((prev) =>
      prev.map((entry) => (entry.id === entryId ? { ...entry, result: { queued: true, state } } : entry)),
    );
    if (busyRef.current) {
      queuedFollowUp.current = { name, payload, state, logId: entryId };
    } else {
      void ask(`Follow up on ${name}`, { name, payload, state });
    }
    return { queued: true };
  }

  const editorPreview = useMemo(() => editor, [editor]);

  return (
    <div className="shell">
      <header className="top">
        <div>
          <p className="eyebrow">Open-source Intelligent UI</p>
          <h1>Answers that become interfaces</h1>
        </div>
        <div className="top-actions">
          <div className="mode-switch" data-mode={mode}>
            <span className="mode-glide" aria-hidden="true" />
            <button className={mode === "chat" ? "active" : ""} onClick={() => setMode("chat")}>Chat</button>
            <button className={mode === "editor" ? "active" : ""} onClick={() => setMode("editor")}>Editor</button>
          </div>
          <button className={showSource ? "active" : ""} onClick={() => setShowSource((v) => !v)}>
            {showSource ? "Hide source" : "Show source"}
          </button>
          <button onClick={() => setDark((value) => !value)}>{dark ? "Light" : "Dark"}</button>
        </div>
      </header>

      <main className="layout" hidden={mode !== "chat"}>
          <aside className="samples">
            <p>Sample prompts</p>
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                onClick={() => {
                  setPrompt(sample.prompt);
                  void ask(sample.prompt);
                }}
              >
                {sample.prompt}
              </button>
            ))}
            <p className="hint">{live ? "Live model streaming is on." : "No API key: replaying bundled samples."}</p>
          </aside>

          <section className="chat">
            {turns.length === 0 ? (
              <div className="empty">
                <h2>Ask for a tool, a comparison, or a diagram.</h2>
                <p>Responses stream as Markdown, JSX, and JavaScript, then become interactive UI.</p>
              </div>
            ) : (
              turns.map((turn, index) => (
                <article
                  key={turn.id}
                  className="turn"
                  ref={index === turns.length - 1 ? latestRef : undefined}
                >
                  <div className="user">{turn.prompt}</div>
                  <div className={showSource ? "answer split" : "answer"} data-streaming={turn.streaming ? "true" : "false"}>
                    <IntelligentUI
                      source={turn.source}
                      streaming={turn.streaming}
                      theme={theme}
                      resolveImage={resolveImage}
                      allowedActions={[...ALLOWED_ACTIONS]}
                      onAction={(name, payload) => onTurnAction(turn.id, name, payload)}
                      onUpdate={(snapshot) => {
                        turnState.current[turn.id] = snapshot.state;
                      }}
                    />
                    {showSource ? <pre>{turn.source || "…"}</pre> : null}
                  </div>
                </article>
              ))
            )}
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                void ask(prompt);
              }}
            >
              <input value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask something" />
              <button type="submit" disabled={busy}>{busy ? "Streaming" : "Send"}</button>
            </form>
          </section>

          <aside className="action-log" ref={logRef}>
            <p>Action log</p>
            {log.length === 0 ? <p className="hint">Actions from the rendered UI appear here.</p> : null}
            {log.map((entry) => (
              <article key={entry.id} className="log-entry" data-waiting={entry.result === undefined ? "true" : "false"}>
                <strong>{entry.name}</strong>
                <span>{entry.route === "host" ? "Host handled" : "Sent to model"}</span>
                <pre>{JSON.stringify(entry.payload, null, 2)}</pre>
                {entry.result !== undefined ? <pre>{JSON.stringify(entry.result, null, 2)}</pre> : <span className="log-waiting">Waiting…</span>}
              </article>
            ))}
          </aside>
      </main>
      <main className="editor" hidden={mode !== "editor"}>
          <section>
            <div className="editor-head">
              <h2>Live editor</h2>
              <button onClick={() => setEditor(SYSTEM_PROMPT)}>Insert system prompt</button>
            </div>
            <textarea value={editor} onChange={(event) => setEditor(event.target.value)} spellCheck={false} />
          </section>
          <section className="preview">
            <h2>Preview</h2>
            <IntelligentUI
              source={editorPreview}
              theme={theme}
              resolveImage={resolveImage}
              allowedActions={[...ALLOWED_ACTIONS]}
              onAction={(name, payload) => onTurnAction(0, name, payload)}
            />
          </section>
      </main>
    </div>
  );
}
