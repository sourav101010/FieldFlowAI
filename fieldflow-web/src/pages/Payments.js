import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, PAY_WAYS } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Field, Loaded, PageHead, Pager, Problem, toNumber } from "../ui";
const PAGE = 30;
const COLOUR = { started: "", reported: "q-sent", paid: "q-approved", failed: "q-rejected", review: "q-sent" };
/** The payer picks a method, then SSLCommerz's own page opens (or our practice page while there is no store). */
export function PayOnline({ label, pay, open: startOpen = false }) {
    const { t } = useI18n();
    const config = useLoad(() => api.paymentConfig(), []);
    const [open, setOpen] = useState(startOpen);
    const { busy, error, run } = useAction();
    if (!config.data)
        return null;
    if (!config.data.online)
        return _jsx("p", { className: "hint", children: t("pay_not_set_up") });
    if (!open)
        return _jsx("button", { type: "button", className: "btn primary wide", onClick: () => setOpen(true), children: label });
    return (_jsxs("fieldset", { className: "pay", disabled: busy, children: [_jsx("legend", { children: t("pay_choose") }), _jsx("div", { className: "ways", children: PAY_WAYS.map((way) => _jsx("button", { type: "button", className: `way ${way}`, onClick: () => run(async () => { location.assign((await pay(way)).url); }), children: t(`way_${way}`) }, way)) }), _jsx(Problem, { error: error }), _jsx("p", { className: "hint", children: config.data.practice ? t("pay_practice") : _jsxs(_Fragment, { children: [t("pay_online_with"), " ", config.data.sandbox && t("pay_sandbox")] }) })] }));
}
function PaidLine({ payment: p }) {
    const { t, money, date } = useI18n();
    return (_jsxs("p", { className: "notice", children: [_jsx("strong", { children: t("paid_line", { amount: money(p.amount_bdt) }) }), _jsxs("span", { children: [p.channel ?? t(`method_${p.method}`), p.paid_at && ` · ${date(p.paid_at)}`] })] }));
}
/** On a finished job: the customer pays, the technician or owner confirms cash. */
export function JobPayment({ job, reload }) {
    const { t, money } = useI18n();
    const role = useAuth().user.role;
    const due = job.amount_due_bdt;
    const payee = job.owner_name ?? job.technician_name; // a Team or Business is paid through its owner
    const open = job.open_payment;
    const reported = open?.status === "reported" ? money(open.amount_bdt) : null;
    const check = useAction();
    return (_jsxs("section", { className: `panel ${job.payment ? "" : "attention"}`, children: [_jsx("h2", { children: t("payment") }), job.payment ? _jsx(PaidLine, { payment: job.payment }) : (_jsxs(_Fragment, { children: [due !== null && _jsxs("p", { children: [t("to_pay"), ": ", _jsx("strong", { className: "price", children: money(due) })] }), role === "customer" && payee && _jsxs("p", { children: [t("pay_to"), ": ", _jsx("strong", { children: payee })] }), role !== "customer" && !reported && _jsx("p", { className: "quiet", children: t("not_paid_yet") }), open?.status === "review" && _jsx("p", { className: "notice", children: t("pay_review_help") }), role === "customer" && job.cash_refused && _jsx("p", { className: "problem", children: t("problem_not_received") }), role === "customer" && open?.status === "started" && (_jsxs("div", { className: "notice", children: [_jsx("p", { children: t("pay_unfinished") }), _jsx("div", { children: _jsx("button", { type: "button", className: "btn small", disabled: check.busy, onClick: () => check.run(() => api.checkPayment(open.id).finally(reload)), children: t("pay_check") }) }), _jsx(Problem, { error: check.error })] })), role === "customer" && open?.status !== "review" && !reported && (_jsxs(_Fragment, { children: [due === null ? _jsx("p", { children: t("pay_no_price") }) : _jsx(PayOnline, { open: true, label: t("pay_online"), pay: (way) => api.payForJob(job.id, way) }), _jsx("p", { className: "hint", children: t("pay_cash_customer") }), _jsx(Cash, { job: job, reload: reload })] })), role === "customer" && reported && (_jsxs(_Fragment, { children: [_jsx("p", { className: "notice", role: "status", children: t("cash_reported_customer", { amount: reported }) }), _jsx(ConfirmButton, { className: "btn small", label: t("cash_take_back"), onConfirm: () => api.undoCash(job.id).finally(reload) })] })), (role === "owner" || role === "technician") && (reported ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "notice", children: t("cash_reported_provider", { amount: reported }) }), _jsx(ConfirmButton, { className: "btn primary wide", label: t("cash_received", { amount: reported }), note: t("cash_note"), onConfirm: () => api.recordCash(job.id, open.amount_bdt).finally(reload) }, reported), _jsx(ConfirmButton, { label: t("cash_not_received"), note: t("cash_not_received_note"), onConfirm: () => api.undoCash(job.id).finally(reload) })] })) : _jsx(Cash, { job: job, reload: reload }))] }))] }));
}
/** The customer says they paid; the technician or owner says they received it. */
function Cash({ job, reload }) {
    const { t, money } = useI18n();
    const [amount, setAmount] = useState("");
    const [bad, setBad] = useState(false);
    const isCustomer = useAuth().user.role === "customer";
    const save = isCustomer ? api.reportCash : api.recordCash;
    const note = t(isCustomer ? "cash_paid_note" : "cash_note");
    if (job.amount_due_bdt !== null) {
        return _jsx(ConfirmButton, { label: t(isCustomer ? "cash_paid" : "cash_received", { amount: money(job.amount_due_bdt) }), note: note, onConfirm: () => save(job.id).finally(reload) });
    }
    return (_jsx(ConfirmButton, { label: t(isCustomer ? "cash_paid_any" : "cash_received_any"), note: note, onConfirm: async () => {
            const n = toNumber(amount);
            const ok = n > 0 && n <= 99_999_999.99;
            setBad(!ok);
            if (ok)
                await save(job.id, n).finally(reload);
        }, children: _jsx(Field, { label: t(isCustomer ? "cash_paid_amount" : "cash_amount"), inputMode: "decimal", value: amount, error: bad ? t("bad_price") : undefined, onChange: (e) => { setAmount(e.target.value); setBad(false); } }) }));
}
/** Where the payer lands after SSLCommerz. The answer comes from the backend, which asks SSLCommerz itself. */
export function PaymentResult() {
    const id = Number(useParams().id);
    const { t, money } = useI18n();
    const [payment, setPayment] = useState();
    const { busy, error, run } = useAction();
    const check = () => run(async () => setPayment(await api.checkPayment(id)));
    useEffect(() => { check(); }, [id]);
    const p = payment;
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t(!p ? "payment" : p.status === "review" ? "pay_review" : p.status === "reported" ? "pay_reported" : `pay_result_${p.status}`) }), _jsxs("section", { className: `panel narrow ${p && p.status !== "paid" ? "attention" : ""}`, children: [!p && !error && _jsx("p", { className: "quiet", children: t("loading") }), p?.status === "paid" && _jsxs(_Fragment, { children: [_jsx(PaidLine, { payment: p }), p.plan && _jsx("p", { children: t("pay_plan_on", { plan: t(`plan_${p.plan}`) }) })] }), p && p.status !== "paid" && (_jsxs(_Fragment, { children: [_jsx("p", { children: _jsx("strong", { className: "price", children: money(p.amount_bdt) }) }), _jsx("p", { children: t(p.status === "review" ? "pay_review_help" : p.status === "failed" ? "pay_result_failed_help" : "pay_result_started_help") })] })), p && _jsx("p", { className: "hint", children: t("pay_ref", { id: p.tran_id }) }), _jsx(Problem, { error: error }), _jsxs("div", { className: "row", children: [(!p || p.status === "started") && _jsx("button", { type: "button", className: "btn", disabled: busy, onClick: check, children: t("pay_check") }), p && _jsx(Link, { className: "btn primary", to: p.job_id ? `/jobs/${p.job_id}` : "/plan", children: t(p.job_id ? "go_to_job" : "go_to_plan") })] })] })] }));
}
/** An account's payments, or all of them for the admin. */
export function Payments() {
    const { t, money, date } = useI18n();
    const isAdmin = useAuth().user.role === "admin";
    const [page, setPage] = useState(0);
    const payments = useLoad(() => api.payments({ limit: PAGE + 1, offset: page * PAGE }), [page]);
    const owed = useLoad(() => api.owed(), []);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("payments") }), _jsxs("section", { className: "panel lead", children: [_jsx("h2", { children: t(isAdmin ? "owed_all" : "owed_mine") }), _jsx(Loaded, { from: owed, children: (list) => list.length === 0 ? _jsx("p", { className: "quiet", children: t("owed_none") }) : isAdmin ? (_jsx("ul", { className: "plain", children: list.map((o) => _jsxs("li", { children: [_jsx("span", { children: o.business_name }), _jsx("strong", { children: money(o.amount_bdt) })] }, o.business_id)) })) : _jsx("p", { children: _jsx("strong", { className: "price", children: money(list[0].amount_bdt) }) }) }), _jsx("p", { className: "hint", children: t("owed_help") })] }), _jsx(Loaded, { from: payments, children: (list) => (_jsxs(_Fragment, { children: [list.length === 0 ? _jsx("p", { className: "empty", children: t("no_payments") }) : (_jsx("ul", { className: "panel plain", children: list.slice(0, PAGE).map((p) => (_jsxs("li", { children: [_jsxs("span", { children: [_jsx("strong", { children: p.plan ? `${t("plan")}: ${t(`plan_${p.plan}`)}` : _jsx(Link, { to: `/jobs/${p.job_id}`, children: p.job_title }) }), _jsxs("small", { children: [isAdmin && `${p.business_name} · `, date(p.paid_at ?? p.created_at), " \u00B7 ", p.channel ?? t(`method_${p.method}`)] }), _jsx("small", { children: p.tran_id }), p.problem && _jsx("small", { className: "expired", children: ["wrong_amount", "high_risk", "already_paid", "not_received", "withdrawn", "paid_online"].includes(p.problem) ? t(`problem_${p.problem}`) : isAdmin && p.problem })] }), _jsxs("span", { className: "bid-side", children: [_jsx("strong", { children: money(p.amount_bdt) }), _jsx("span", { className: `badge ${COLOUR[p.status]}`, children: t(`pay_${p.status}`) })] }), p.status === "started" && _jsx(CheckAgain, { id: p.id, reload: payments.reload }), isAdmin && p.status === "review" && p.problem !== "already_paid" && (_jsx("div", { className: "offer-actions", children: _jsx(ConfirmButton, { className: "btn small", label: t("pay_accept"), note: t("pay_accept_note"), onConfirm: () => api.acceptPayment(p.id).finally(() => Promise.all([payments.reload(), owed.reload()])) }) }))] }, p.id))) })), _jsx(Pager, { page: page, hasNext: list.length > PAGE, go: setPage })] })) })] }));
}
function CheckAgain({ id, reload }) {
    const { t } = useI18n();
    const { busy, error, run } = useAction();
    return (_jsxs("div", { className: "offer-actions", children: [_jsx("button", { type: "button", className: "btn small", disabled: busy, onClick: () => run(() => api.checkPayment(id).finally(reload)), children: t("pay_check") }), _jsx(Problem, { error: error })] }));
}
