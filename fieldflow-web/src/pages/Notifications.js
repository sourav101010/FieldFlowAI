import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { pageOf } from "../accounts";
import { api } from "../api";
import { useAuth } from "../auth";
import { NEWS, useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Loaded, PageHead, Pager, Problem, useUnreadTitle } from "../ui";
const PAGE = 20;
const TOAST_MS = 12_000;
const CHECK_MS = 8_000;
/** The sentence for a notification, in the reader's language. */
function useSentence() {
    const { t, num, date } = useI18n();
    const { user } = useAuth();
    return (n) => {
        const aboutMyBid = user.role === "technician" && (n.kind === "bid_accepted" || n.kind === "bid_declined");
        return t(`notif_${n.kind}${aboutMyBid ? "_mine" : ""}`, {
            name: n.kind === "rated" ? num(Number(n.name)) : n.name ?? "",
            when: n.kind === "visit_set" && n.name ? date(n.name) : "",
            job: n.kind.startsWith("plan_") ? t(`plan_${n.job_title}`) : n.job_title,
        });
    };
}
function linkOf(n) {
    const page = pageOf(n);
    return page === "job" ? `/jobs/${n.job_id}` : page === "bid" ? `/open/${n.job_id}` : page === "requests" ? "/businesses" : page && `/${page}`;
}
const Ctx = createContext({ unread: 0, toasts: [], hideToast: () => { }, reload: async () => { } });
const canAlert = () => "Notification" in window; // missing on plain http addresses other than localhost
/** Looks for new notifications every few seconds, on every page, also while another tab is in front. */
export function WithNotifications({ children }) {
    const [unread, setUnread] = useState(0);
    const [toasts, setToasts] = useState([]);
    const seen = useRef(null);
    const latest = useRef(0);
    const navigate = useNavigate();
    const sentence = useRef(useSentence());
    sentence.current = useSentence();
    useUnreadTitle(unread);
    const reload = useCallback(async () => {
        const mine = ++latest.current;
        const data = await api.notifications({ limit: 20 }).catch(() => null); // no connection: the next check tries again
        if (!data || mine !== latest.current)
            return;
        setUnread(data.unread);
        // What was already there on arrival only shows as a number on the bell.
        const fresh = seen.current === null ? [] : data.items.filter((n) => n.id > seen.current && !n.read);
        seen.current = Math.max(seen.current ?? 0, data.items[0]?.id ?? 0);
        if (!fresh.length)
            return;
        setToasts((old) => [...fresh, ...old].slice(0, 3));
        window.dispatchEvent(new Event(NEWS));
        if (document.visibilityState === "hidden" && canAlert() && window.Notification.permission === "granted") {
            for (const n of fresh.slice(0, 3)) {
                const alert = new window.Notification("FieldFlow", { body: sentence.current(n), tag: `fieldflow-${n.id}` });
                alert.onclick = () => { window.focus(); alert.close(); api.readNotification(n.id).then(reload, () => { }); navigate(linkOf(n) ?? "/notifications"); };
            }
        }
    }, []);
    useEffect(() => {
        reload();
        const timer = setInterval(reload, CHECK_MS);
        const whenVisible = () => { if (document.visibilityState === "visible")
            reload(); };
        document.addEventListener("visibilitychange", whenVisible);
        window.addEventListener("online", reload);
        return () => {
            latest.current++;
            clearInterval(timer);
            document.removeEventListener("visibilitychange", whenVisible);
            window.removeEventListener("online", reload);
        };
    }, [reload]);
    const hideToast = useCallback((id) => setToasts((old) => old.filter((n) => n.id !== id)), []);
    return _jsx(Ctx.Provider, { value: { unread, toasts, hideToast, reload }, children: children });
}
export function NotificationBell() {
    const { t, num } = useI18n();
    const { unread } = useContext(Ctx);
    return (_jsxs(Link, { to: "/notifications", className: "bell", title: t("notifications"), "aria-label": unread ? t("notifications_unread", { n: num(unread) }) : t("notifications"), children: [_jsx("svg", { viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: _jsx("path", { d: "M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17C3.5 16 6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0" }) }), unread > 0 && _jsx("b", { children: unread > 99 ? `${num(99)}+` : num(unread) })] }));
}
/** Shown for a few seconds when something new arrives while the site is open. A bid to approve stays until it is closed. */
export function NotificationToast() {
    const { toasts } = useContext(Ctx);
    return _jsx("div", { className: "toast-area", role: "status", children: toasts.map((n) => _jsx(Toast, { n: n }, n.id)) });
}
function Toast({ n }) {
    const { t } = useI18n();
    const { hideToast, reload } = useContext(Ctx);
    const sentence = useSentence();
    useEffect(() => {
        if (n.kind === "bid_needs_approval")
            return;
        const timer = setTimeout(() => hideToast(n.id), TOAST_MS);
        return () => clearTimeout(timer);
    }, [n.id]);
    return (_jsxs("div", { className: "toast", children: [_jsx(Link, { to: linkOf(n) ?? "/notifications", onClick: () => { hideToast(n.id); api.readNotification(n.id).then(reload, () => { }); }, children: sentence(n) }), _jsx("button", { type: "button", className: "btn small", onClick: () => hideToast(n.id), children: t("close") })] }));
}
/** Lets the computer itself show notifications while FieldFlow is behind another tab or window. */
function AlertSwitch() {
    const { t } = useI18n();
    const [permission, setPermission] = useState(() => canAlert() ? window.Notification.permission : "granted");
    if (permission === "granted")
        return null;
    if (permission === "denied")
        return _jsx("p", { className: "notice lead", children: t("alerts_blocked") });
    return (_jsxs("div", { className: "notice lead", children: [_jsx("p", { children: t("alerts_help") }), _jsx("div", { className: "row", children: _jsx("button", { type: "button", className: "btn small", onClick: () => window.Notification.requestPermission().then(setPermission), children: t("alerts_on") }) })] }));
}
export function Notifications() {
    const { t, date } = useI18n();
    const inbox = useContext(Ctx);
    const sentence = useSentence();
    const [page, setPage] = useState(0);
    const list = useLoad(() => api.notifications({ limit: PAGE + 1, offset: page * PAGE }), [page]);
    const { busy, error, run } = useAction();
    const refresh = () => Promise.all([list.reload(), inbox.reload()]);
    const open = (n) => { if (!n.read)
        api.readNotification(n.id).then(refresh, () => { }); };
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("notifications"), children: !!list.data?.unread && _jsx("button", { type: "button", className: "btn", disabled: busy, onClick: () => run(async () => { await api.readAllNotifications(); await refresh(); }), children: t("mark_all_read") }) }), _jsx(AlertSwitch, {}), _jsx(Problem, { error: error }), _jsx(Loaded, { from: list, children: ({ items }) => (_jsxs(_Fragment, { children: [items.length === 0 ? _jsx("p", { className: "empty", children: t("no_notifications") }) : (_jsx("ul", { className: "notifications", children: items.slice(0, PAGE).map((n) => {
                                const link = linkOf(n);
                                const inside = (_jsxs(_Fragment, { children: [_jsxs("span", { children: [sentence(n), _jsx("small", { children: date(n.created_at) })] }), !n.read && _jsx("span", { className: "badge q-sent", children: t("unread") })] }));
                                return (_jsx("li", { className: n.read ? "" : "unread", children: link ? _jsx(Link, { to: link, onClick: () => open(n), children: inside })
                                        : n.read ? _jsx("div", { children: inside }) : _jsx("button", { type: "button", onClick: () => open(n), children: inside }) }, n.id));
                            }) })), _jsx(Pager, { page: page, hasNext: items.length > PAGE, go: setPage })] })) })] }));
}
