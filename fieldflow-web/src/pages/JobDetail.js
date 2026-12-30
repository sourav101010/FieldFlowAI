import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { whereIs } from "../locations";
import { JobPhotos } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, localInput, PageHead, Person, Problem, Route, Stars } from "../ui";
import { CustomerNote, JobBids } from "./JobBids";
import { JobPayment } from "./Payments";
import { Quotes } from "./Quotes";
import { RateTechnician } from "./RateTechnician";
const NEXT = {
    assigned: "on_the_way",
    on_the_way: "in_progress",
    in_progress: "completed",
};
export function JobDetail() {
    const id = Number(useParams().id);
    const { t, date, money, lang } = useI18n();
    const { user } = useAuth();
    const { state } = useLocation();
    const job = useLoad(() => api.job(id), [id]);
    const role = user.role;
    const posted = role === "customer" || role === "owner"; // the people who may add photos
    const over = job.data?.status === "completed" || job.data?.status === "cancelled";
    // A job that isn't theirs yet may still be open for bids.
    if ((role === "technician" || role === "owner") && job.error instanceof ApiError && job.error.status === 404) {
        return _jsx(Navigate, { to: `/open/${id}`, replace: true });
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { className: "back", to: "/jobs", children: ["\u2190 ", t("back_to_jobs")] }), _jsx(Loaded, { from: job, children: (j) => (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: j.title, children: _jsx("span", { className: "tag", children: t(categoryKey(j.category)) }) }), state?.photosFailed && _jsx("p", { className: "problem", role: "alert", children: t("photos_not_saved") }), _jsx(Route, { status: j.status, labelled: true }), j.status === "cancelled" && _jsx("p", { className: "problem", children: t(role === "customer" ? "you_cancelled" : "job_was_cancelled") }), _jsxs("div", { className: "split", children: [_jsxs("div", { children: [_jsxs("section", { className: "panel", children: [_jsx("p", { className: "prose", children: j.description }), j.customer_note && role !== "customer" && (_jsxs("div", { className: "notice", children: [_jsx("strong", { children: t("customer_note") }), _jsx("p", { className: "prose", children: j.customer_note })] })), _jsxs("dl", { children: [j.scheduled_at && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("scheduled") }), _jsx("dd", { children: _jsx("strong", { children: date(j.scheduled_at) }) })] }), j.budget_bdt !== null && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("budget_label") }), _jsx("dd", { children: money(j.budget_bdt) })] }), j.agreed_price_bdt !== null && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("agreed_price") }), _jsx("dd", { children: _jsx("strong", { children: money(j.agreed_price_bdt) }) })] }), _jsx("dt", { children: t("address") }), _jsx("dd", { children: whereIs(j, lang) || "–" }), _jsx("dt", { children: t("technician") }), _jsx("dd", { children: j.technician_id === user.id ? t("you")
                                                                : j.technician_name ? _jsx(Person, { name: j.technician_name, picture: j.technician_picture, to: `/technicians/${j.technician_id}`, phone: j.technician_phone })
                                                                    : t("not_assigned") }), role !== "owner" && j.owner_name && _jsxs(_Fragment, { children: [_jsx("dt", { children: t("owner_of_team") }), _jsx("dd", { children: _jsx(Person, { name: j.owner_name, picture: j.owner_picture, phone: j.owner_phone }) })] }), role !== "customer" && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t("customer") }), _jsx("dd", { children: j.customer_name ? _jsx(Person, { name: j.customer_name, picture: j.customer_picture, phone: j.customer_phone }) : t("no_customer") })] })), _jsx("dt", { children: t("created") }), _jsx("dd", { children: date(j.created_at) })] })] }), role !== "technician" && _jsx(JobBids, { job: j, reload: job.reload }), _jsx(JobPhotos, { jobId: j.id, photos: j.photos, canAdd: posted && !over, canRemove: posted && j.status === "new", reload: job.reload }), (role !== "technician" || (user.is_solo && j.business_id === user.business_id)) && _jsx(Quotes, { job: j })] }), _jsxs("div", { children: [role === "customer" && j.can_set_visit_time && _jsx(VisitTime, { job: j, reload: job.reload }, j.scheduled_at), (role === "owner" || role === "technician") && _jsx(Progress, { job: j, reload: job.reload }), j.status === "completed" && _jsx(JobPayment, { job: j, reload: job.reload }), role === "customer" && j.status === "completed" && _jsx(RateTechnician, { job: j, reload: job.reload }), role !== "customer" && j.rating && (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("rating_from_customer") }), _jsx("p", { children: _jsx(Stars, { value: j.rating.stars }) }), j.rating.comment && _jsx("p", { className: "prose", children: j.rating.comment })] })), role === "customer" && j.technician_id !== null && !over && _jsx(CustomerNote, { job: j, reload: job.reload }), role === "customer" && (j.can_cancel || j.can_delete) && _jsx(ChangedMind, { job: j, reload: job.reload }), role !== "customer" && _jsx(CheckIns, { job: j })] })] })] })) })] }));
}
/** The customer calls the job off, or removes a request no business has had yet. */
function ChangedMind({ job, reload }) {
    const { t } = useI18n();
    const navigate = useNavigate();
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("changed_mind") }), job.can_cancel && (_jsxs(_Fragment, { children: [_jsx("p", { className: "quiet", children: t("cancel_until") }), _jsx(ConfirmButton, { className: "btn wide", label: t("cancel_job"), note: t("cancel_job_note"), no: t("keep_job"), onConfirm: () => api.cancelJob(job.id).finally(reload) })] })), job.can_delete && (_jsx(ConfirmButton, { className: "btn wide danger", label: t("delete_job"), note: t("delete_job_note"), no: t("keep_job"), onConfirm: async () => { await api.deleteJob(job.id); navigate("/jobs", { replace: true }); } }))] }));
}
/** Only the customer chooses when the work is done, and can change it until they accept a bid. */
function VisitTime({ job, reload }) {
    const { t, date } = useI18n();
    const [changing, setChanging] = useState(false);
    const [bad, setBad] = useState();
    const { formProps, errors, error, busy } = useForm(async (v) => {
        const when = new Date(v.when);
        const wrong = when.getTime() > Date.now() ? undefined : t("bad_time");
        setBad(wrong);
        if (wrong)
            return;
        await api.setVisit(job.id, when);
        setChanging(false);
        await reload();
    });
    if (!job.needs_visit_time && !changing) {
        return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("scheduled") }), _jsx("p", { children: _jsx("strong", { children: date(job.scheduled_at) }) }), _jsx("p", { className: "quiet", children: t("visit_note_plain") }), _jsx("button", { type: "button", className: "btn", onClick: () => setChanging(true), children: t("visit_change") })] }));
    }
    return (_jsxs("section", { className: `panel ${job.needs_visit_time ? "attention" : ""}`, children: [_jsx("h2", { children: t("job_when") }), _jsx("p", { className: "quiet", children: t(job.needs_visit_time ? "visit_note" : "visit_note_plain") }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("scheduled"), name: "when", type: "datetime-local", required: true, min: localInput(new Date()), defaultValue: job.scheduled_at ? localInput(new Date(job.scheduled_at)) : undefined, error: errors.when ?? bad }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary wide", disabled: busy, children: t("visit_save") }), changing && _jsx("button", { type: "button", className: "btn wide", onClick: () => setChanging(false), children: t("cancel") })] })] }));
}
function Progress({ job, reload }) {
    const { t } = useI18n();
    const { user } = useAuth();
    const next = NEXT[job.status];
    const canAssign = user.role === "owner" && (job.status === "new" || job.status === "assigned");
    if (!next && !canAssign)
        return null;
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("progress") }), next && (_jsx(ConfirmButton, { className: "btn primary wide", label: t(`go_${next}`), note: t("status_no_undo"), onConfirm: () => api.setStatus(job.id, next).finally(reload) }, next)), canAssign && _jsx(Assign, { job: job, reload: reload }), canAssign && job.status === "new" && job.customer_id !== null && _jsx(Link, { to: `/open/${job.id}`, children: t("bid_on_this_job") })] }));
}
function Assign({ job, reload }) {
    const { t } = useI18n();
    const { user } = useAuth();
    const team = useLoad(() => api.technicians(), []);
    const [picked, setPicked] = useState("");
    const { busy, error, run } = useAction();
    function submit(e) {
        e.preventDefault();
        run(async () => { await api.assign(job.id, Number(picked)); setPicked(""); await reload(); });
    }
    return (_jsx(Loaded, { from: team, children: (list) => list.length === 0
            ? _jsxs("p", { children: [t("no_technicians"), " ", _jsx(Link, { to: "/team", children: t("invite_one") })] })
            : (_jsxs("form", { onSubmit: submit, className: "assign", children: [_jsx("label", { htmlFor: "technician", children: t(job.technician_id ? "change_technician" : "assign_technician") }), _jsxs("div", { className: "row", children: [_jsxs("select", { id: "technician", value: picked, onChange: (e) => setPicked(e.target.value), children: [_jsx("option", { value: "", children: t("choose_technician") }), list.filter((u) => u.is_active && u.id !== job.technician_id).map((u) => _jsx("option", { value: u.id, children: u.id === user.id ? t("you_name", { name: u.full_name }) : u.full_name }, u.id))] }), _jsx("button", { className: "btn", disabled: busy || !picked, children: t("assign") })] }), _jsx(Problem, { error: error })] })) }));
}
function CheckIns({ job }) {
    const { t, date, num } = useI18n();
    const { user } = useAuth();
    const list = useLoad(() => api.checkins(job.id), [job.id]);
    const { busy, error, run } = useAction();
    const [geoError, setGeoError] = useState(null);
    const canCheckIn = job.technician_id === user.id && ["assigned", "on_the_way", "in_progress"].includes(job.status);
    function checkIn() {
        setGeoError(null);
        run(async () => {
            let position;
            try {
                position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20_000 }));
            }
            catch (e) {
                setGeoError(e.code === 1 ? "geo_denied" : "geo_failed");
                return;
            }
            await api.checkIn(job.id, position.coords.latitude, position.coords.longitude);
            await list.reload();
        });
    }
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("checkins") }), canCheckIn && _jsx("button", { className: "btn wide", disabled: busy, onClick: checkIn, children: t(busy ? "locating" : "check_in") }), geoError && _jsx("p", { className: "problem", role: "alert", children: t(geoError) }), _jsx(Problem, { error: error }), _jsx(Loaded, { from: list, children: (rows) => rows.length === 0 ? _jsx("p", { className: "quiet", children: t("no_checkins") }) : (_jsx("ul", { className: "plain", children: rows.map((c) => (_jsxs("li", { children: [_jsxs("span", { children: [date(c.created_at), _jsxs("small", { children: [num(+c.latitude.toFixed(3)), ", ", num(+c.longitude.toFixed(3))] })] }), _jsx("a", { href: `https://www.google.com/maps?q=${c.latitude},${c.longitude}`, target: "_blank", rel: "noreferrer", children: t("open_map") })] }, c.id))) })) })] }));
}
