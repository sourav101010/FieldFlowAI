import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { categoryKey, ConfirmButton, Loaded, PageHead, Pager, statusKey } from "../ui";
const PAGE = 20;
export const BID_COLOUR = { awaiting_approval: "q-sent", pending: "q-sent", accepted: "q-approved", rejected: "", not_approved: "" };
/** A technician's own bids, or all bids of an owner's company. */
export function Bids() {
    const { t } = useI18n();
    const { user } = useAuth();
    const isOwner = user.role === "owner";
    // The second tab: bids to approve for an owner, the company's bids for its technicians.
    const [second, setSecond] = useState(false);
    const [page, setPage] = useState(0);
    const bids = useLoad(() => api.bids({ limit: PAGE + 1, offset: page * PAGE, waiting: isOwner && second, team: !isOwner && second }), [page, second]);
    const empty = isOwner ? (second ? "no_waiting_approval" : user.is_team ? "no_team_bids" : "no_technicians_bids") : second ? "no_company_bids" : "no_my_bids";
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t(!isOwner ? "my_bids" : user.is_team ? "team_bids" : "technicians_bids") }), !user.is_solo && !(isOwner && user.is_team) && (_jsx("div", { className: "filters", children: [false, true].map((v) => (_jsx("button", { type: "button", "aria-pressed": v === second, onClick: () => { setPage(0); setSecond(v); }, children: t(v ? (isOwner ? "waiting_approval" : "company_bids") : isOwner ? "all" : "my_bids") }, String(v)))) })), _jsx(Loaded, { from: bids, children: (list) => (_jsxs(_Fragment, { children: [list.length === 0 ? _jsx("p", { className: "empty", children: t(empty) }) : (_jsx("div", { className: "panel", children: _jsx(Approvals, { bids: list.slice(0, PAGE), reload: bids.reload, readOnly: !isOwner }) })), _jsx(Pager, { page: page, hasNext: list.length > PAGE, go: setPage })] })) })] }));
}
/** Bids of a company or technician. An owner can send, hold back or take back the ones still open. */
export function Approvals({ bids, reload, readOnly }) {
    return _jsx("ul", { className: "plain", children: bids.map((b) => _jsx(Row, { bid: b, reload: reload, readOnly: readOnly }, b.id)) });
}
function Row({ bid: b, reload, readOnly }) {
    const { t, money, date } = useI18n();
    const { user } = useAuth();
    const job = "job_title" in b ? b : null;
    const isOpen = job?.job_open ?? true; // without job details this is the page of an open job
    const mine = b.technician_id === user.id;
    const link = job && (job.job_open ? `/open/${b.job_id}` : b.status === "accepted" && (mine || user.role === "owner") ? `/jobs/${b.job_id}` : null);
    return (_jsxs("li", { children: [_jsxs("span", { className: "with-avatar", children: [(!mine || !job) && _jsx(Avatar, { name: b.technician_name, picture: b.technician_picture }), _jsxs("span", { children: [_jsx("strong", { children: !job ? b.technician_name : link ? _jsx(Link, { to: link, children: job.job_title }) : job.job_title }), job && _jsxs("small", { children: [t(categoryKey(job.job_category)), !mine && ` · ${b.technician_name}`] }), job?.job_budget_bdt != null && b.status === "awaiting_approval" && _jsxs("small", { children: [t("customer_budget"), ": ", money(job.job_budget_bdt)] }), job && !job.job_cancelled && (job.job_status || job.visit_at) && _jsx("small", { children: [job.job_status && t(statusKey(job.job_status)), job.visit_at && `${t("scheduled")}: ${date(job.visit_at)}`].filter(Boolean).join(" · ") }), b.message && _jsx("small", { children: b.message })] })] }), _jsxs("span", { className: "bid-side", children: [_jsx("span", { children: _jsx("strong", { children: money(b.price_bdt) }) }), job?.job_cancelled ? _jsx("span", { className: "badge q-rejected", children: t("bid_job_cancelled") })
                        : _jsx("span", { className: `badge ${BID_COLOUR[b.status]}`, children: t(`bid_${b.status}`) })] }), !readOnly && isOpen && (b.status === "awaiting_approval" || b.status === "pending") && (_jsxs("div", { className: "row offer-actions", children: [b.status === "awaiting_approval" && (_jsx(ConfirmButton, { className: "btn primary small", label: t("approve_bid"), note: t("approve_bid_note", { name: b.technician_name }), onConfirm: () => api.approveBid(b).finally(reload) }, b.price_bdt)), _jsx(ConfirmButton, { className: "btn small", label: t(b.status === "pending" ? "take_back_bid" : "reject_bid"), onConfirm: () => api.rejectBid(b).finally(reload) }, b.status)] }))] }));
}
