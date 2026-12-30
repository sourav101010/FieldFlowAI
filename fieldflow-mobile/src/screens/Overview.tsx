import { api } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Btn, CopyBox, H1, H2, JobRows, Link, Loaded, Panel, Screen, T } from "../ui";
import { Approvals } from "./Bids";
import { DashboardPanel } from "./Dashboard";
import { AiMeter, JobMeter, Meter, PlanState } from "./Plan";

export function Overview() {
  const { t, num } = useI18n();
  const go = useGo();
  const isTeam = useAuth().user!.is_team;
  const latest = useLoad(async () => isTeam ? api.bids({ limit: 5 }) : [], [isTeam]);
  const waiting = useLoad(() => api.bids({ waiting: true, limit: 50 }), []);
  const usage = useLoad(() => api.myBusiness(), []);
  const jobs = useLoad(async () => {
    const [waiting, ...active] = await Promise.all(
      (["new", "in_progress", "on_the_way", "assigned"] as const).map((status) => api.jobs({ status, limit: 50 })));
    return { waiting, active: active.flat() };
  }, []);
  return (
    <Screen reload={() => Promise.all([waiting.reload(), latest.reload(), usage.reload(), jobs.reload()])}>
      <H1>{usage.data?.business.name ?? t("overview")}</H1>
      <Btn primary label={t("new_job")} onPress={() => go.to("NewJob")} />
      <Btn label={t("all_jobs")} onPress={() => go.to("AllJobs")} />
      {waiting.data && (!isTeam || waiting.data.length > 0) && (
        <Panel attention={waiting.data.length > 0}>
          <H2>{t("waiting_approval")}</H2>
          {waiting.data.length ? <Approvals bids={waiting.data} reload={waiting.reload} /> : <T quiet>{t("no_waiting_approval")}</T>}
        </Panel>
      )}
      {isTeam && latest.data && (
        <Panel>
          <H2>{t("bids_of_team")}</H2>
          {latest.data.length ? <Approvals bids={latest.data} reload={latest.reload} readOnly /> : <T quiet>{t("no_team_bids")}</T>}
        </Panel>
      )}
      {usage.data && <DashboardPanel on={usage.data.dashboard} />}
      <Loaded from={jobs}>
        {({ waiting, active }) => (
          <>
            <H2>{t("needs_technician")}</H2>
            {waiting.length ? <JobRows jobs={waiting} /> : <T quiet>{t("all_assigned")}</T>}
            <H2>{t("under_way")}</H2>
            {active.length ? <JobRows jobs={active} side={(job) => job.technician_name ?? ""} /> : <T quiet>{t("none_under_way")}</T>}
          </>
        )}
      </Loaded>
      <Loaded from={usage}>
        {(u) => (
          <>
            <Panel>
              <H2>{t("your_plan")}: {t(`plan_${u.business.plan}`)}</H2>
              <PlanState business={u.business} />
              <JobMeter usage={u} />
              <AiMeter usage={u} />
              <Meter label={t("technicians")} used={u.technicians_used} limit={u.technicians_limit} />
              <Link onPress={() => go.to("Plan")}>{t("plan_choose")}</Link>
            </Panel>
            <Panel>
              <H2>{t("request_link")}</H2>
              <T>{t("request_link_help", { id: num(u.business.id) })}</T>
              <CopyBox value={String(u.business.id)} share={`FieldFlow: ${u.business.name}, ${t("business_no")} ${num(u.business.id)}`} />
            </Panel>
          </>
        )}
      </Loaded>
    </Screen>
  );
}
