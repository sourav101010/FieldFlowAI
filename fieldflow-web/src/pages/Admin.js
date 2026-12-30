import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { Avatar } from "../avatar";
import { api } from "../api";
import { accountLabel } from "../accounts";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, PageHead, Pager, Problem } from "../ui";
import { PlanState } from "./Plan";
const PAGE = 50;
const ROLES = ["owner", "technician", "customer", "admin"];
/** The plans that fit this account, plus the one it is on. */
const plansFor = (b) => [...new Set(["free", ...(b.is_solo ? ["solo"] : ["team", "business"]), b.plan])];
export function AdminUsers() {
    const { t } = useI18n();
    const { user: me } = useAuth();
    const [role, setRole] = useState();
    const [page, setPage] = useState(0);
    const users = useLoad(() => api.users({ role, limit: PAGE + 1, offset: page * PAGE }), [role, page]);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("users") }), _jsx("div", { className: "filters", children: [undefined, ...ROLES].map((r) => (_jsx("button", { type: "button", "aria-pressed": r === role, onClick: () => { setRole(r); setPage(0); }, children: t(r ? `role_${r}` : "all") }, r ?? "all"))) }), _jsx(Loaded, { from: users, children: (list) => (_jsxs(_Fragment, { children: [list.length === 0 ? _jsx("p", { className: "empty", children: t("no_users") }) : (_jsx("div", { className: "panel scroll", children: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: t("full_name") }), _jsx("th", { children: t("role") }), _jsx("th", { children: t("account") }), _jsx("th", {})] }) }), _jsx("tbody", { children: list.slice(0, PAGE).map((u) => (_jsxs("tr", { children: [_jsx("td", { children: _jsxs("span", { className: "with-avatar", children: [_jsx(Avatar, { name: u.full_name, picture: u.picture_id, size: 36 }), _jsxs("span", { children: [u.full_name, _jsx("small", { children: u.email })] })] }) }), _jsx("td", { children: t(accountLabel(u)) }), _jsx("td", { children: _jsx("span", { className: `badge ${u.is_active ? "q-approved" : "q-rejected"}`, children: t(u.is_active ? "active" : "blocked") }) }), _jsx("td", { className: "n", children: u.id !== me.id && (_jsx(ConfirmButton, { className: "btn small", label: t(u.is_active ? "block" : "unblock"), onConfirm: async () => { await api.setUserActive(u.id, !u.is_active); await users.reload(); } }, String(u.is_active))) })] }, u.id))) })] }) })), _jsx(Pager, { page: page, hasNext: list.length > PAGE, go: setPage })] })) })] }));
}
export function AdminBusinesses() {
    const { t, num, money, date } = useI18n();
    const requests = useLoad(() => api.planRequests(), []);
    const businesses = useLoad(() => api.businesses(), []);
    const [saved, setSaved] = useState();
    const { busy, error, run } = useAction();
    const change = (id, plan) => run(async () => {
        setSaved(undefined);
        setSaved(await api.setPlan(id, plan));
        await Promise.all([businesses.reload(), requests.reload()]);
    });
    const decide = (id, decision) => api.decidePlanRequest(id, decision).finally(() => Promise.all([businesses.reload(), requests.reload()]));
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("businesses") }), saved && _jsx("p", { className: "notice", role: "status", children: t("plan_saved", { name: saved.name, plan: t(`plan_${saved.plan}`) }) }), _jsx(Problem, { error: error }), _jsxs("section", { className: `panel lead ${requests.data?.length ? "attention" : ""}`, children: [_jsx("h2", { children: t("plan_requests") }), _jsx(Loaded, { from: requests, children: (list) => list.length === 0 ? _jsx("p", { className: "quiet", children: t("no_plan_requests") }) : (_jsx("ul", { className: "plain", children: list.map((r) => (_jsxs("li", { children: [_jsxs("span", { children: [_jsx("strong", { children: r.business_name }), _jsx("small", { children: t(r.is_solo ? "as_solo" : r.is_team ? "as_team" : "as_business") }), _jsx("small", { children: date(r.created_at) })] }), _jsxs("span", { children: [t(`plan_${r.plan}`), ", ", t("plan_per_month", { price: `${money(r.price_bdt)} + VAT` })] }), _jsxs("div", { className: "row", children: [_jsx(ConfirmButton, { className: "btn primary small", label: t("plan_turn_on"), note: t("plan_turn_on_note"), onConfirm: () => decide(r.id, "approve") }), _jsx(ConfirmButton, { className: "btn small", label: t("reject"), onConfirm: () => decide(r.id, "decline") })] })] }, r.id))) })) })] }), _jsx(Loaded, { from: businesses, children: (list) => list.length === 0 ? _jsx("p", { className: "empty", children: t("no_businesses") }) : (_jsx("div", { className: "panel scroll", children: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: t("business_no") }), _jsx("th", { children: t("business_name") }), _jsx("th", { children: t("created") }), _jsx("th", { children: t("plan") }), _jsx("th", { children: t("plan_expiry") }), _jsx("th", {})] }) }), _jsx("tbody", { children: list.map((b) => (_jsxs("tr", { children: [_jsx("td", { children: num(b.id) }), _jsxs("td", { children: [b.name, _jsx("small", { children: t(b.is_solo ? "as_solo" : b.is_team ? "as_team" : "as_business") })] }), _jsx("td", { children: date(b.created_at) }), _jsx("td", { children: _jsx("select", { "aria-label": `${t("plan")}: ${b.name}`, value: b.plan, disabled: busy, onChange: (e) => change(b.id, e.target.value), children: plansFor(b).map((p) => _jsx("option", { value: p, children: t(`plan_${p}`) }, p)) }) }), _jsx("td", { children: _jsx(PlanState, { business: b }) }), _jsx("td", { className: "n", children: b.plan !== "free" && (_jsx(ConfirmButton, { className: "btn small", label: t("plan_add_days"), note: t("plan_turn_on_note"), onConfirm: async () => { await api.setPlan(b.id, b.plan); await businesses.reload(); } }, b.plan_expires_at)) })] }, b.id))) })] }) })) })] }));
}
