import type { ReactNode } from "react";
import { Link } from "react-router";
import { api, type Business, type PlanInfo, type PlanUsage } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { PLANS } from "../plans";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, PageHead, Problem } from "../ui";
import { PayOnline } from "./Payments";

export function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const { t, num } = useI18n();
  return (
    <div className="meter">
      <span>{label}</span>
      <strong>{t("x_of_y", { x: num(used), y: num(limit) })}</strong>
      <progress value={used} max={limit} className={used >= limit ? "full" : ""} aria-label={label} />
    </div>
  );
}

export const JobMeter = ({ usage: u }: { usage: PlanUsage }) =>
  <Meter label={useI18n().t(u.business.plan === "free" ? "trial_job" : "jobs_this_month")} used={u.jobs_this_month} limit={u.jobs_per_month_limit} />;

export function AiMeter({ usage: u }: { usage: PlanUsage }) {
  const { t, num } = useI18n();
  if (u.ai_quotes_limit !== null) return <Meter label={t("ai_quotes_used")} used={u.ai_quotes_used} limit={u.ai_quotes_limit} />;
  return <div className="meter"><span>{t("ai_quotes_used")}</span><strong>{t("no_limit", { x: num(u.ai_quotes_used) })}</strong></div>;
}

/** Until when the plan runs, or since when it doesn't. */
export function PlanState({ business: b }: { business: Business }) {
  const { t, date } = useI18n();
  if (!b.plan_expires_at) return <p className="quiet">{t("plan_no_end")}</p>;
  return <p className={b.plan_expired ? "expired" : "quiet"}>{t(b.plan_expired ? "plan_ended" : "plan_until", { when: date(b.plan_expires_at) })}</p>;
}

/** Says why bidding is off, and where to change that. */
export function BidNotice() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data } = useLoad(() => api.myBusiness(), [user!.business_id]);
  if (!data || data.can_bid) return null;
  if (user!.role === "technician" && !user!.is_solo) return <p className="problem lead">{t("cannot_bid_company")}</p>;
  return (
    <p className="problem lead">{t(data.business.plan_expired ? "cannot_bid_expired" : "cannot_bid_free")} <Link className="btn small" to="/plan">{t("plan_choose")}</Link></p>
  );
}

/** What a plan offers, worded as on the "Subscription plans" slide. */
export function PlanFeatures({ info: p }: { info: PlanInfo }) {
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
  return <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>;
}

export function PlanTitle({ info: p }: { info: PlanInfo }) {
  const { t, num } = useI18n();
  return (
    <>
      <div><h3>{t(`plan_${p.plan}`)}</h3><p className="quiet">{t(`plan_${p.plan}_who`)}</p></div>
      <p className="big-price"><strong>{num(p.price_bdt)}</strong><span className="quiet">{t(p.price_bdt ? "plan_price_vat" : "plan_price_month")}</span></p>
    </>
  );
}

export function CustomerPlan({ children, current }: { children?: ReactNode; current?: boolean }) {
  const { t, num } = useI18n();
  return (
    <li className={`card plan-card ${current ? "current" : ""}`}>
      <div><h3>{t("plan_customer")}</h3><p className="quiet">{t("plan_customer_who")}</p></div>
      <p className="big-price"><strong>{num(0)}</strong><span className="quiet">{t("plan_price_month")}</span></p>
      <ul>{(["plan_f_c1", "plan_f_c2", "plan_f_c3", "plan_f_c4"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ul>
      {children}
    </li>
  );
}

/** Every kind of user has a plan page: customers are free, team members are covered by their company. */
export function Plan() {
  const { t } = useI18n();
  const { user } = useAuth();
  if (user!.role === "customer") {
    return (
      <>
        <PageHead title={t("plan")} />
        <p className="notice lead">{t("plan_customer_free")}</p>
        <ul className="cards plan-cards"><CustomerPlan current><span className="badge act">{t("plan_yours")}</span></CustomerPlan></ul>
      </>
    );
  }
  if (user!.role === "technician" && !user!.is_solo) return <TeamMemberPlan />;
  return <PaidPlans />;
}

function TeamMemberPlan() {
  const { t } = useI18n();
  const { user } = useAuth();
  const usage = useLoad(() => api.myBusiness(), [user!.business_id]);
  return (
    <>
      <PageHead title={t("plan")} />
      <p className="notice lead">{t("plan_team_member")} {t("plan_by_owner")}</p>
      <Loaded from={usage}>
        {(u) => (
          <section className="panel narrow">
            <h2>{u.business.name}: {t(`plan_${u.business.plan}`)}</h2>
            <PlanState business={u.business} />
          </section>
        )}
      </Loaded>
    </>
  );
}

function PaidPlans() {
  const { t, money } = useI18n();
  const { user } = useAuth();
  const usage = useLoad(() => api.myBusiness(), [user!.business_id]);
  const all = useLoad(() => api.plans(), []);
  const config = useLoad(() => api.paymentConfig(), []);
  const online = config.data?.online ?? true; // until it is known, no button may take the place of "Pay online"
  return (
    <>
      <PageHead title={t("plan")} />
      <Loaded from={usage}>
        {(u) => (
          <>
            <section className="panel narrow">
              <h2>{t("your_plan")}: {t(`plan_${u.business.plan}`)}</h2>
              <PlanState business={u.business} />
              {u.business.plan_expired && <p className="problem">{t("plan_ended_help")}</p>}
              <JobMeter usage={u} />
              <AiMeter usage={u} />
              {!u.business.is_solo && <Meter label={t("technicians")} used={u.technicians_used} limit={u.technicians_limit} />}
              <p className="hint">{t("plan_opportunity")}</p>
              {u.pending_request && (
                <div className="notice">
                  <p>{t("plan_requested", { plan: t(`plan_${u.pending_request.plan}`), price: `${money(u.pending_request.price_bdt)} + VAT` })}</p>
                  <ConfirmButton className="btn small" label={t("plan_cancel_request")}
                    onConfirm={() => api.cancelPlanRequest().finally(usage.reload)} />
                </div>
              )}
            </section>
            <h2 className="spaced">{t("plan_choose")}</h2>
            <p className="quiet">{t(online ? "plan_how_online" : "plan_how")}</p>
            <ul className="cards plan-cards">
              {(all.data ?? PLANS).filter((p) => p.plan === "free").map((p) => (
                <li key="free" className={`card plan-card ${u.business.plan === "free" ? "current" : ""}`}>
                  <PlanTitle info={p} /><PlanFeatures info={p} />
                  {u.business.plan === "free" && <span className="badge act">{t("plan_yours")}</span>}
                </li>
              ))}
              {u.available_plans.map((p) => <PlanCard key={p.plan} info={p} usage={u} online={online} reload={usage.reload} />)}
            </ul>
          </>
        )}
      </Loaded>
    </>
  );
}

function PlanCard({ info, usage, online, reload }: { info: PlanInfo; usage: PlanUsage; online: boolean; reload: () => Promise<void> }) {
  const { t, num, money } = useI18n();
  const { busy, error, run } = useAction();
  const current = usage.business.plan === info.plan;
  const total = money(info.price_with_vat_bdt);
  return (
    <li className={`card plan-card ${current ? "current" : ""}`}>
      <PlanTitle info={info} />
      <PlanFeatures info={info} />
      <p className="hint">{t("plan_total", { price: total, vat: num(info.vat_percent) })}</p>
      {!usage.business.is_solo && (info.plan === "team") !== usage.business.is_team && <p className="hint">{t(info.plan === "team" ? "plan_becomes_team" : "plan_becomes_business")}</p>}
      <Problem error={error} />
      {online && <div className="act"><PayOnline label={t("plan_pay", { price: total })} pay={(way) => api.payForPlan(info.plan, way)} /></div>}
      <button type="button" className={`btn ${online ? "" : "act"} ${current || online ? "" : "primary"}`} disabled={busy || usage.pending_request?.plan === info.plan}
        onClick={() => run(() => api.requestPlan(info.plan).finally(reload))}>
        {current ? t("plan_renew") : t("plan_ask", { plan: t(`plan_${info.plan}`) })}
      </button>
    </li>
  );
}
