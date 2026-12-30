import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from "react";
import { Link } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Field, Loaded, Problem, Record } from "../ui";
import { BID_COLOUR } from "./Bids";
/** The bids on one job. The customer who posted it can accept one. */
export function JobBids({ job, reload }) {
    const { t } = useI18n();
    const { user } = useAuth();
    const isCustomer = user.role === "customer";
    const bids = useLoad(() => api.jobBids(job.id), [job.id, job.status]);
    const refresh = async () => { await Promise.all([bids.reload(), reload()]); };
    const deciding = isCustomer && job.status === "new";
    if (!deciding && !bids.data?.length)
        return null;
    return (_jsxs("section", { className: `panel ${deciding && bids.data?.length ? "attention" : ""}`, children: [_jsx("h2", { children: t("bids") }), _jsx(Loaded, { from: bids, children: (list) => list.length === 0 ? _jsx("p", { className: "quiet", children: t("waiting_for_bids") }) : (_jsx("ul", { className: "plain", children: list.map((b) => _jsx(OfferRow, { bid: b, budget: job.budget_bdt, deciding: deciding, refresh: refresh }, b.id)) })) })] }));
}
function OfferRow({ bid, budget, deciding, refresh }) {
    const { t, money } = useI18n();
    const [note, setNote] = useState("");
    const noteId = useId();
    const diff = budget === null ? 0 : bid.price_bdt - budget;
    const open = deciding && bid.status === "pending";
    return (_jsxs("li", { className: "offer", children: [_jsxs("span", { className: "with-avatar", children: [_jsx(Avatar, { name: bid.technician_name, picture: bid.technician_picture, size: 52 }), _jsxs("span", { children: [_jsx(Link, { to: `/technicians/${bid.technician_id}`, children: _jsx("strong", { children: bid.technician_name }) }), _jsx("small", { children: bid.business_name }), _jsx("small", { children: _jsx(Record, { of: bid }) })] })] }), _jsxs("span", { className: "bid-side", children: [_jsx("span", { children: _jsx("strong", { className: "price", children: money(bid.price_bdt) }) }), !open && _jsx("span", { className: `badge ${BID_COLOUR[bid.status]}`, children: t(`bid_${bid.status}`) })] }), budget !== null && open && (_jsx("p", { className: `compare ${diff > 0 ? "above" : ""}`, children: diff === 0 ? t("same_as_budget") : t(diff > 0 ? "above_budget" : "below_budget", { diff: money(Math.abs(diff)) }) })), bid.message && _jsx("p", { className: "prose", children: bid.message }), open && _jsxs("div", { className: "row offer-actions", children: [_jsx(ConfirmButton, { className: "btn primary small", label: t("accept_bid"), note: `${budget !== null && diff !== 0 ? `${t("different_price", { price: money(bid.price_bdt), budget: money(budget) })} ` : ""}${t("accept_no_undo")}`, onConfirm: () => api.acceptBid(bid, note.trim() || undefined).finally(refresh), children: _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: noteId, children: t("note_optional") }), _jsx("textarea", { id: noteId, rows: 2, maxLength: 1000, placeholder: t("note_hint"), value: note, onChange: (e) => setNote(e.target.value) })] }) }, bid.price_bdt), _jsx(ConfirmButton, { className: "btn small", label: t("decline_bid"), note: t("decline_note"), onConfirm: () => api.declineBid(bid).finally(refresh) })] })] }));
}
/** Lets the customer tell the chosen technician something more. */
export function CustomerNote({ job, reload }) {
    const { t } = useI18n();
    const [saved, setSaved] = useState(false);
    const { formProps, error, busy } = useForm(async (v) => {
        setSaved(false);
        await api.setNote(job.id, v.note);
        setSaved(true);
        await reload();
    });
    return (_jsx("section", { className: "panel", children: _jsxs("form", { ...formProps, onChange: () => setSaved(false), children: [_jsx(Field, { multiline: true, label: t("your_note"), name: "note", rows: 3, maxLength: 1000, hint: t("note_hint"), defaultValue: job.customer_note ?? "" }), saved && _jsx("p", { className: "notice", role: "status", children: t("note_saved") }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn", disabled: busy, children: t("save_note") })] }) }));
}
