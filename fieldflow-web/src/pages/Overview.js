import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { CopyBox, JobRows, Loaded, PageHead } from "../ui";
import { Approvals } from "./Bids";
import { DashboardPanel } from "./Dashboard";
import { AiMeter, JobMeter, Meter, PlanState } from "./Plan";
export function Overview() {
    const { t, num } = useI18n();
    const isTeam = useAuth().user.is_team;
    const waiting = useLoad(() => api.bids({ waiting: true, limit: 50 }), []);
    const latest = useLoad(async () => isTeam ? api.bids({ limit: 5 }) : [], [isTeam]);
    const usage = useLoad(() => api.myBusiness(), []);
    const jobs = useLoad(async () => {
        const [waiting, ...active] = await Promise.all(["new", "in_progress", "on_the_way", "assigned"].map((status) => api.jobs({ status, limit: 50 })));
        return { waiting, active: active.flat() };
    }, []);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: usage.data?.business.name ?? t("overview"), children: _jsxs("div", { className: "row", children: [_jsx(Link, { className: "btn", to: "/jobs", children: t("all_jobs") }), _jsx(Link, { className: "btn primary", to: "/jobs/new", children: t("new_job") })] }) }), waiting.data && (!isTeam || waiting.data.length > 0) && (_jsxs("section", { className: `panel lead ${waiting.data.length ? "attention" : ""}`, children: [_jsx("h2", { children: t("waiting_approval") }), waiting.data.length ? _jsx(Approvals, { bids: waiting.data, reload: waiting.reload }) : _jsx("p", { className: "quiet", children: t("no_waiting_approval") })] })), isTeam && latest.data && (_jsxs("section", { className: "panel lead", children: [_jsx("h2", { children: t("bids_of_team") }), latest.data.length ? _jsx(Approvals, { bids: latest.data, reload: latest.reload, readOnly: true }) : _jsx("p", { className: "quiet", children: t("no_team_bids") })] })), usage.data && _jsx(DashboardPanel, { on: usage.data.dashboard }), _jsxs("div", { className: "split", children: [_jsx(Loaded, { from: jobs, children: ({ waiting, active }) => (_jsxs("div", { children: [_jsxs("section", { className: "panel attention", children: [_jsx("h2", { children: t("needs_technician") }), waiting.length ? _jsx(JobRows, { jobs: waiting }) : _jsx("p", { className: "quiet", children: t("all_assigned") })] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("under_way") }), active.length ? _jsx(JobRows, { jobs: active, side: (job) => job.technician_name ?? "" }) : _jsx("p", { className: "quiet", children: t("none_under_way") })] })] })) }), _jsx(Loaded, { from: usage, children: (u) => (_jsxs("div", { children: [_jsxs("section", { className: "panel", children: [_jsxs("h2", { children: [t("your_plan"), ": ", t(`plan_${u.business.plan}`)] }), _jsx(PlanState, { business: u.business }), _jsx(JobMeter, { usage: u }), _jsx(AiMeter, { usage: u }), _jsx(Meter, { label: t("technicians"), used: u.technicians_used, limit: u.technicians_limit }), _jsx(Link, { to: "/plan", children: t("plan_choose") })] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("request_link") }), _jsx("p", { children: t("request_link_help", { id: num(u.business.id) }) }), _jsx(CopyBox, { label: t("request_link"), value: `${location.origin}/request?business=${u.business.id}` })] })] })) })] })] }));
}
