import { Link, useSearchParams } from "react-router";
import { api, type Job, type JobStatus } from "../api";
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
  const mine = ownerWorks(user!) && params.has("mine");
  const page = Math.max(0, Math.floor(Number(params.get("page")) || 0));
  // One extra row tells us whether there is a next page.
  const jobs = useLoad(() => api.jobs({ status, mine, limit: PAGE + 1, offset: page * PAGE }), [status, page, mine]);
  const bidCount = useBidCount();
  const role = user!.role;

  function show(nextStatus: JobStatus | undefined, nextPage = 0) {
    const q = new URLSearchParams(mine ? { mine: "1" } : undefined);
    if (nextStatus) q.set("status", nextStatus);
    if (nextPage) q.set("page", String(nextPage));
    setParams(q);
  }

  function side(job: Job) {
    if (role === "technician" || mine) return job.customer_name ?? "";
    if (job.technician_name) return job.technician_name;
    return role === "customer" ? bidCount(job.bid_count) : t("not_assigned");
  }

  return (
    <>
      <PageHead title={t((role === "owner" && !mine) || role === "admin" ? "jobs" : "my_jobs")}>
        {role === "owner" && <Link className="btn primary" to="/jobs/new">{t("new_job")}</Link>}
        {role === "customer" && <Link className="btn primary" to="/request">{t("request_job")}</Link>}
      </PageHead>
      <div className="filters">
        {[undefined, ...ALL_STATUSES].map((s) => (
          <button key={s ?? "all"} type="button" aria-pressed={s === status} onClick={() => show(s)}>
            {t(s ? statusKey(s) : "all")}
          </button>
        ))}
      </div>
      <Loaded from={jobs}>
        {(rows) => (
          <>
            {rows.length === 0
              ? <p className="empty">{t(status || page || mine ? "no_jobs_filter" : `no_jobs_${role}`)}</p>
              : <JobRows jobs={rows.slice(0, PAGE)} side={side} />}
            <Pager page={page} hasNext={rows.length > PAGE} go={(p) => show(status, p)} />
          </>
        )}
      </Loaded>
    </>
  );
}
