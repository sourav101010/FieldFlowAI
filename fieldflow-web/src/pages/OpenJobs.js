import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { api, ApiError } from "../api";
import { needsApproval as asksOwner, ownerWorks } from "../accounts";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { whereIs } from "../locations";
import { Gallery, Thumb } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, PageHead, Pager, Problem, toNumber, useBidCount } from "../ui";
import { Approvals, BID_COLOUR } from "./Bids";
import { BidNotice } from "./Plan";
const PAGE = 20;
export function OpenJobs() {
    const { t } = useI18n();
    const [params, setParams] = useSearchParams();
    const ignored = params.has("ignored");
    const [page, setPage] = useState(0);
    const [place, setPlace] = useState(null);
    const jobs = useLoad(() => api.openJobs({ ignored, limit: PAGE + 1, offset: page * PAGE, location: place?.id }), [ignored, page, place?.id]);
    const user = useAuth().user;
    const inCompany = (user.role === "technician" && !user.is_solo) || ownerWorks(user);
    const toTake = useLoad(async () => inCompany ? api.jobsToTake() : [], [inCompany, user.business_id]);
    const mine = new Set(toTake.data?.map((j) => j.id)); // shown in their own list above
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("open_jobs") }), _jsx(BidNotice, {}), !ignored && !!toTake.data?.length && (_jsxs("section", { className: "lead", children: [_jsx("h2", { children: t("to_take") }), _jsx("p", { className: "quiet", children: t("to_take_t") }), _jsx("ul", { className: "cards", children: toTake.data.map((j) => _jsx(TakeCard, { job: j, reload: toTake.reload }, j.id)) })] })), _jsx("div", { className: "filters", children: [false, true].map((v) => (_jsx("button", { type: "button", "aria-pressed": v === ignored, onClick: () => { setPage(0); setParams(v ? { ignored: "1" } : {}); }, children: t(v ? "ignored_jobs" : "available") }, String(v)))) }), _jsx("div", { className: "place", children: _jsx(LocationPicker, { value: place, empty: t("all_bangladesh"), onClear: () => { setPage(0); setPlace(null); }, onPick: (l) => { setPage(0); setPlace(l); } }) }), _jsx(Loaded, { from: jobs, children: (list) => (_jsxs(_Fragment, { children: [list.every((j) => !ignored && mine.has(j.id))
                            ? _jsx("p", { className: "empty", children: t(ignored ? "no_ignored" : "no_open_jobs") })
                            : _jsx("ul", { className: "cards", children: list.slice(0, PAGE).filter((j) => ignored || !mine.has(j.id)).map((j) => _jsx(Card, { job: j, reload: jobs.reload }, j.id)) }), _jsx(Pager, { page: page, hasNext: list.length > PAGE, go: setPage })] })) })] }));
}
/** A job of the technician's own company that nobody has yet. */
function TakeCard({ job, reload }) {
    const { t, money, date, lang } = useI18n();
    const navigate = useNavigate();
    return (_jsxs("li", { className: "card", children: [job.photos[0] && _jsx("div", { className: "card-photo", children: _jsx(Thumb, { path: `/jobs/${job.id}/photos/${job.photos[0].id}`, label: "" }) }), _jsxs("div", { className: "card-body", children: [_jsx("span", { className: "tag", children: t(categoryKey(job.category)) }), _jsx("h2", { children: job.title }), _jsx("p", { className: "prose", children: job.description }), _jsxs("p", { className: "quiet", children: [whereIs(job, lang) && `${whereIs(job, lang)} · `, date(job.created_at)] }), job.scheduled_at && _jsxs("p", { children: [t("scheduled"), ": ", _jsx("strong", { children: date(job.scheduled_at) })] }), job.budget_bdt !== null && _jsxs("p", { children: [t("customer_budget"), ": ", _jsx("strong", { className: "price", children: money(job.budget_bdt) })] }), _jsxs("div", { className: "row", children: [_jsx(ConfirmButton, { className: "btn primary small", label: t("take_job"), note: t("take_job_note"), onConfirm: async () => { try {
                                    await api.takeJob(job.id);
                                    navigate(`/jobs/${job.id}`);
                                }
                                finally {
                                    reload();
                                } } }), job.customer_id !== null && _jsx(Link, { className: "btn small", to: `/open/${job.id}`, children: t("look_and_bid") })] })] })] }));
}
function Card({ job, reload }) {
    const { t, num, money, date, lang } = useI18n();
    const bidCount = useBidCount();
    const { busy, error, run } = useAction();
    const { user } = useAuth();
    // Owners see how far their company is with this job: with the customer, or waiting for their approval.
    const company = job.team_bids.find((b) => b.status === "pending") ?? job.team_bids.find((b) => b.status === "awaiting_approval") ?? job.team_bids[0];
    const bid = job.my_bid ?? company;
    return (_jsxs("li", { className: "card", children: [job.photos[0] && (_jsxs(Link, { to: `/open/${job.id}`, className: "card-photo", tabIndex: -1, "aria-hidden": "true", children: [_jsx(Thumb, { path: `/jobs/${job.id}/photos/${job.photos[0].id}`, label: "" }), job.photos.length > 1 && _jsx("span", { children: num(job.photos.length) })] })), _jsxs("div", { className: "card-body", children: [_jsx("span", { className: "tag", children: t(categoryKey(job.category)) }), _jsx("h2", { children: _jsx(Link, { to: `/open/${job.id}`, children: job.title }) }), _jsx("p", { className: "clamp", children: job.description }), _jsxs("p", { className: "quiet", children: [whereIs(job, lang) && `${whereIs(job, lang)} · `, date(job.created_at)] }), job.scheduled_at && _jsxs("p", { children: [t("scheduled"), ": ", _jsx("strong", { children: date(job.scheduled_at) })] }), job.budget_bdt !== null && _jsxs("p", { children: [t("customer_budget"), ": ", _jsx("strong", { className: "price", children: money(job.budget_bdt) })] }), _jsx("p", { children: bid
                            ? _jsxs("span", { className: `badge ${BID_COLOUR[bid.status]}`, children: [t(job.my_bid ? "your_bid" : "company_bid"), ": ", money(bid.price_bdt), " \u00B7 ", t(`bid_${bid.status}`)] })
                            : _jsx("span", { className: "quiet", children: bidCount(job.bid_count) }) }), _jsxs("div", { className: "row", children: [_jsx(Link, { className: "btn primary small", to: `/open/${job.id}`, children: t(user.role === "owner" || !job.my_bid ? "look_and_bid" : "update_bid") }), !isWaiting(job.my_bid) && (_jsx("button", { type: "button", className: "btn small", disabled: busy, onClick: () => run(() => api.setIgnored(job.id, !job.ignored).finally(reload)), children: t(job.ignored ? "stop_ignoring" : "ignore") }))] }), _jsx(Problem, { error: error })] })] }));
}
export function OpenJobDetail() {
    const id = Number(useParams().id);
    const { t, date, money, lang } = useI18n();
    const bidCount = useBidCount();
    const isOwner = useAuth().user.role === "owner";
    // When the customer accepts this technician's bid the job stops being open and becomes theirs.
    const [won, setWon] = useState(false);
    const job = useLoad(() => api.openJob(id).catch(async (e) => {
        if (e instanceof ApiError && e.status === 404)
            await api.job(id).then(() => setWon(true), () => { });
        throw e;
    }), [id]);
    const { busy, error, run } = useAction();
    if (won)
        return _jsx(Navigate, { to: `/jobs/${id}`, replace: true });
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { className: "back", to: "/open", children: ["\u2190 ", t("back_to_open")] }), _jsx(Loaded, { from: job, children: (j) => (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: j.title, children: _jsx("span", { className: "tag", children: t(categoryKey(j.category)) }) }), _jsxs("div", { className: "split", children: [_jsxs("section", { className: "panel", children: [_jsx("p", { className: "prose", children: j.description }), j.photos.length > 0 && _jsx(Gallery, { base: `/jobs/${j.id}/photos`, photos: j.photos }), _jsxs("dl", { children: [j.scheduled_at && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("scheduled") }), _jsx("dd", { children: _jsx("strong", { children: date(j.scheduled_at) }) })] }), j.budget_bdt !== null && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("customer_budget") }), _jsx("dd", { children: _jsx("strong", { children: money(j.budget_bdt) }) })] }), _jsx("dt", { children: t("address") }), _jsx("dd", { children: whereIs(j, lang) || "–" }), _jsx("dt", { children: t("created") }), _jsx("dd", { children: date(j.created_at) }), _jsx("dt", { children: t("bids") }), _jsx("dd", { children: bidCount(j.bid_count) })] })] }), _jsxs("div", { children: [_jsx(BidNotice, {}), j.team_bids.length > 0 && (_jsxs("section", { className: `panel ${isOwner && j.team_bids.some((b) => b.status === "awaiting_approval") ? "attention" : ""}`, children: [_jsx("h2", { children: t("company_bids") }), _jsx(Approvals, { bids: j.team_bids, reload: job.reload, readOnly: !isOwner })] })), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t(isOwner ? "bid_as_company" : j.my_bid ? "your_bid" : "place_bid") }), isOwner
                                                    ? _jsx(OwnerBid, { job: j, reload: job.reload })
                                                    : _jsx(BidForm, { jobId: j.id, bid: j.my_bid, budget: j.budget_bdt, reload: job.reload }, j.my_bid?.id ?? "new"), !isWaiting(j.my_bid) && (_jsx("button", { type: "button", className: "btn", disabled: busy, onClick: () => run(() => api.setIgnored(j.id, !j.ignored).finally(job.reload)), children: t(j.ignored ? "stop_ignoring" : "ignore") })), _jsx(Problem, { error: error })] })] })] })] })) })] }));
}
const isWaiting = (bid) => bid?.status === "pending" || bid?.status === "awaiting_approval";
/** The owner bids for the company and says who will do the work. */
function OwnerBid({ job, reload }) {
    const { t } = useI18n();
    const id = useId();
    const { user } = useAuth();
    const team = useLoad(() => api.technicians(), []);
    const [picked, setPicked] = useState(() => job.team_bids.find((b) => b.status === "pending")?.technician_id ?? 0);
    return (_jsx(Loaded, { from: team, children: (all) => {
            const list = all.filter((u) => u.is_active);
            if (!list.length)
                return _jsxs("p", { children: [t("no_technicians"), " ", _jsx(Link, { to: "/team", children: t("invite_one") })] });
            const technician = list.find((u) => u.id === picked) ?? list[0];
            const bid = job.team_bids.find((b) => b.technician_id === technician.id) ?? null;
            return (_jsxs(_Fragment, { children: [_jsx("p", { className: "quiet", children: t("bid_as_company_note") }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: id, children: t("who_does_work") }), _jsx("select", { id: id, value: technician.id, onChange: (e) => setPicked(Number(e.target.value)), children: list.map((u) => _jsx("option", { value: u.id, children: u.id === user.id ? t("you_name", { name: u.full_name }) : u.full_name }, u.id)) })] }), _jsx(BidForm, { jobId: job.id, bid: bid, budget: job.budget_bdt, reload: reload, technicianId: technician.id }, technician.id)] }));
        } }));
}
function BidForm({ jobId, bid, budget, reload, technicianId }) {
    const { t, money } = useI18n();
    const { user } = useAuth();
    const needsApproval = !technicianId && asksOwner(user);
    const [bad, setBad] = useState({});
    const { formProps, errors, error, busy } = useForm(async (v) => {
        const price = toNumber(v.price);
        const wrong = price > 0 && price <= 99_999_999.99 ? undefined : t("bad_price");
        setBad({ price: wrong });
        if (wrong)
            return;
        await api.placeBid(jobId, { price_bdt: price, message: v.message || undefined, technician_id: technicianId });
        await reload();
    });
    const status = technicianId ? undefined : bid?.status; // an owner already sees every bid's state above the form
    if (needsApproval && status === "pending")
        return _jsx("p", { className: "notice", children: t("bid_sent_by_owner") });
    return (_jsxs(_Fragment, { children: [status === "pending" && _jsx("p", { className: "notice", children: t("bid_saved") }), status === "awaiting_approval" && _jsx("p", { className: "notice", children: t("bid_needs_approval") }), status === "not_approved" && _jsx("p", { className: "problem", children: t("bid_was_not_sent") }), status === "rejected" && _jsx("p", { className: "problem", children: t("bid_declined") }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("bid_price"), name: "price", inputMode: "decimal", required: true, autoComplete: "off", defaultValue: bid?.price_bdt ?? budget ?? undefined, hint: budget === null ? undefined : t("price_hint", { price: money(budget) }), error: errors.price ?? bad.price }), _jsx(Field, { multiline: true, label: t("bid_message"), name: "message", maxLength: 1000, rows: 3, defaultValue: bid?.message ?? "" }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary wide", disabled: busy, children: t(needsApproval ? "send_for_approval" : bid?.status === "pending" ? "update_bid" : "send_bid") })] }), (status === "awaiting_approval" || (status === "pending" && !needsApproval)) && _jsx(ConfirmButton, { label: t("withdraw_bid"), onConfirm: () => api.withdrawBid(jobId).finally(reload) })] }));
}
