import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { api, PAY_WAYS, type Job, type Payment, type PayWay } from "../api";
import { useAuth } from "../auth";
import { useGo, type Params } from "../go";
import { useAction, useForm, useLoad, useOnReturn } from "../hooks";
import { useI18n, type TextKey } from "../i18n";
import { C } from "../theme";
import {
  Badge, Btn, ConfirmButton, Empty, Field, FormField, H1, H2, Hint, isPrice, Item, Link, Loaded, Loading, Notice, Pager, Panel, Price, Problem, Row, Screen,
  Submit, T, toNumber, type Tone,
} from "../ui";

const PAGE = 30;
const TONE: Record<Payment["status"], Tone> = { started: "plain", reported: "wait", paid: "good", failed: "bad", review: "wait" };

/** The payer picks a method, then SSLCommerz's own page opens (or our practice page while there is no store). */
export function PayOnline({ label, pay, open: startOpen = false }: { label: string; pay: (way: PayWay) => Promise<{ id: number; url: string }>; open?: boolean }) {
  const { t } = useI18n();
  const go = useGo();
  const config = useLoad(() => api.paymentConfig(), []);
  const [open, setOpen] = useState(startOpen);
  const { busy, error, run } = useAction();
  if (!config.data) return null;
  if (!config.data.online) return <Hint>{t("pay_not_set_up")}</Hint>;
  if (!open) return <Btn primary label={label} onPress={() => setOpen(true)} />;
  return (
    <>
      <T semi>{t("pay_choose")}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {PAY_WAYS.map((way) => (
          <Btn key={way} label={t(`way_${way}`)} disabled={busy}
            onPress={() => run(async () => { const { id, url } = await pay(way); go.to("PaymentResult", { id, url }); })} />
        ))}
      </View>
      <Problem error={error} />
      <Hint>{config.data.practice ? t("pay_practice") : `${t("pay_online_with")} ${config.data.sandbox ? t("pay_sandbox") : ""}`}</Hint>
    </>
  );
}

function PaidLine({ payment: p }: { payment: Payment }) {
  const { t, money, date } = useI18n();
  return (
    <Notice>
      <T semi>{t("paid_line", { amount: money(p.amount_bdt) })}</T>
      <T>{p.channel ?? t(`method_${p.method}`)}{p.paid_at ? ` · ${date(p.paid_at)}` : ""}</T>
    </Notice>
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
    <Panel attention={!job.payment}>
      <H2>{t("payment")}</H2>
      {job.payment ? <PaidLine payment={job.payment} /> : (
        <>
          {due !== null && <Row><T>{t("to_pay")}:</T><Price>{money(due)}</Price></Row>}
          {role === "customer" && payee && <T>{t("pay_to")}: <T semi>{payee}</T></T>}
          {role !== "customer" && !reported && <T quiet>{t("not_paid_yet")}</T>}
          {open?.status === "review" && <Notice>{t("pay_review_help")}</Notice>}
          {role === "customer" && job.cash_refused && <Notice bad>{t("problem_not_received")}</Notice>}
          {role === "customer" && open?.status === "started" && (
            <Notice>
              <T>{t("pay_unfinished")}</T>
              <Btn small label={t("pay_check")} busy={check.busy} onPress={() => check.run(() => api.checkPayment(open.id).finally(reload))} />
              <Problem error={check.error} />
            </Notice>
          )}
          {role === "customer" && open?.status !== "review" && !reported && (
            <>
              {due === null ? <T>{t("pay_no_price")}</T> : <PayOnline open label={t("pay_online")} pay={(way) => api.payForJob(job.id, way)} />}
              <Hint>{t("pay_cash_customer")}</Hint>
              <Cash job={job} reload={reload} />
            </>
          )}
          {role === "customer" && reported && (
            <>
              <Notice>{t("cash_reported_customer", { amount: reported })}</Notice>
              <ConfirmButton small label={t("cash_take_back")} onConfirm={() => api.undoCash(job.id).finally(reload)} />
            </>
          )}
          {(role === "owner" || role === "technician") && (reported ? (
            <>
              <Notice>{t("cash_reported_provider", { amount: reported })}</Notice>
              <ConfirmButton key={reported} primary label={t("cash_received", { amount: reported })} note={t("cash_note")}
                onConfirm={() => api.recordCash(job.id, open!.amount_bdt).finally(reload)} />
              <ConfirmButton label={t("cash_not_received")} note={t("cash_not_received_note")}
                onConfirm={() => api.undoCash(job.id).finally(reload)} />
            </>
          ) : <Cash job={job} reload={reload} />)}
        </>
      )}
    </Panel>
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
      setBad(!isPrice(n));
      if (!isPrice(n)) return false;
      await save(job.id, n).finally(reload);
    }}>
      <Field label={t(isCustomer ? "cash_paid_amount" : "cash_amount")} keyboardType="decimal-pad" value={amount} error={bad ? t("bad_price") : undefined}
        onChange={(v) => { setAmount(v); setBad(false); }} />
    </ConfirmButton>
  );
}

/** Opens the payment page and, when the person comes back, asks the backend, which asks SSLCommerz itself. */
export function PaymentResult({ route }: { route: { params: Params["PaymentResult"] } }) {
  const { id, url } = route.params;
  const { t, money } = useI18n();
  const go = useGo();
  const [payment, setPayment] = useState<Payment>();
  const { busy, error, run } = useAction();
  const check = () => run(async () => setPayment(await api.checkPayment(id)));
  const openPage = () => { WebBrowser.openBrowserAsync(url!).catch(() => {}); };
  useEffect(() => { if (url) openPage(); else check(); }, [id]);
  useOnReturn(() => { if (payment?.status !== "paid") check(); });
  const p = payment;
  return (
    <Screen reload={check}>
      <H1>{t(!p ? "payment" : p.status === "review" ? "pay_review" : p.status === "reported" ? "pay_reported" : `pay_result_${p.status}`)}</H1>
      <Panel attention={!!p && p.status !== "paid"}>
        {busy && !p && <Loading />}
        {url && (!p || p.status === "started") && <Notice>{t("pay_come_back")}</Notice>}
        {p?.status === "paid" && <><PaidLine payment={p} />{p.plan && <T>{t("pay_plan_on", { plan: t(`plan_${p.plan}`) })}</T>}</>}
        {p && p.status !== "paid" && (
          <>
            <Price>{money(p.amount_bdt)}</Price>
            <T>{t(p.status === "review" ? "pay_review_help" : p.status === "failed" ? "pay_result_failed_help" : "pay_result_started_help")}</T>
          </>
        )}
        {p && <Hint>{t("pay_ref", { id: p.tran_id })}</Hint>}
        <Problem error={error} />
        {(!p || p.status === "started") && <Btn label={t("pay_check")} disabled={busy} onPress={check} />}
        {url && (!p || p.status === "started") && <Btn label={t("pay_open_again")} onPress={openPage} />}
        {/* The job or plan is the screen underneath this one. */}
        {p && <Btn primary label={t(p.job_id ? "go_to_job" : "go_to_plan")} onPress={go.back} />}
      </Panel>
    </Screen>
  );
}

/** An account's payments, or all of them for the admin. */
export function Payments() {
  const { t, money, date } = useI18n();
  const go = useGo();
  const isAdmin = useAuth().user!.role === "admin";
  const [page, setPage] = useState(0);
  const payments = useLoad(() => api.payments({ limit: PAGE + 1, offset: page * PAGE }), [page]);
  const owed = useLoad(() => api.owed(), []);
  const reload = () => Promise.all([payments.reload(), owed.reload()]);
  return (
    <Screen reload={reload}>
      <Panel>
        <H2>{t(isAdmin ? "owed_all" : "owed_mine")}</H2>
        <Loaded from={owed}>
          {(list) => list.length === 0 ? <T quiet>{t("owed_none")}</T> : isAdmin
            ? list.map((o, i) => <Item key={o.business_id} first={i === 0}><Row style={{ justifyContent: "space-between" }}><T>{o.business_name}</T><T semi>{money(o.amount_bdt)}</T></Row></Item>)
            : <Price>{money(list[0].amount_bdt)}</Price>}
        </Loaded>
        <Hint>{t("owed_help")}</Hint>
      </Panel>
      <Loaded from={payments}>
        {(list) => (
          <>
            {list.length === 0 ? <Empty>{t("no_payments")}</Empty> : (
              <Panel>
                {list.slice(0, PAGE).map((p, i) => (
                  <Item key={p.id} first={i === 0}>
                    <View>
                      {p.plan ? <T semi>{t("plan")}: {t(`plan_${p.plan}`)}</T> : <Link onPress={() => go.to("Job", { id: p.job_id! })}>{p.job_title}</Link>}
                      <Hint>{isAdmin ? `${p.business_name} · ` : ""}{date(p.paid_at ?? p.created_at)} · {p.channel ?? t(`method_${p.method}`)}</Hint>
                      <Hint>{p.tran_id}</Hint>
                      <Reason problem={p.problem} raw={isAdmin} />
                    </View>
                    <Row style={{ justifyContent: "space-between" }}><T semi>{money(p.amount_bdt)}</T><Badge tone={TONE[p.status]}>{t(`pay_${p.status}`)}</Badge></Row>
                    {p.status === "started" && <CheckAgain id={p.id} reload={payments.reload} />}
                    {isAdmin && p.status === "review" && p.problem !== "already_paid" && (
                      <ConfirmButton small label={t("pay_accept")} note={t("pay_accept_note")} onConfirm={() => api.acceptPayment(p.id).finally(reload)} />
                    )}
                  </Item>
                ))}
              </Panel>
            )}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

const REASONS = ["wrong_amount", "high_risk", "already_paid", "not_received", "withdrawn", "paid_online"];
/** Why a payment didn't count. The gateway's own words are only for the admin. */
function Reason({ problem, raw }: { problem: string | null; raw: boolean }) {
  const { t } = useI18n();
  if (!problem) return null;
  const known = REASONS.includes(problem);
  if (!known && !raw) return null;
  return <T size={14} semi color={C.red}>{known ? t(`problem_${problem}` as TextKey) : problem}</T>;
}

function CheckAgain({ id, reload }: { id: number; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  return (
    <>
      <Btn small label={t("pay_check")} busy={busy} onPress={() => run(() => api.checkPayment(id).finally(reload))} />
      <Problem error={error} />
    </>
  );
}
