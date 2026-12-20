"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Mode = "game" | "agent";
type ChatItem = { role: "user" | "assistant"; content: string; activity?: string[] };

const MODELS = [
  { id: "z-ai/glm-5.3:free", label: "GLM 5.3 · Free" },
  { id: "nvidia/nemotron-3.5-super-vl:free", label: "Nemotron 3.5 · Free" },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B · Free" },
];

const STARTER_PROMPT =
  "Build a colorful browser arcade game where a little robot catches falling stars. Add a score, increasing difficulty, keyboard controls, and a restart button.";

function extractHtml(text: string) {
  const fenced = text.match(/```(?:html)?\s*([\s\S]*?)```/i);
  return (fenced?.[1] || text).trim();
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("game");
  const [engine, setEngine] = useState("HTML Canvas");
  const [genre, setGenre] = useState("Arcade");
  const [model, setModel] = useState(MODELS[0].id);
  const [prompt, setPrompt] = useState(STARTER_PROMPT);
  const [useTools, setUseTools] = useState(true);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [gameHtml, setGameHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTab, setActiveTab] = useState<"preview" | "code">("preview");

  useEffect(() => {
    const saved = window.localStorage.getItem("gameforge-game");
    if (saved) setGameHtml(saved);
  }, []);

  const statusLabel = useMemo(() => busy ? "Agent is working" : "Ready for your next idea", [busy]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || busy) return;
    const submitted = prompt.trim();
    setError("");
    setNotice("");
    setBusy(true);
    if (mode === "agent") setMessages((items) => [...items, { role: "user", content: submitted }]);

    try {
      const apiBase = process.env.NEXT_PUBLIC_AGENT_API_URL?.replace(/\/+$/, "");
      const response = await fetch(apiBase ? `${apiBase}/api/agent` : "/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: submitted, mode, engine, genre, model, useTools }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result
          ? String(result.error)
          : `Request failed (${response.status}).`;
        throw new Error(message);
      }
      if (typeof result !== "object" || result === null || !("content" in result) || typeof result.content !== "string") {
        throw new Error("The agent returned an invalid response.");
      }
      const content = result.content;
      const activity = "activity" in result && Array.isArray(result.activity)
        ? result.activity.map(String)
        : [];

      if (mode === "game") {
        const html = extractHtml(content);
        if (!/<(?:!doctype|html|canvas|body)\b/i.test(html)) {
          throw new Error("The agent did not return an HTML game. Try a more specific prompt.");
        }
        setGameHtml(html);
        window.localStorage.setItem("gameforge-game", html);
        setActiveTab("preview");
        setNotice("Prototype generated and saved in this browser.");
      } else {
        setMessages((items) => [...items, {
          role: "assistant",
          content,
          activity,
        }]);
      }
      setPrompt("");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Something went wrong.";
      setError(message);
      if (mode === "agent") {
        setMessages((items) => items[items.length - 1]?.role === "user" ? items.slice(0, -1) : items);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyGame() {
    try {
      await navigator.clipboard.writeText(gameHtml);
      setNotice("Game code copied.");
    } catch {
      setError("Clipboard access was denied by your browser.");
    }
  }

  function downloadGame() {
    if (!gameHtml) return;
    const url = URL.createObjectURL(new Blob([gameHtml], { type: "text/html" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "gameforge-prototype.html";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Downloaded gameforge-prototype.html.");
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="GameForge home">
          <span className="brand-mark">G</span>
          <span>gameforge<span className="brand-dot">.</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <button className={`side-link ${mode === "game" ? "selected" : ""}`} onClick={() => setMode("game")}>
          <span className="side-icon">◈</span> Game studio
        </button>
        <button className={`side-link ${mode === "agent" ? "selected" : ""}`} onClick={() => setMode("agent")}>
          <span className="side-icon">✳</span> Core agent
        </button>
        <div className="sidebar-bottom">
          <div className="avatar">GF</div>
          <div><strong>Local workspace</strong><small>Private by default</small></div>
          <span className="online-dot" />
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{mode === "game" ? "Game studio" : "Core agent"}</strong></div>
          <div className="top-actions">
            <span className="status-indicator"><i /> {statusLabel}</span>
            <button className="top-icon" title="Keyboard shortcuts" aria-label="Keyboard shortcuts">⌘</button>
          </div>
        </header>

        <div className="content">
          <section className="intro">
            <div className="eyebrow"><span className="sparkle">✦</span> YOUR AI GAME DEVELOPMENT STUDIO</div>
            <h1>{mode === "game" ? <>From idea to <span>playable.</span></> : <>A smarter way to <span>build.</span></>}</h1>
            <p>{mode === "game"
              ? "Describe your game. Your AI partner will turn it into a playable browser prototype."
              : "Research ideas, explore open-source projects, and work through your next build with an AI agent."}</p>
          </section>

          <section className={`workbench ${mode === "agent" ? "agent-mode" : ""}`}>
            <div className="workbench-main">
              <div className="panel-heading">
                <div className="panel-icon">{mode === "game" ? "◈" : "✳"}</div>
                <div><h2>{mode === "game" ? "Game builder" : "Core agent"}</h2><p>{mode === "game" ? "Set the direction. Let the agent handle the first draft." : "Ask anything about your game or app project."}</p></div>
                <span className="live-badge"><i /> AI READY</span>
              </div>

              {mode === "game" ? (
                <div className="settings-row">
                  <label>ENGINE<select value={engine} onChange={(e) => setEngine(e.target.value)}><option>HTML Canvas</option><option>Phaser 3</option><option>Vanilla JavaScript</option></select></label>
                  <label>GENRE<select value={genre} onChange={(e) => setGenre(e.target.value)}><option>Arcade</option><option>Platformer</option><option>Puzzle</option><option>RPG</option><option>Endless runner</option></select></label>
                  <label>MODEL<select value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
                </div>
              ) : (
                <div className="settings-row agent-settings">
                  <label>MODEL<select value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
                  <label className="tools-toggle"><span>AGENT TOOLS</span><span className="toggle-wrap"><input type="checkbox" checked={useTools} onChange={(e) => setUseTools(e.target.checked)} /><i /></span><small>{useTools ? "Web + GitHub search" : "Tools disabled"}</small></label>
                </div>
              )}

              {mode === "agent" && (
                <div className="conversation" aria-live="polite">
                  {messages.length === 0 ? (
                    <div className="empty-chat"><span>✦</span><strong>Your build partner is ready.</strong><p>Try asking for a feature plan, a code review, or a few game ideas.</p></div>
                  ) : messages.map((message, index) => (
                    <article className={`message ${message.role}`} key={`${index}-${message.role}`}>
                      <div className="message-label">{message.role === "user" ? "YOU" : "GAMEFORGE AGENT"}</div>
                      <p>{message.content}</p>
                      {message.activity?.length ? <div className="activity">{[...new Set(message.activity)].map((item) => <span key={item}>↗ {item}</span>)}</div> : null}
                    </article>
                  ))}
                  {busy && <div className="thinking"><span /><span /><span /> Agent is thinking…</div>}
                </div>
              )}

              <form className="prompt-form" onSubmit={submit}>
                <label className="prompt-label" htmlFor="prompt">{mode === "game" ? "YOUR GAME IDEA" : "MESSAGE YOUR AGENT"}</label>
                <textarea id="prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }} maxLength={12000} placeholder={mode === "game" ? "A cozy puzzle game about..." : "Ask your agent to research, plan, or build..."} rows={4} />
                <div className="prompt-footer">
                  <span><span className="hint-icon">↵</span> Enter to run · Shift + Enter for a new line</span>
                  <button type="submit" className="generate-button" disabled={busy || !prompt.trim()}>
                    {busy ? <><span className="button-spinner" /> Working</> : <>{mode === "game" ? "Build prototype" : "Run agent"} <span>↗</span></>}
                  </button>
                </div>
              </form>
              {error && <div className="feedback error" role="alert">⚠ {error}</div>}
              {notice && <div className="feedback success" role="status">✓ {notice}</div>}
            </div>

            {mode === "game" ? (
              <section className="preview-panel">
                <div className="preview-top">
                  <div><span className="preview-led" /> <strong>LIVE PREVIEW</strong></div>
                  {gameHtml && <div className="preview-controls">
                    <button className={`tab-button ${activeTab === "preview" ? "active" : ""}`} onClick={() => setActiveTab("preview")}>Preview</button>
                    <button className={`tab-button ${activeTab === "code" ? "active" : ""}`} onClick={() => setActiveTab("code")}>Code</button>
                  </div>}
                </div>
                {gameHtml ? (
                  activeTab === "preview" ? (
                    <iframe className="game-frame" title="Generated game preview" sandbox="allow-scripts" srcDoc={gameHtml} />
                  ) : (
                    <pre className="code-preview"><code>{gameHtml}</code></pre>
                  )
                ) : (
                  <div className="preview-empty">
                    <div className="orbit"><span>✦</span><i /><b /></div>
                    <strong>Your game appears here</strong>
                    <p>Write a prompt and hit build.<br />A playable prototype is one idea away.</p>
                    <div className="empty-chips"><span>ONE FILE</span><span>NO SETUP</span><span>INSTANT PREVIEW</span></div>
                  </div>
                )}
                <div className="preview-bottom">
                  <span>{gameHtml ? "Sandboxed local preview" : "Waiting for your first build"}</span>
                  <div>
                    <button onClick={copyGame} disabled={!gameHtml}>Copy code</button>
                    <button onClick={downloadGame} disabled={!gameHtml}>↓ Export</button>
                  </div>
                </div>
              </section>
            ) : (
              <aside className="agent-aside">
                <div className="aside-glow">✳</div>
                <span className="aside-eyebrow">BUILT FOR MAKERS</span>
                <h3>Good ideas<br />get built here.</h3>
                <p>Your agent can research open-source game projects and look up answers while you focus on making.</p>
                <div className="capability"><span>⌕</span><div><strong>Web research</strong><small>Find useful references</small></div><i /></div>
                <div className="capability"><span>⌘</span><div><strong>GitHub discovery</strong><small>Explore game templates</small></div><i /></div>
                <div className="aside-note">Your API key stays on the server.<br />Prompts are not saved to an account.</div>
              </aside>
            )}
          </section>

          <section className="bottom-row">
            <div className="tip-card"><div className="tip-icon">✦</div><div><strong>Make it yours</strong><p>Tell the agent about the mood, controls, and little details that make your game special.</p></div><span className="tip-arrow">↗</span></div>
            <div className="privacy-card"><span className="shield">◇</span><div><strong>Private by default</strong><p>Prototype stored only in this browser</p></div><span className="privacy-status">LOCAL</span></div>
          </section>
          <footer className="footer"><span>GAMEFORGE <b>·</b> YOUR IDEA, YOUR GAME</span><span>MADE FOR PLAY <i>✦</i></span></footer>
        </div>
      </section>
    </main>
  );
}
