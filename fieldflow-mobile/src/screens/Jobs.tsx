import { useState } from "react";
import { api, type Job, type JobStatus } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ALL_STATUSES, Btn, Empty, Filters, JobRows, Loaded, Pager, Screen, statusKey, useBidCount } from "../ui";

const PAGE = 20;

/** A tab, and for an owner also a page of its own. */
export function Jobs({ route }: { route?: { params?: { mine?: boolean } } }) {
  const mine = !!route?.params?.mine;
  const { t } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const [status, setStatus] = useState<JobStatus | "all">("all");
  const [page, setPage] = useState(0);
  // One extra row tells us whether there is a next page.
  const jobs = useLoad(() => api.jobs({ status: status === "all" ? undefined : status, limit: PAGE + 1, offset: page * PAGE, mine }), [status, page, mine]);
  const bidCount = useBidCount();
  const role = user!.role;

  function side(job: Job) {
    if (role === "technician" || mine) return job.customer_name ?? "";
    if (job.technician_name) return job.technician_name;
    return role === "customer" ? bidCount(job.bid_count) : t("not_assigned");
  }

  return (
    <Screen reload={jobs.reload}>
      {((role === "owner" && !mine) || role === "customer") && <Btn primary label={t(role === "owner" ? "new_job" : "request_job")} onPress={() => go.to("NewJob")} />}
      <Filters value={status} onPick={(s) => { setStatus(s); setPage(0); }}
        options={[{ value: "all" as const, label: t("all") }, ...ALL_STATUSES.map((s) => ({ value: s, label: t(statusKey(s)) }))]} />
      <Loaded from={jobs}>
        {(rows) => (
          <>
            {rows.length === 0
              ? <Empty>{t(status !== "all" || page || mine ? "no_jobs_filter" : `no_jobs_${role}`)}</Empty>
              : <JobRows jobs={rows.slice(0, PAGE)} side={side} />}
            <Pager page={page} hasNext={rows.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}
