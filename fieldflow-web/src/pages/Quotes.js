import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, Problem, QuoteBadge, toNumber } from "../ui";
export function Quotes({ job }) {
    const { t, lang } = useI18n();
    const { user } = useAuth();
    const isOwner = user.role === "owner" || user.is_solo; // an independent technician quotes their own jobs
    const cancelled = job.status === "cancelled";
    const quotes = useLoad(() => api.quotes(job.id), [job.id]);
    const [editing, setEditing] = useState(null);
    const [draft, setDraft] = useState();
    const ai = useAction();
    const start = (items) => { setDraft(items); setEditing("new"); };
    async function save(items) {
        if (editing === "new")
            await api.createQuote(job.id, items, lang);
        else
            await api.updateQuote(editing, items);
        setEditing(null);
        await quotes.reload();
    }
    // While a customer is still choosing between bids, an empty quotes box would only confuse.
    if (user.role === "customer" && job.status === "new" && !quotes.data?.length)
        return null;
    return (_jsxs("section", { className: "panel", children: [_jsxs("div", { className: "panel-head", children: [_jsx("h2", { children: t("quotes") }), isOwner && !cancelled && editing === null && (_jsxs("div", { className: "row", children: [_jsxs("button", { className: "btn small primary", disabled: ai.busy, onClick: () => ai.run(async () => start((await api.draftQuote(job.id, lang)).items)), children: ["\u2726 ", t(ai.busy ? "ai_drafting" : "ai_draft")] }), _jsx("button", { className: "btn small", disabled: ai.busy, onClick: () => start(), children: t("new_quote") })] }))] }), _jsx(Problem, { error: ai.error }), editing === "new" && draft && _jsx("p", { className: "notice", children: t("ai_draft_check") }), editing === "new" && _jsx(Editor, { initial: draft, save: save, cancel: () => setEditing(null) }), _jsx(Loaded, { from: quotes, children: (list) => list.length === 0
                    ? editing === null && _jsx("p", { className: "quiet", children: t(user.role === "customer" ? "no_quotes_customer" : "no_quotes_owner") })
                    : [...list].reverse().map((q) => editing === q.id
                        ? _jsx(Editor, { initial: q.items, save: save, cancel: () => setEditing(null) }, q.id)
                        : _jsx(QuoteView, { quote: q, job: job, reload: quotes.reload, edit: () => setEditing(q.id) }, q.id)) })] }));
}
function QuoteView({ quote, job, reload, edit }) {
    const { t, money, num, date } = useI18n();
    const { user } = useAuth();
    const isOwner = user.role === "owner" || user.is_solo;
    const role = user.role;
    const cancelled = job.status === "cancelled";
    return (_jsxs("article", { className: "quote", children: [_jsxs("header", { children: [_jsx("h3", { children: t("quote_no", { id: num(quote.id) }) }), _jsx(QuoteBadge, { status: quote.status }), _jsx("span", { className: "quiet", children: date(quote.decided_at ?? quote.created_at) })] }), _jsx("div", { className: "scroll", children: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: t("item") }), _jsx("th", { className: "n", children: t("quantity") }), _jsx("th", { className: "n", children: t("unit_price") }), _jsx("th", { className: "n", children: t("amount") })] }) }), _jsx("tbody", { children: quote.items.map((i) => (_jsxs("tr", { children: [_jsx("td", { children: i.description }), _jsx("td", { className: "n", children: num(i.quantity) }), _jsx("td", { className: "n", children: money(i.unit_price_bdt) }), _jsx("td", { className: "n", children: money(i.line_total_bdt) })] }, i.id))) }), _jsx("tfoot", { children: _jsxs("tr", { children: [_jsx("th", { colSpan: 3, children: t("total") }), _jsx("td", { className: "n", children: money(quote.total_bdt) })] }) })] }) }), isOwner && !cancelled && quote.status === "draft" && (_jsxs("div", { className: "row", children: [job.customer_id !== null && (_jsx(ConfirmButton, { className: "btn primary", label: t("send_to_customer"), note: t("send_no_edit"), onConfirm: () => api.sendQuote(quote.id).finally(reload) })), _jsx("button", { className: "btn", onClick: edit, children: t("edit") }), job.customer_id === null && _jsx("p", { className: "hint", children: t("cannot_send") })] })), role === "customer" && !cancelled && quote.status === "sent" && (_jsxs("div", { className: "row", children: [_jsx(ConfirmButton, { className: "btn primary", label: t("approve"), note: t("status_no_undo"), onConfirm: () => api.decideQuote(quote.id, "approve").finally(reload) }), _jsx(ConfirmButton, { label: t("reject"), note: t("status_no_undo"), onConfirm: () => api.decideQuote(quote.id, "reject").finally(reload) })] }))] }));
}
function toItem(row) {
    const item = { description: row.description.trim(), quantity: toNumber(row.quantity), unit_price_bdt: toNumber(row.price) };
    const ok = item.description && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 10_000
        && item.unit_price_bdt <= 99_999_999.99;
    return ok ? item : null;
}
let nextKey = 0;
const blankRow = () => ({ key: nextKey++, description: "", quantity: "1", price: "" });
function Editor({ initial, save, cancel }) {
    const { t, money, num } = useI18n();
    const [rows, setRows] = useState(() => initial
        ? initial.map((i) => ({ key: nextKey++, description: i.description, quantity: String(i.quantity), price: String(i.unit_price_bdt) }))
        : [blankRow()]);
    const [invalid, setInvalid] = useState(false);
    const { busy, error, run } = useAction();
    const items = rows.map(toItem);
    const total = items.reduce((sum, i) => sum + (i ? Math.round(i.quantity * i.unit_price_bdt * 100) : 0), 0) / 100;
    const change = (key, part) => {
        setInvalid(false);
        setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
    };
    function submit(e) {
        e.preventDefault();
        const ready = items.filter((i) => i !== null);
        setInvalid(ready.length < rows.length);
        if (ready.length === rows.length)
            run(() => save(ready));
    }
    return (_jsxs("form", { className: "quote editor", onSubmit: submit, children: [_jsxs("div", { className: "editor-row editor-labels", "aria-hidden": "true", children: [_jsx("span", { children: t("item") }), _jsx("span", { children: t("quantity") }), _jsx("span", { children: t("unit_price") }), _jsx("span", {})] }), rows.map((r, index) => (_jsxs("div", { className: "editor-row", children: [_jsx("input", { "aria-label": t("item"), placeholder: t("item"), maxLength: 255, value: r.description, "aria-invalid": invalid && !items[index], onChange: (e) => change(r.key, { description: e.target.value }) }), _jsx("input", { "aria-label": t("quantity"), placeholder: t("quantity"), inputMode: "numeric", value: r.quantity, "aria-invalid": invalid && !items[index], onChange: (e) => change(r.key, { quantity: e.target.value }) }), _jsx("input", { "aria-label": t("unit_price"), placeholder: t("unit_price"), inputMode: "decimal", value: r.price, "aria-invalid": invalid && !items[index], onChange: (e) => change(r.key, { price: e.target.value }) }), _jsx("button", { type: "button", className: "btn small", "aria-label": t("remove_item", { n: num(index + 1) }), disabled: rows.length === 1, onClick: () => setRows(rows.filter((x) => x.key !== r.key)), children: "\u00D7" })] }, r.key))), _jsxs("div", { className: "editor-foot", children: [_jsx("button", { type: "button", className: "btn small", disabled: rows.length >= 100, onClick: () => setRows([...rows, blankRow()]), children: t("add_item") }), _jsxs("strong", { children: [t("total"), ": ", money(total)] })] }), invalid && _jsx("p", { className: "problem", role: "alert", children: t("bad_items") }), _jsx(Problem, { error: error }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn primary", disabled: busy, children: t("save_draft") }), _jsx("button", { type: "button", className: "btn", onClick: cancel, children: t("cancel") })] })] }));
}
