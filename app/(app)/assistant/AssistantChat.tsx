"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkle } from "lucide-react";
import { BackButton } from "@/components/ui";

type Msg = { role: "user" | "assistant"; content: string };

/** Turns **bold** into <strong>; everything else stays plain text. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith("**") && p.endsWith("**") && p.length > 4
    ? <strong key={i}>{p.slice(2, -2)}</strong>
    : <Fragment key={i}>{p}</Fragment>)}</>;
}

export default function AssistantChat({ firstName, suggestions, initial }: { firstName: string; suggestions: string[]; initial: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const history: Msg[] = [...msgs, { role: "user", content: question }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setText("");
    setBusy(true);
    const put = (content: string) => setMsgs(m => [...m.slice(0, -1), { role: "assistant", content }]);
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        put(j.error || "I couldn't answer just now. Please try again.");
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        put(acc);
      }
      if (!acc.trim()) put("I couldn't answer just now. Please try again.");
    } catch {
      put("You seem to be offline. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const last = msgs[msgs.length - 1];
  return (
    <div className="c-chat">
      <header className="c-chat-head">
        <BackButton />
        <span className="c-icon-tile" style={{ background: "var(--c-green)", color: "#fff" }}><Sparkle size={18} /></span>
        <div className="c-grow">
          <div className="c-h3" style={{ fontSize: 17 }}>Celeray assistant</div>
          <div className="c-tiny">Explains terms, writes wishes, plans ajo</div>
        </div>
      </header>

      <main className="c-chat-body">
        {msgs.length === 0 && (
          <div className="c-bubble">
            {firstName ? `Hi ${firstName}. ` : "Hi. "}I can explain your loans in plain words, write a wish for someone, or help you plan your ajo savings. What would you like?
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`c-bubble${m.role === "user" ? " mine" : ""}`} style={{ padding: "10px 14px", fontSize: 14.5, lineHeight: 1.45 }}>
            {m.content ? <Rich text={m.content} /> : <span className="c-small">Thinking…</span>}
          </div>
        ))}
        {!busy && (msgs.length === 0 || last?.role === "assistant") && (
          <div className="c-chips" style={{ flexWrap: "wrap", marginTop: 4 }}>
            {(msgs.length === 0 ? suggestions : suggestions.slice(0, 3)).map(s => (
              <button key={s} type="button" className="c-chip" onClick={() => ask(s)}>{s}</button>
            ))}
          </div>
        )}
        <div className="c-tiny" style={{ textAlign: "center", marginTop: 6 }}>
          The assistant can make mistakes. It can&apos;t move money or sign anything for you.
        </div>
        <div ref={end} />
      </main>

      <form className="c-composer" onSubmit={e => { e.preventDefault(); ask(text); }}>
        <div>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Ask the assistant" maxLength={2000} aria-label="Ask the assistant" />
          <button type="submit" className="c-icon-btn" disabled={busy || !text.trim()} aria-label="Send"
            style={{ background: "var(--c-green)", color: "#fff", opacity: busy || !text.trim() ? .5 : 1 }}>
            <ArrowUp size={20} />
          </button>
        </div>
      </form>
    </div>
  );
}
