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
  const isTeam = useAuth().user!.is_team;
  const waiting = useLoad(() => api.bids({ waiting: true, limit: 50 }), []);
  const latest = useLoad(async () => isTeam ? api.bids({ limit: 5 }) : [], [isTeam]);
  const usage = useLoad(() => api.myBusiness(), []);
  const jobs = useLoad(async () => {
    const [waiting, ...active] = await Promise.all(
      (["new", "in_progress", "on_the_way", "assigned"] as const).map((status) => api.jobs({ status, limit: 50 })));
    return { waiting, active: active.flat() };
  }, []);
  return (
    <>
      <PageHead title={usage.data?.business.name ?? t("overview")}>
        <div className="row"><Link className="btn" to="/jobs">{t("all_jobs")}</Link><Link className="btn primary" to="/jobs/new">{t("new_job")}</Link></div>
      </PageHead>
      {waiting.data && (!isTeam || waiting.data.length > 0) && (
        <section className={`panel lead ${waiting.data.length ? "attention" : ""}`}>
          <h2>{t("waiting_approval")}</h2>
          {waiting.data.length ? <Approvals bids={waiting.data} reload={waiting.reload} /> : <p className="quiet">{t("no_waiting_approval")}</p>}
        </section>
      )}
      {isTeam && latest.data && (
        <section className="panel lead">
          <h2>{t("bids_of_team")}</h2>
          {latest.data.length ? <Approvals bids={latest.data} reload={latest.reload} readOnly /> : <p className="quiet">{t("no_team_bids")}</p>}
        </section>
      )}
      {usage.data && <DashboardPanel on={usage.data.dashboard} />}
      <div className="split">
        <Loaded from={jobs}>
          {({ waiting, active }) => (
            <div>
              <section className="panel attention">
                <h2>{t("needs_technician")}</h2>
                {waiting.length ? <JobRows jobs={waiting} /> : <p className="quiet">{t("all_assigned")}</p>}
              </section>
              <section className="panel">
                <h2>{t("under_way")}</h2>
                {active.length ? <JobRows jobs={active} side={(job) => job.technician_name ?? ""} /> : <p className="quiet">{t("none_under_way")}</p>}
              </section>
            </div>
          )}
        </Loaded>
        <Loaded from={usage}>
          {(u) => (
            <div>
              <section className="panel">
                <h2>{t("your_plan")}: {t(`plan_${u.business.plan}`)}</h2>
                <PlanState business={u.business} />
                <JobMeter usage={u} />
                <AiMeter usage={u} />
                <Meter label={t("technicians")} used={u.technicians_used} limit={u.technicians_limit} />
                <Link to="/plan">{t("plan_choose")}</Link>
              </section>
              <section className="panel">
                <h2>{t("request_link")}</h2>
                <p>{t("request_link_help", { id: num(u.business.id) })}</p>
                <CopyBox label={t("request_link")} value={`${location.origin}/request?business=${u.business.id}`} />
              </section>
            </div>
          )}
        </Loaded>
      </div>
    </>
  );
}
