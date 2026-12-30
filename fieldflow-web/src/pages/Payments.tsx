import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, PAY_WAYS, type Job, type Payment, type PayWay } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n, type TextKey } from "../i18n";
import { ConfirmButton, Field, Loaded, PageHead, Pager, Problem, toNumber } from "../ui";

const PAGE = 30;
const COLOUR = { started: "", reported: "q-sent", paid: "q-approved", failed: "q-rejected", review: "q-sent" };

/** The payer picks a method, then SSLCommerz's own page opens (or our practice page while there is no store). */
export function PayOnline({ label, pay, open: startOpen = false }: { label: string; pay: (way: PayWay) => Promise<{ url: string }>; open?: boolean }) {
  const { t } = useI18n();
  const config = useLoad(() => api.paymentConfig(), []);
  const [open, setOpen] = useState(startOpen);
  const { busy, error, run } = useAction();
  if (!config.data) return null;
  if (!config.data.online) return <p className="hint">{t("pay_not_set_up")}</p>;
  if (!open) return <button type="button" className="btn primary wide" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <fieldset className="pay" disabled={busy}>
      <legend>{t("pay_choose")}</legend>
      <div className="ways">
        {PAY_WAYS.map((way) => <button key={way} type="button" className={`way ${way}`} onClick={() => run(async () => { location.assign((await pay(way)).url); })}>{t(`way_${way}`)}</button>)}
      </div>
      <Problem error={error} />
      <p className="hint">{config.data.practice ? t("pay_practice") : <>{t("pay_online_with")} {config.data.sandbox && t("pay_sandbox")}</>}</p>
    </fieldset>
  );
}

function PaidLine({ payment: p }: { payment: Payment }) {
  const { t, money, date } = useI18n();
  return (
    <p className="notice"><strong>{t("paid_line", { amount: money(p.amount_bdt) })}</strong>
      <span>{p.channel ?? t(`method_${p.method}`)}{p.paid_at && ` · ${date(p.paid_at)}`}</span></p>
  );
}

/** On a finished job: the customer pays, the technician or owner confirms cash. */
export function JobPayment({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, money } = useI18n();
  const role = useAuth().user!.role;
  const due = job.amount_due_bdt;
  const payee = job.owner_name ?? job.technician_name; // a Team or Business is paid through its owner
  const open = job.open_payment;
  const reported = open?.status === "reported" ? money(open.amount_bdt) : null;
  const check = useAction();
  return (
    <section className={`panel ${job.payment ? "" : "attention"}`}>
      <h2>{t("payment")}</h2>
      {job.payment ? <PaidLine payment={job.payment} /> : (
        <>
          {due !== null && <p>{t("to_pay")}: <strong className="price">{money(due)}</strong></p>}
          {role === "customer" && payee && <p>{t("pay_to")}: <strong>{payee}</strong></p>}
          {role !== "customer" && !reported && <p className="quiet">{t("not_paid_yet")}</p>}
          {open?.status === "review" && <p className="notice">{t("pay_review_help")}</p>}
          {role === "customer" && job.cash_refused && <p className="problem">{t("problem_not_received")}</p>}
          {role === "customer" && open?.status === "started" && (
            <div className="notice">
              <p>{t("pay_unfinished")}</p>
              <div><button type="button" className="btn small" disabled={check.busy}
                onClick={() => check.run(() => api.checkPayment(open.id).finally(reload))}>{t("pay_check")}</button></div>
              <Problem error={check.error} />
            </div>
          )}
          {role === "customer" && open?.status !== "review" && !reported && (
            <>
              {due === null ? <p>{t("pay_no_price")}</p> : <PayOnline open label={t("pay_online")} pay={(way) => api.payForJob(job.id, way)} />}
              <p className="hint">{t("pay_cash_customer")}</p>
              <Cash job={job} reload={reload} />
            </>
          )}
          {role === "customer" && reported && (
            <>
              <p className="notice" role="status">{t("cash_reported_customer", { amount: reported })}</p>
              <ConfirmButton className="btn small" label={t("cash_take_back")} onConfirm={() => api.undoCash(job.id).finally(reload)} />
            </>
          )}
          {(role === "owner" || role === "technician") && (reported ? (
            <>
              <p className="notice">{t("cash_reported_provider", { amount: reported })}</p>
              <ConfirmButton key={reported} className="btn primary wide" label={t("cash_received", { amount: reported })} note={t("cash_note")}
                onConfirm={() => api.recordCash(job.id, open!.amount_bdt).finally(reload)} />
              <ConfirmButton label={t("cash_not_received")} note={t("cash_not_received_note")}
                onConfirm={() => api.undoCash(job.id).finally(reload)} />
            </>
          ) : <Cash job={job} reload={reload} />)}
        </>
      )}
    </section>
  );
}

/** The customer says they paid; the technician or owner says they received it. */
function Cash({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, money } = useI18n();
  const [amount, setAmount] = useState("");
  const [bad, setBad] = useState(false);
  const isCustomer = useAuth().user!.role === "customer";
  const save = isCustomer ? api.reportCash : api.recordCash;
  const note = t(isCustomer ? "cash_paid_note" : "cash_note");
  if (job.amount_due_bdt !== null) {
    return <ConfirmButton label={t(isCustomer ? "cash_paid" : "cash_received", { amount: money(job.amount_due_bdt) })} note={note}
      onConfirm={() => save(job.id).finally(reload)} />;
  }
  return (
    <ConfirmButton label={t(isCustomer ? "cash_paid_any" : "cash_received_any")} note={note} onConfirm={async () => {
      const n = toNumber(amount);
      const ok = n > 0 && n <= 99_999_999.99;
      setBad(!ok);
      if (ok) await save(job.id, n).finally(reload);
    }}>
      <Field label={t(isCustomer ? "cash_paid_amount" : "cash_amount")} inputMode="decimal" value={amount} error={bad ? t("bad_price") : undefined}
        onChange={(e: { target: { value: string } }) => { setAmount(e.target.value); setBad(false); }} />
    </ConfirmButton>
  );
}

/** Where the payer lands after SSLCommerz. The answer comes from the backend, which asks SSLCommerz itself. */
export function PaymentResult() {
  const id = Number(useParams().id);
  const { t, money } = useI18n();
  const [payment, setPayment] = useState<Payment>();
  const { busy, error, run } = useAction();
  const check = () => run(async () => setPayment(await api.checkPayment(id)));
  useEffect(() => { check(); }, [id]);
  const p = payment;
  return (
    <>
      <PageHead title={t(!p ? "payment" : p.status === "review" ? "pay_review" : p.status === "reported" ? "pay_reported" : `pay_result_${p.status}`)} />
      <section className={`panel narrow ${p && p.status !== "paid" ? "attention" : ""}`}>
        {!p && !error && <p className="quiet">{t("loading")}</p>}
        {p?.status === "paid" && <><PaidLine payment={p} />{p.plan && <p>{t("pay_plan_on", { plan: t(`plan_${p.plan}`) })}</p>}</>}
        {p && p.status !== "paid" && (
          <>
            <p><strong className="price">{money(p.amount_bdt)}</strong></p>
            <p>{t(p.status === "review" ? "pay_review_help" : p.status === "failed" ? "pay_result_failed_help" : "pay_result_started_help")}</p>
          </>
        )}
        {p && <p className="hint">{t("pay_ref", { id: p.tran_id })}</p>}
        <Problem error={error} />
        <div className="row">
          {(!p || p.status === "started") && <button type="button" className="btn" disabled={busy} onClick={check}>{t("pay_check")}</button>}
          {p && <Link className="btn primary" to={p.job_id ? `/jobs/${p.job_id}` : "/plan"}>{t(p.job_id ? "go_to_job" : "go_to_plan")}</Link>}
        </div>
      </section>
    </>
  );
}

/** An account's payments, or all of them for the admin. */
export function Payments() {
  const { t, money, date } = useI18n();
  const isAdmin = useAuth().user!.role === "admin";
  const [page, setPage] = useState(0);
  const payments = useLoad(() => api.payments({ limit: PAGE + 1, offset: page * PAGE }), [page]);
  const owed = useLoad(() => api.owed(), []);
  return (
    <>
      <PageHead title={t("payments")} />
      <section className="panel lead">
        <h2>{t(isAdmin ? "owed_all" : "owed_mine")}</h2>
        <Loaded from={owed}>
          {(list) => list.length === 0 ? <p className="quiet">{t("owed_none")}</p> : isAdmin ? (
            <ul className="plain">{list.map((o) => <li key={o.business_id}><span>{o.business_name}</span><strong>{money(o.amount_bdt)}</strong></li>)}</ul>
          ) : <p><strong className="price">{money(list[0].amount_bdt)}</strong></p>}
        </Loaded>
        <p className="hint">{t("owed_help")}</p>
      </section>
      <Loaded from={payments}>
        {(list) => (
          <>
            {list.length === 0 ? <p className="empty">{t("no_payments")}</p> : (
              <ul className="panel plain">
                {list.slice(0, PAGE).map((p) => (
                  <li key={p.id}>
                    <span>
                      <strong>{p.plan ? `${t("plan")}: ${t(`plan_${p.plan}`)}` : <Link to={`/jobs/${p.job_id}`}>{p.job_title}</Link>}</strong>
                      <small>{isAdmin && `${p.business_name} · `}{date(p.paid_at ?? p.created_at)} · {p.channel ?? t(`method_${p.method}`)}</small>
                      <small>{p.tran_id}</small>
                      {p.problem && <small className="expired">{["wrong_amount", "high_risk", "already_paid", "not_received", "withdrawn", "paid_online"].includes(p.problem) ? t(`problem_${p.problem}` as TextKey) : isAdmin && p.problem}</small>}
                    </span>
                    <span className="bid-side"><strong>{money(p.amount_bdt)}</strong><span className={`badge ${COLOUR[p.status]}`}>{t(`pay_${p.status}`)}</span></span>
                    {p.status === "started" && <CheckAgain id={p.id} reload={payments.reload} />}
                    {isAdmin && p.status === "review" && p.problem !== "already_paid" && (
                      <div className="offer-actions"><ConfirmButton className="btn small" label={t("pay_accept")} note={t("pay_accept_note")}
                        onConfirm={() => api.acceptPayment(p.id).finally(() => Promise.all([payments.reload(), owed.reload()]))} /></div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}

function CheckAgain({ id, reload }: { id: number; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  return (
    <div className="offer-actions">
      <button type="button" className="btn small" disabled={busy} onClick={() => run(() => api.checkPayment(id).finally(reload))}>{t("pay_check")}</button>
      <Problem error={error} />
    </div>
  );
}
