import type { ReactNode } from "react";
import { View } from "react-native";
import { api, type Business, type PlanInfo, type PlanUsage } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useAction, useLoad } from "../hooks";
import { PLANS } from "../plans";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Btn, ConfirmButton, H2, Hint, Loaded, Notice, Panel, Problem, Screen, T } from "../ui";
import { PayOnline } from "./Payments";

export function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const { t, num } = useI18n();
  const share = limit ? Math.min(1, used / limit) : 1;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><T style={{ flex: 1 }}>{label}</T><T semi>{t("x_of_y", { x: num(used), y: num(limit) })}</T></View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line, overflow: "hidden" }}>
        <View style={{ height: 8, width: `${share * 100}%`, backgroundColor: used >= limit ? C.marigold : C.greenBright }} />
      </View>
    </View>
  );
}

export const JobMeter = ({ usage: u }: { usage: PlanUsage }) =>
  <Meter label={useI18n().t(u.business.plan === "free" ? "trial_job" : "jobs_this_month")} used={u.jobs_this_month} limit={u.jobs_per_month_limit} />;

export function AiMeter({ usage: u }: { usage: PlanUsage }) {
  const { t, num } = useI18n();
  if (u.ai_quotes_limit !== null) return <Meter label={t("ai_quotes_used")} used={u.ai_quotes_used} limit={u.ai_quotes_limit} />;
  return <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T>{t("ai_quotes_used")}</T><T semi>{t("no_limit", { x: num(u.ai_quotes_used) })}</T></View>;
}

/** Until when the plan runs, or since when it doesn't. */
export function PlanState({ business: b }: { business: Business }) {
  const { t, date } = useI18n();
  if (!b.plan_expires_at) return <T quiet>{t("plan_no_end")}</T>;
  return <T semi={b.plan_expired} color={b.plan_expired ? C.red : C.muted}>{t(b.plan_expired ? "plan_ended" : "plan_until", { when: date(b.plan_expires_at) })}</T>;
}

/** Says why bidding is off, and where to change that. */
export function BidNotice() {
  const { t } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const { data } = useLoad(() => api.myBusiness(), [user!.business_id]);
  if (!data || data.can_bid) return null;
  if (user!.role === "technician" && !user!.is_solo) return <Notice bad>{t("cannot_bid_company")}</Notice>;
  return (
    <Notice bad>
      <T color={C.redInk}>{t(data.business.plan_expired ? "cannot_bid_expired" : "cannot_bid_free")}</T>
      <Btn small label={t("plan_choose")} onPress={() => go.to("Plan")} />
    </Notice>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return <>{lines.map((l) => <View key={l} style={{ flexDirection: "row", gap: 8 }}><T bold>✓</T><T style={{ flex: 1 }}>{l}</T></View>)}</>;
}

/** What a plan offers, worded as on the "Subscription plans" slide. */
export function PlanFeatures({ info: p }: { info: PlanInfo }) {
  const { t, num } = useI18n();
  const free = p.plan === "free";
  return <Lines lines={[
    free ? t("plan_f_user") : p.technicians === 1 ? t("plan_f_tech1") : t("plan_f_techs", { n: num(p.technicians) }),
    free ? t("plan_f_onejob") : t("plan_f_jobs_month", { n: num(p.jobs_per_month) }),
    p.ai_quotes_per_month === null ? t("plan_f_ai_all") : t(free ? "plan_f_ai_few" : "plan_f_ai", { n: num(p.ai_quotes_per_month) }),
    ...(p.dashboard ? [t("plan_f_dashboard")] : []),
    free ? t("plan_f_upgrade") : t("plan_f_bid"),
    ...(p.technicians > 1 ? [t(p.plan === "team" ? "plan_f_free_bids" : "plan_f_approve")] : []),
  ]} />;
}

export function PlanTitle({ info: p }: { info: PlanInfo }) {
  const { t, num } = useI18n();
  return (
    <>
      <View><T size={20} bold>{t(`plan_${p.plan}`)}</T><Hint>{t(`plan_${p.plan}_who`)}</Hint></View>
      <View><T size={34} bold>{num(p.price_bdt)}</T><Hint>{t(p.price_bdt ? "plan_price_vat" : "plan_price_month")}</Hint></View>
    </>
  );
}

export function CustomerPlan({ current, children }: { current?: boolean; children?: ReactNode }) {
  const { t, num } = useI18n();
  return (
    <Panel style={current && { borderColor: C.greenBright, borderWidth: 2 }}>
      <View><T size={20} bold>{t("plan_customer")}</T><Hint>{t("plan_customer_who")}</Hint></View>
      <View><T size={34} bold>{num(0)}</T><Hint>{t("plan_price_month")}</Hint></View>
      <Lines lines={(["plan_f_c1", "plan_f_c2", "plan_f_c3", "plan_f_c4"] as const).map((k) => t(k))} />
      {children}
    </Panel>
  );
}

/** Every kind of user has a plan page: customers are free, team members are covered by their company. */
export function Plan() {
  const { t } = useI18n();
  const { user } = useAuth();
  if (user!.role === "customer") return <Screen><Notice>{t("plan_customer_free")}</Notice><CustomerPlan current /></Screen>;
  if (user!.role === "technician" && !user!.is_solo) return <TeamMemberPlan />;
  return <PaidPlans />;
}

function TeamMemberPlan() {
  const { t } = useI18n();
  const { user } = useAuth();
  const usage = useLoad(() => api.myBusiness(), [user!.business_id]);
  return (
    <Screen reload={usage.reload}>
      <Notice>{`${t("plan_team_member")} ${t("plan_by_owner")}`}</Notice>
      <Loaded from={usage}>
        {(u) => <Panel><H2>{u.business.name}: {t(`plan_${u.business.plan}`)}</H2><PlanState business={u.business} /></Panel>}
      </Loaded>
    </Screen>
  );
}

function PaidPlans() {
  const { t, money } = useI18n();
  const all = useLoad(() => api.plans(), []);
  const { user } = useAuth();
  const usage = useLoad(() => api.myBusiness(), [user!.business_id]);
  const config = useLoad(() => api.paymentConfig(), []);
  const online = config.data?.online ?? true; // until it is known, no button may take the place of "Pay online"
  return (
    <Screen reload={usage.reload}>
      <Loaded from={usage}>
        {(u) => (
          <>
            <Panel>
              <H2>{t("your_plan")}: {t(`plan_${u.business.plan}`)}</H2>
              <PlanState business={u.business} />
              {u.business.plan_expired && <Notice bad>{t("plan_ended_help")}</Notice>}
              <JobMeter usage={u} />
              <AiMeter usage={u} />
              {!u.business.is_solo && <Meter label={t("technicians")} used={u.technicians_used} limit={u.technicians_limit} />}
              <Hint>{t("plan_opportunity")}</Hint>
              {u.pending_request && (
                <Notice>
                  <T>{t("plan_requested", { plan: t(`plan_${u.pending_request.plan}`), price: `${money(u.pending_request.price_bdt)} + VAT` })}</T>
                  <ConfirmButton small label={t("plan_cancel_request")} onConfirm={() => api.cancelPlanRequest().finally(usage.reload)} />
                </Notice>
              )}
            </Panel>
            <H2>{t("plan_choose")}</H2>
            <T quiet>{t(online ? "plan_how_online" : "plan_how")}</T>
            {(all.data ?? PLANS).filter((p) => p.plan === "free").map((p) => (
              <Panel key="free" style={u.business.plan === "free" && { borderColor: C.greenBright, borderWidth: 2 }}>
                <PlanTitle info={p} /><PlanFeatures info={p} />{u.business.plan === "free" && <T semi>{t("plan_yours")}</T>}
              </Panel>
            ))}
            {u.available_plans.map((p) => <PlanCard key={p.plan} info={p} usage={u} online={online} reload={usage.reload} />)}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function PlanCard({ info, usage, online, reload }: { info: PlanInfo; usage: PlanUsage; online: boolean; reload: () => Promise<void> }) {
  const { t, num, money } = useI18n();
  const { busy, error, run } = useAction();
  const current = usage.business.plan === info.plan;
  const total = money(info.price_with_vat_bdt);
  return (
    <Panel style={current && { borderColor: C.greenBright, borderWidth: 2 }}>
      <PlanTitle info={info} />
      <PlanFeatures info={info} />
      <Hint>{t("plan_total", { price: total, vat: num(info.vat_percent) })}</Hint>
      {!usage.business.is_solo && (info.plan === "team") !== usage.business.is_team && <Hint>{t(info.plan === "team" ? "plan_becomes_team" : "plan_becomes_business")}</Hint>}
      <Problem error={error} />
      {online && <PayOnline label={t("plan_pay", { price: total })} pay={(way) => api.payForPlan(info.plan, way)} />}
      <Btn primary={!current && !online} disabled={busy || usage.pending_request?.plan === info.plan}
        label={current ? t("plan_renew") : t("plan_ask", { plan: t(`plan_${info.plan}`) })}
        onPress={() => run(() => api.requestPlan(info.plan).finally(reload))} />
    </Panel>
  );
}
