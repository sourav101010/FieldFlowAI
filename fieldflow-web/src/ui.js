import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./auth";
import { Avatar } from "./avatar";
import { useAction } from "./hooks";
import { whereIs } from "./locations";
import { useI18n } from "./i18n";
export const STATUSES = ["new", "assigned", "on_the_way", "in_progress", "completed"];
/** Every status a list can be filtered by. A cancelled job leaves the five stops. */
export const ALL_STATUSES = [...STATUSES, "cancelled"];
export const categoryKey = (c) => `cat_${c}`;
export const statusKey = (s) => `status_${s}`;
let pageTitle = "FieldFlow", unreadCount = 0;
function showTitle() { document.title = unreadCount ? `(${unreadCount}) ${pageTitle}` : pageTitle; }
export function useTitle(title) {
    useEffect(() => { pageTitle = `${title} · FieldFlow`; showTitle(); }, [title]);
}
/** Unread notifications also show in the browser tab, for people working in another one. */
export function useUnreadTitle(unread) {
    useEffect(() => {
        unreadCount = unread;
        showTitle();
        return () => { unreadCount = 0; showTitle(); };
    }, [unread]);
}
export function PageHead({ title, children }) {
    useTitle(title);
    return _jsxs("header", { className: "page-head", children: [_jsx("h1", { children: title }), children] });
}
export function Problem({ error, retry }) {
    const { t, errorText } = useI18n();
    if (!error)
        return null;
    return (_jsxs("div", { className: "problem", role: "alert", children: [_jsx("span", { children: errorText(error) }), retry && _jsx("button", { className: "btn small", onClick: retry, children: t("try_again") })] }));
}
/** Shows loading and error states, then the content once data has arrived. */
export function Loaded({ from, children }) {
    const { t } = useI18n();
    return (_jsxs(_Fragment, { children: [_jsx(Problem, { error: from.error, retry: from.reload }), from.data !== undefined ? children(from.data) : !from.error && _jsx("p", { className: "quiet", children: t("loading") })] }));
}
export function Field({ label, hint, error, ...rest }) {
    const id = useId();
    const shared = { id, "aria-invalid": !!error, "aria-describedby": error || hint ? `${id}-note` : undefined };
    let control;
    if (rest.multiline) {
        const { multiline: _, ...props } = rest;
        control = _jsx("textarea", { rows: 4, ...props, ...shared });
    }
    else {
        const { multiline: _, ...props } = rest;
        control = _jsx("input", { ...props, ...shared });
    }
    return (_jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: id, children: label }), control, (error || hint) && _jsx("p", { id: `${id}-note`, className: error ? "field-error" : "hint", children: error ?? hint })] }));
}
/** For steps that can't be undone: the first click asks, the second acts. */
export function ConfirmButton({ label, text, note, no, className = "btn", children, onConfirm }) {
    const { t } = useI18n();
    const [asking, setAsking] = useState(false);
    const { busy, error, run } = useAction();
    if (!asking)
        return _jsx("button", { type: "button", className: className, "aria-label": text && label, onClick: () => setAsking(true), children: text ?? label });
    return (_jsxs("div", { className: "confirm", role: "group", "aria-label": label, children: [_jsxs("p", { children: [_jsxs("strong", { children: [label, "?"] }), " ", note] }), children, _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", autoFocus: !children, className: "btn primary small", disabled: busy, onClick: () => run(async () => { await onConfirm(); setAsking(false); }), children: t("confirm") }), _jsx("button", { type: "button", className: "btn small", disabled: busy, onClick: () => setAsking(false), children: no ?? t("cancel") })] }), _jsx(Problem, { error: error })] }));
}
export function CopyBox({ value, label }) {
    const { t } = useI18n();
    const [copied, setCopied] = useState(false);
    const id = useId();
    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
        }
        catch { // clipboard access is refused on plain http addresses other than localhost
            const input = document.getElementById(id);
            input.select();
            document.execCommand("copy");
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }
    return (_jsxs("div", { className: "copybox", children: [_jsx("input", { id: id, readOnly: true, value: value, "aria-label": label, onFocus: (e) => e.target.select() }), _jsx("button", { type: "button", className: "btn", onClick: copy, "aria-live": "polite", children: copied ? t("copied") : t("copy") })] }));
}
/** The five stops of a job. Compact in lists, labelled on the job page. */
export function Route({ status, labelled = false }) {
    const { t } = useI18n();
    const at = STATUSES.indexOf(status);
    if (status === "cancelled")
        return labelled ? null : _jsx("span", { children: _jsx("span", { className: "badge q-rejected", children: t("status_cancelled") }) });
    if (!labelled) {
        return (_jsxs("span", { className: `route-mini s-${status}`, children: [_jsx("span", { className: "stops", "aria-hidden": "true", children: STATUSES.map((s, i) => _jsx("i", { className: i <= at ? "on" : "" }, s)) }), t(statusKey(status))] }));
    }
    return (_jsx("ol", { className: "route", children: STATUSES.map((s, i) => (_jsx("li", { className: i < at || status === "completed" ? "done" : i === at ? "here" : "", "aria-current": i === at ? "step" : undefined, children: t(statusKey(s)) }, s))) }));
}
export function QuoteBadge({ status }) {
    const { t } = useI18n();
    return _jsx("span", { className: `badge q-${status}`, children: t(`quote_${status}`) });
}
export function useBidCount() {
    const { t, num } = useI18n();
    return (n) => (n === 0 ? t("no_bids_yet") : n === 1 ? t("bid_count_one") : t("bid_count", { n: num(n) }));
}
/** A name with a phone number and a button to call it. */
export function Person({ name, picture, phone, to }) {
    return _jsxs("span", { className: "person", children: [_jsx(Avatar, { name: name, picture: picture }), _jsxs("span", { children: [to ? _jsx(Link, { to: to, children: name }) : name, phone && _jsx("small", { children: phone })] }), phone && _jsx(Call, { name: name, phone: phone })] });
}
export function Call({ name, phone }) {
    const { t } = useI18n();
    return _jsx("a", { className: "btn small call", href: `tel:${phone}`, "aria-label": `${t("call")}: ${name}`, children: t("call") });
}
/** The value a date-time box expects, in this computer's own time zone. */
export function localInput(d) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
/** Every form that asks for a phone number uses this one. */
export function PhoneField({ error, own = true, defaultValue }) {
    const { t } = useI18n();
    return _jsx(Field, { label: t("phone"), name: "phone", type: "tel", inputMode: "tel", required: true, maxLength: 30, autoComplete: own ? "tel" : "off", placeholder: "017XXXXXXXX", hint: t("phone_hint"), error: error, defaultValue: defaultValue });
}
export function Stars({ value }) {
    const { t, num } = useI18n();
    return (_jsxs("span", { className: "stars", role: "img", "aria-label": t("rating_of", { n: num(value) }), children: [_jsx("span", { "aria-hidden": "true", children: "\u2605\u2605\u2605\u2605\u2605" }), _jsx("span", { "aria-hidden": "true", className: "filled", style: { width: `${value * 20}%` }, children: "\u2605\u2605\u2605\u2605\u2605" })] }));
}
/** Average rating and finished jobs, on one line. */
export function Record({ of }) {
    const { t, num } = useI18n();
    return (_jsxs("span", { className: "record", children: [of.rating_average === null ? t("no_ratings") : _jsxs(_Fragment, { children: [_jsx(Stars, { value: of.rating_average }), " ", num(of.rating_average), " (", num(of.rating_count), ")"] }), " · ", t("completed_count", { n: num(of.completed_jobs) })] }));
}
export function JobRows({ jobs, side }) {
    const { t, date, lang } = useI18n();
    const { user } = useAuth();
    return (_jsx("ul", { className: "job-rows", children: jobs.map((job) => (_jsx("li", { children: _jsxs(Link, { to: `/jobs/${job.id}`, children: [_jsxs("span", { className: "job-main", children: [_jsx("strong", { children: job.title }), _jsxs("span", { className: "quiet", children: [t(categoryKey(job.category)), whereIs(job, lang) && ` · ${whereIs(job, lang)}`] })] }), _jsxs("span", { className: "job-side quiet", children: [side && _jsx("span", { children: side(job) }), job.open_payment?.status === "reported" && _jsx("span", { className: "badge q-sent", children: t(user.role === "customer" ? "pay_reported" : "cash_to_confirm") }), _jsx("span", { children: date(job.scheduled_at ?? job.created_at) })] }), _jsx(Route, { status: job.status })] }) }, job.id))) }));
}
export function Pager({ page, hasNext, go }) {
    const { t, num } = useI18n();
    if (page === 0 && !hasNext)
        return null;
    return (_jsxs("nav", { className: "pager", children: [_jsx("button", { className: "btn small", disabled: page === 0, onClick: () => go(page - 1), children: t("newer") }), _jsx("span", { children: num(page + 1) }), _jsx("button", { className: "btn small", disabled: !hasNext, onClick: () => go(page + 1), children: t("older") })] }));
}
/** Accepts Bangla digits and thousands separators as people type them. */
export function toNumber(text) {
    const plain = text.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[,\s]/g, "");
    return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : NaN;
}
