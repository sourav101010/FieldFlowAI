import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { PLANS } from "../plans";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, PageHead, Problem } from "../ui";
import { PayOnline } from "./Payments";
export function Meter({ label, used, limit }) {
    const { t, num } = useI18n();
    return (_jsxs("div", { className: "meter", children: [_jsx("span", { children: label }), _jsx("strong", { children: t("x_of_y", { x: num(used), y: num(limit) }) }), _jsx("progress", { value: used, max: limit, className: used >= limit ? "full" : "", "aria-label": label })] }));
}
export const JobMeter = ({ usage: u }) => _jsx(Meter, { label: useI18n().t(u.business.plan === "free" ? "trial_job" : "jobs_this_month"), used: u.jobs_this_month, limit: u.jobs_per_month_limit });
export function AiMeter({ usage: u }) {
    const { t, num } = useI18n();
    if (u.ai_quotes_limit !== null)
        return _jsx(Meter, { label: t("ai_quotes_used"), used: u.ai_quotes_used, limit: u.ai_quotes_limit });
    return _jsxs("div", { className: "meter", children: [_jsx("span", { children: t("ai_quotes_used") }), _jsx("strong", { children: t("no_limit", { x: num(u.ai_quotes_used) }) })] });
}
/** Until when the plan runs, or since when it doesn't. */
export function PlanState({ business: b }) {
    const { t, date } = useI18n();
    if (!b.plan_expires_at)
        return _jsx("p", { className: "quiet", children: t("plan_no_end") });
    return _jsx("p", { className: b.plan_expired ? "expired" : "quiet", children: t(b.plan_expired ? "plan_ended" : "plan_until", { when: date(b.plan_expires_at) }) });
}
/** Says why bidding is off, and where to change that. */
export function BidNotice() {
    const { t } = useI18n();
    const { user } = useAuth();
    const { data } = useLoad(() => api.myBusiness(), [user.business_id]);
    if (!data || data.can_bid)
        return null;
    if (user.role === "technician" && !user.is_solo)
        return _jsx("p", { className: "problem lead", children: t("cannot_bid_company") });
    return (_jsxs("p", { className: "problem lead", children: [t(data.business.plan_expired ? "cannot_bid_expired" : "cannot_bid_free"), " ", _jsx(Link, { className: "btn small", to: "/plan", children: t("plan_choose") })] }));
}
/** What a plan offers, worded as on the "Subscription plans" slide. */
export function PlanFeatures({ info: p }) {
    const { t, num } = useI18n();
    const free = p.plan === "free";
    const lines = [
        free ? t("plan_f_user") : p.technicians === 1 ? t("plan_f_tech1") : t("plan_f_techs", { n: num(p.technicians) }),
        free ? t("plan_f_onejob") : t("plan_f_jobs_month", { n: num(p.jobs_per_month) }),
        p.ai_quotes_per_month === null ? t("plan_f_ai_all") : t(free ? "plan_f_ai_few" : "plan_f_ai", { n: num(p.ai_quotes_per_month) }),
        ...(p.dashboard ? [t("plan_f_dashboard")] : []),
        free ? t("plan_f_upgrade") : t("plan_f_bid"),
        ...(p.technicians > 1 ? [t(p.plan === "team" ? "plan_f_free_bids" : "plan_f_approve")] : []),
    ];
    return _jsx("ul", { children: lines.map((l) => _jsx("li", { children: l }, l)) });
}
export function PlanTitle({ info: p }) {
    const { t, num } = useI18n();
    return (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("h3", { children: t(`plan_${p.plan}`) }), _jsx("p", { className: "quiet", children: t(`plan_${p.plan}_who`) })] }), _jsxs("p", { className: "big-price", children: [_jsx("strong", { children: num(p.price_bdt) }), _jsx("span", { className: "quiet", children: t(p.price_bdt ? "plan_price_vat" : "plan_price_month") })] })] }));
}
export function CustomerPlan({ children, current }) {
    const { t, num } = useI18n();
    return (_jsxs("li", { className: `card plan-card ${current ? "current" : ""}`, children: [_jsxs("div", { children: [_jsx("h3", { children: t("plan_customer") }), _jsx("p", { className: "quiet", children: t("plan_customer_who") })] }), _jsxs("p", { className: "big-price", children: [_jsx("strong", { children: num(0) }), _jsx("span", { className: "quiet", children: t("plan_price_month") })] }), _jsx("ul", { children: ["plan_f_c1", "plan_f_c2", "plan_f_c3", "plan_f_c4"].map((k) => _jsx("li", { children: t(k) }, k)) }), children] }));
}
/** Every kind of user has a plan page: customers are free, team members are covered by their company. */
export function Plan() {
    const { t } = useI18n();
    const { user } = useAuth();
    if (user.role === "customer") {
        return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("plan") }), _jsx("p", { className: "notice lead", children: t("plan_customer_free") }), _jsx("ul", { className: "cards plan-cards", children: _jsx(CustomerPlan, { current: true, children: _jsx("span", { className: "badge act", children: t("plan_yours") }) }) })] }));
    }
    if (user.role === "technician" && !user.is_solo)
        return _jsx(TeamMemberPlan, {});
    return _jsx(PaidPlans, {});
}
function TeamMemberPlan() {
    const { t } = useI18n();
    const { user } = useAuth();
    const usage = useLoad(() => api.myBusiness(), [user.business_id]);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("plan") }), _jsxs("p", { className: "notice lead", children: [t("plan_team_member"), " ", t("plan_by_owner")] }), _jsx(Loaded, { from: usage, children: (u) => (_jsxs("section", { className: "panel narrow", children: [_jsxs("h2", { children: [u.business.name, ": ", t(`plan_${u.business.plan}`)] }), _jsx(PlanState, { business: u.business })] })) })] }));
}
function PaidPlans() {
    const { t, money } = useI18n();
    const { user } = useAuth();
    const usage = useLoad(() => api.myBusiness(), [user.business_id]);
    const all = useLoad(() => api.plans(), []);
    const config = useLoad(() => api.paymentConfig(), []);
    const online = config.data?.online ?? true; // until it is known, no button may take the place of "Pay online"
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("plan") }), _jsx(Loaded, { from: usage, children: (u) => (_jsxs(_Fragment, { children: [_jsxs("section", { className: "panel narrow", children: [_jsxs("h2", { children: [t("your_plan"), ": ", t(`plan_${u.business.plan}`)] }), _jsx(PlanState, { business: u.business }), u.business.plan_expired && _jsx("p", { className: "problem", children: t("plan_ended_help") }), _jsx(JobMeter, { usage: u }), _jsx(AiMeter, { usage: u }), !u.business.is_solo && _jsx(Meter, { label: t("technicians"), used: u.technicians_used, limit: u.technicians_limit }), _jsx("p", { className: "hint", children: t("plan_opportunity") }), u.pending_request && (_jsxs("div", { className: "notice", children: [_jsx("p", { children: t("plan_requested", { plan: t(`plan_${u.pending_request.plan}`), price: `${money(u.pending_request.price_bdt)} + VAT` }) }), _jsx(ConfirmButton, { className: "btn small", label: t("plan_cancel_request"), onConfirm: () => api.cancelPlanRequest().finally(usage.reload) })] }))] }), _jsx("h2", { className: "spaced", children: t("plan_choose") }), _jsx("p", { className: "quiet", children: t(online ? "plan_how_online" : "plan_how") }), _jsxs("ul", { className: "cards plan-cards", children: [(all.data ?? PLANS).filter((p) => p.plan === "free").map((p) => (_jsxs("li", { className: `card plan-card ${u.business.plan === "free" ? "current" : ""}`, children: [_jsx(PlanTitle, { info: p }), _jsx(PlanFeatures, { info: p }), u.business.plan === "free" && _jsx("span", { className: "badge act", children: t("plan_yours") })] }, "free"))), u.available_plans.map((p) => _jsx(PlanCard, { info: p, usage: u, online: online, reload: usage.reload }, p.plan))] })] })) })] }));
}
function PlanCard({ info, usage, online, reload }) {
    const { t, num, money } = useI18n();
    const { busy, error, run } = useAction();
    const current = usage.business.plan === info.plan;
    const total = money(info.price_with_vat_bdt);
    return (_jsxs("li", { className: `card plan-card ${current ? "current" : ""}`, children: [_jsx(PlanTitle, { info: info }), _jsx(PlanFeatures, { info: info }), _jsx("p", { className: "hint", children: t("plan_total", { price: total, vat: num(info.vat_percent) }) }), !usage.business.is_solo && (info.plan === "team") !== usage.business.is_team && _jsx("p", { className: "hint", children: t(info.plan === "team" ? "plan_becomes_team" : "plan_becomes_business") }), _jsx(Problem, { error: error }), online && _jsx("div", { className: "act", children: _jsx(PayOnline, { label: t("plan_pay", { price: total }), pay: (way) => api.payForPlan(info.plan, way) }) }), _jsx("button", { type: "button", className: `btn ${online ? "" : "act"} ${current || online ? "" : "primary"}`, disabled: busy || usage.pending_request?.plan === info.plan, onClick: () => run(() => api.requestPlan(info.plan).finally(reload)), children: current ? t("plan_renew") : t("plan_ask", { plan: t(`plan_${info.plan}`) }) })] }));
}
