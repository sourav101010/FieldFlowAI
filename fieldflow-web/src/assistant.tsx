import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, type ChatMessage } from "./api";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { Problem } from "./ui";

const OPEN = "fieldflow:ask";
/** Opens the assistant from anywhere, with a question if one is given. */
export const askAi = (question?: string) => window.dispatchEvent(new CustomEvent(OPEN, { detail: question }));

const QUESTIONS = ["ai_q1", "ai_q2", "ai_q3", "ai_q4"] as const;
const KEEP = 16; // older messages are left out, so requests stay small

/** The round button in the corner and the chat it opens. The key for Gemini lives on the backend, never here. */
export function Assistant() {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const send = useRef((_: string) => {});

  send.current = (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    // After a failed question, asking again replaces it instead of piling up.
    const before = messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
    const next: ChatMessage[] = [...before, { role: "user", text: q }];
    setMessages(next);
    setText("");
    run(async () => {
      const { reply } = await api.chat(next.slice(-KEEP), lang);
      setMessages([...next, { role: "assistant", text: reply }]);
    });
  };

  useEffect(() => {
    const show = (e: Event) => {
      setOpen(true);
      const q = (e as CustomEvent<string | undefined>).detail;
      if (q) send.current(q);
    };
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    api.aiConfig().then((c) => setEnabled(c.enabled)).catch(() => setEnabled(null));
  }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [messages, busy, error, open]);

  function close() {
    setOpen(false);
    setTimeout(() => opener.current?.focus());
  }
  if (!open) return <button ref={opener} type="button" className="ai-button" onClick={() => setOpen(true)}><span aria-hidden="true">✦</span> {t("ai_open")}</button>;
  return (
    <section className="ai" role="dialog" aria-label={t("ai_name")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <header>
        <h2><span aria-hidden="true">✦</span> {t("ai_name")}</h2>
        {messages.length > 0 && <button type="button" className="link" disabled={busy} onClick={() => setMessages([])}>{t("ai_clear")}</button>}
        <button type="button" className="round" aria-label={t("close")} onClick={close}>×</button>
      </header>
      <div className="ai-list" ref={list} aria-live="polite">
        <p className="ai-msg">{t("ai_hello")}</p>
        {enabled === false && <p className="problem">{t("ai_off")}</p>}
        {messages.length === 0 && enabled !== false && (
          <div className="ai-ideas">{QUESTIONS.map((k) => <button key={k} type="button" onClick={() => send.current(t(k))}>{t(k)}</button>)}</div>
        )}
        {messages.map((m, i) => (
          <p key={i} className={`ai-msg ${m.role === "user" ? "mine" : ""}`}>{m.text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+ /gm, "").replace(/^\* /gm, "- ")}</p>
        ))}
        {busy && <p className="ai-msg quiet">{t("ai_thinking")}</p>}
        <Problem error={error} retry={messages.at(-1)?.role === "user" ? () => send.current(messages.at(-1)!.text) : undefined} />
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); send.current(text); }}>
        <textarea ref={input} rows={1} maxLength={2000} value={text} placeholder={t("ai_placeholder")} aria-label={t("ai_placeholder")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send.current(text); } }} />
        <button className="btn primary" disabled={busy || !text.trim() || enabled === false}>{t("ai_send")}</button>
      </form>
    </section>
  );
}
