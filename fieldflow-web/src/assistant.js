import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { Problem } from "./ui";
const OPEN = "fieldflow:ask";
/** Opens the assistant from anywhere, with a question if one is given. */
export const askAi = (question) => window.dispatchEvent(new CustomEvent(OPEN, { detail: question }));
const QUESTIONS = ["ai_q1", "ai_q2", "ai_q3", "ai_q4"];
const KEEP = 16; // older messages are left out, so requests stay small
/** The round button in the corner and the chat it opens. The key for Gemini lives on the backend, never here. */
export function Assistant() {
    const { t, lang } = useI18n();
    const [open, setOpen] = useState(false);
    const [enabled, setEnabled] = useState(null);
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState("");
    const { busy, error, run } = useAction();
    const list = useRef(null);
    const input = useRef(null);
    const opener = useRef(null);
    const send = useRef((_) => { });
    send.current = (question) => {
        const q = question.trim();
        if (!q || busy)
            return;
        // After a failed question, asking again replaces it instead of piling up.
        const before = messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
        const next = [...before, { role: "user", text: q }];
        setMessages(next);
        setText("");
        run(async () => {
            const { reply } = await api.chat(next.slice(-KEEP), lang);
            setMessages([...next, { role: "assistant", text: reply }]);
        });
    };
    useEffect(() => {
        const show = (e) => {
            setOpen(true);
            const q = e.detail;
            if (q)
                send.current(q);
        };
        window.addEventListener(OPEN, show);
        return () => window.removeEventListener(OPEN, show);
    }, []);
    useEffect(() => {
        if (!open)
            return;
        input.current?.focus();
        api.aiConfig().then((c) => setEnabled(c.enabled)).catch(() => setEnabled(null));
    }, [open]);
    useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [messages, busy, error, open]);
    function close() {
        setOpen(false);
        setTimeout(() => opener.current?.focus());
    }
    if (!open)
        return _jsxs("button", { ref: opener, type: "button", className: "ai-button", onClick: () => setOpen(true), children: [_jsx("span", { "aria-hidden": "true", children: "\u2726" }), " ", t("ai_open")] });
    return (_jsxs("section", { className: "ai", role: "dialog", "aria-label": t("ai_name"), onKeyDown: (e) => { if (e.key === "Escape")
            close(); }, children: [_jsxs("header", { children: [_jsxs("h2", { children: [_jsx("span", { "aria-hidden": "true", children: "\u2726" }), " ", t("ai_name")] }), messages.length > 0 && _jsx("button", { type: "button", className: "link", disabled: busy, onClick: () => setMessages([]), children: t("ai_clear") }), _jsx("button", { type: "button", className: "round", "aria-label": t("close"), onClick: close, children: "\u00D7" })] }), _jsxs("div", { className: "ai-list", ref: list, "aria-live": "polite", children: [_jsx("p", { className: "ai-msg", children: t("ai_hello") }), enabled === false && _jsx("p", { className: "problem", children: t("ai_off") }), messages.length === 0 && enabled !== false && (_jsx("div", { className: "ai-ideas", children: QUESTIONS.map((k) => _jsx("button", { type: "button", onClick: () => send.current(t(k)), children: t(k) }, k)) })), messages.map((m, i) => (_jsx("p", { className: `ai-msg ${m.role === "user" ? "mine" : ""}`, children: m.text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+ /gm, "").replace(/^\* /gm, "- ") }, i))), busy && _jsx("p", { className: "ai-msg quiet", children: t("ai_thinking") }), _jsx(Problem, { error: error, retry: messages.at(-1)?.role === "user" ? () => send.current(messages.at(-1).text) : undefined })] }), _jsxs("form", { onSubmit: (e) => { e.preventDefault(); send.current(text); }, children: [_jsx("textarea", { ref: input, rows: 1, maxLength: 2000, value: text, placeholder: t("ai_placeholder"), "aria-label": t("ai_placeholder"), onChange: (e) => setText(e.target.value), onKeyDown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            send.current(text);
                        } } }), _jsx("button", { className: "btn primary", disabled: busy || !text.trim() || enabled === false, children: t("ai_send") })] })] }));
}
