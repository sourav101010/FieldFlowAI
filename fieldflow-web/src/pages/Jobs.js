import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link, useSearchParams } from "react-router";
import { api } from "../api";
import { ownerWorks } from "../accounts";
import { useAuth } from "../auth";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ALL_STATUSES, JobRows, Loaded, PageHead, Pager, statusKey, useBidCount } from "../ui";
const PAGE = 20;
export function Jobs() {
    const { t } = useI18n();
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const status = ALL_STATUSES.find((s) => s === params.get("status"));
    const mine = ownerWorks(user) && params.has("mine");
    const page = Math.max(0, Math.floor(Number(params.get("page")) || 0));
    // One extra row tells us whether there is a next page.
    const jobs = useLoad(() => api.jobs({ status, mine, limit: PAGE + 1, offset: page * PAGE }), [status, page, mine]);
    const bidCount = useBidCount();
    const role = user.role;
    function show(nextStatus, nextPage = 0) {
        const q = new URLSearchParams(mine ? { mine: "1" } : undefined);
        if (nextStatus)
            q.set("status", nextStatus);
        if (nextPage)
            q.set("page", String(nextPage));
        setParams(q);
    }
    function side(job) {
        if (role === "technician" || mine)
            return job.customer_name ?? "";
        if (job.technician_name)
            return job.technician_name;
        return role === "customer" ? bidCount(job.bid_count) : t("not_assigned");
    }
    return (_jsxs(_Fragment, { children: [_jsxs(PageHead, { title: t((role === "owner" && !mine) || role === "admin" ? "jobs" : "my_jobs"), children: [role === "owner" && _jsx(Link, { className: "btn primary", to: "/jobs/new", children: t("new_job") }), role === "customer" && _jsx(Link, { className: "btn primary", to: "/request", children: t("request_job") })] }), _jsx("div", { className: "filters", children: [undefined, ...ALL_STATUSES].map((s) => (_jsx("button", { type: "button", "aria-pressed": s === status, onClick: () => show(s), children: t(s ? statusKey(s) : "all") }, s ?? "all"))) }), _jsx(Loaded, { from: jobs, children: (rows) => (_jsxs(_Fragment, { children: [rows.length === 0
                            ? _jsx("p", { className: "empty", children: t(status || page || mine ? "no_jobs_filter" : `no_jobs_${role}`) })
                            : _jsx(JobRows, { jobs: rows.slice(0, PAGE), side: side }), _jsx(Pager, { page: page, hasNext: rows.length > PAGE, go: (p) => show(status, p) })] })) })] }));
}
