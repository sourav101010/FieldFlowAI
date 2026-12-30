import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from "react-router";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ALL_STATUSES, Loaded, Stars, statusKey } from "../ui";
/** The whole company in numbers. The Team and Business plans have it; others see where to get it. */
export function DashboardPanel({ on }) {
    const { t } = useI18n();
    if (on)
        return _jsx(Numbers, {});
    return _jsxs("p", { className: "notice lead", children: [t("dash_locked"), " ", _jsx(Link, { className: "btn small", to: "/plan", children: t("plan_choose") })] });
}
function Numbers() {
    const { t, num, money } = useI18n();
    const data = useLoad(() => api.dashboard(), []);
    return (_jsxs("section", { className: "dash", children: [_jsx("h2", { children: t("dashboard") }), _jsx(Loaded, { from: data, children: (d) => (_jsxs(_Fragment, { children: [_jsx("dl", { className: "tiles", children: ALL_STATUSES.map((s) => _jsxs("div", { children: [_jsx("dt", { children: t(statusKey(s)) }), _jsx("dd", { children: num(d.jobs_by_status[s]) })] }, s)) }), _jsxs("dl", { className: "tiles wide-tiles", children: [_jsxs("div", { children: [_jsx("dt", { children: t("dash_earned") }), _jsx("dd", { children: money(d.earned_this_month_bdt) })] }), _jsxs("div", { children: [_jsx("dt", { children: t("dash_unpaid") }), _jsx("dd", { children: num(d.waiting_payment) })] }), _jsxs("div", { children: [_jsx("dt", { children: t("dash_rating") }), _jsx("dd", { children: d.rating_average === null ? "–" : _jsxs(_Fragment, { children: [num(d.rating_average), " ", _jsx(Stars, { value: d.rating_average })] }) })] })] }), d.technicians.length > 0 && (_jsx("div", { className: "panel scroll", children: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: t("technician") }), _jsx("th", { className: "n", children: t("dash_active") }), _jsx("th", { className: "n", children: t("dash_done") }), _jsx("th", { className: "n", children: t("dash_rating") })] }) }), _jsx("tbody", { children: d.technicians.map((x) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/technicians/${x.id}`, children: x.full_name }) }), _jsx("td", { className: "n", children: num(x.active_jobs) }), _jsx("td", { className: "n", children: num(x.completed_jobs) }), _jsx("td", { className: "n", children: x.rating_average === null ? "–" : `★ ${num(x.rating_average)}` })] }, x.id))) })] }) }))] })) })] }));
}
