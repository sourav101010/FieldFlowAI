import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { api, ApiError, type Job, type JobStatus } from "../api";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n, type TextKey } from "../i18n";
import { whereIs } from "../locations";
import { JobPhotos } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, localInput, PageHead, Person, Problem, Route, Stars } from "../ui";
import { CustomerNote, JobBids } from "./JobBids";
import { JobPayment } from "./Payments";
import { Quotes } from "./Quotes";
import { RateTechnician } from "./RateTechnician";

const NEXT: Partial<Record<JobStatus, JobStatus>> = {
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
  const role = user!.role;
  const posted = role === "customer" || role === "owner"; // the people who may add photos
  const over = job.data?.status === "completed" || job.data?.status === "cancelled";
  // A job that isn't theirs yet may still be open for bids.
  if ((role === "technician" || role === "owner") && job.error instanceof ApiError && job.error.status === 404) {
    return <Navigate to={`/open/${id}`} replace />;
  }
  return (
    <>
      <Link className="back" to="/jobs">← {t("back_to_jobs")}</Link>
      <Loaded from={job}>
        {(j) => (
          <>
            <PageHead title={j.title}><span className="tag">{t(categoryKey(j.category))}</span></PageHead>
            {state?.photosFailed && <p className="problem" role="alert">{t("photos_not_saved")}</p>}
            <Route status={j.status} labelled />
            {j.status === "cancelled" && <p className="problem">{t(role === "customer" ? "you_cancelled" : "job_was_cancelled")}</p>}
            <div className="split">
              <div>
                <section className="panel">
                  <p className="prose">{j.description}</p>
                  {j.customer_note && role !== "customer" && (
                    <div className="notice"><strong>{t("customer_note")}</strong><p className="prose">{j.customer_note}</p></div>
                  )}
                  <dl>
                    {j.scheduled_at && <><dt>{t("scheduled")}</dt><dd><strong>{date(j.scheduled_at)}</strong></dd></>}
                    {j.budget_bdt !== null && <><dt>{t("budget_label")}</dt><dd>{money(j.budget_bdt)}</dd></>}
                    {j.agreed_price_bdt !== null && <><dt>{t("agreed_price")}</dt><dd><strong>{money(j.agreed_price_bdt)}</strong></dd></>}
                    <dt>{t("address")}</dt><dd>{whereIs(j, lang) || "–"}</dd>
                    <dt>{t("technician")}</dt><dd>{j.technician_id === user!.id ? t("you")
                      : j.technician_name ? <Person name={j.technician_name} picture={j.technician_picture} to={`/technicians/${j.technician_id}`} phone={j.technician_phone} />
                      : t("not_assigned")}</dd>
                    {role !== "owner" && j.owner_name && <><dt>{t("owner_of_team")}</dt><dd><Person name={j.owner_name} picture={j.owner_picture} phone={j.owner_phone} /></dd></>}
                    {role !== "customer" && (
                      <><dt>{t("customer")}</dt>
                        <dd>{j.customer_name ? <Person name={j.customer_name} picture={j.customer_picture} phone={j.customer_phone} /> : t("no_customer")}</dd></>
                    )}
                    <dt>{t("created")}</dt><dd>{date(j.created_at)}</dd>
                  </dl>
                </section>
                {role !== "technician" && <JobBids job={j} reload={job.reload} />}
                <JobPhotos jobId={j.id} photos={j.photos} canAdd={posted && !over}
                  canRemove={posted && j.status === "new"} reload={job.reload} />
                {(role !== "technician" || (user!.is_solo && j.business_id === user!.business_id)) && <Quotes job={j} />}
              </div>
              <div>
                {role === "customer" && j.can_set_visit_time && <VisitTime key={j.scheduled_at} job={j} reload={job.reload} />}
                {(role === "owner" || role === "technician") && <Progress job={j} reload={job.reload} />}
                {j.status === "completed" && <JobPayment job={j} reload={job.reload} />}
                {role === "customer" && j.status === "completed" && <RateTechnician job={j} reload={job.reload} />}
                {role !== "customer" && j.rating && (
                  <section className="panel">
                    <h2>{t("rating_from_customer")}</h2>
                    <p><Stars value={j.rating.stars} /></p>
                    {j.rating.comment && <p className="prose">{j.rating.comment}</p>}
                  </section>
                )}
                {role === "customer" && j.technician_id !== null && !over && <CustomerNote job={j} reload={job.reload} />}
                {role === "customer" && (j.can_cancel || j.can_delete) && <ChangedMind job={j} reload={job.reload} />}
                {role !== "customer" && <CheckIns job={j} />}
              </div>
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

/** The customer calls the job off, or removes a request no business has had yet. */
function ChangedMind({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <section className="panel">
      <h2>{t("changed_mind")}</h2>
      {job.can_cancel && (
        <>
          <p className="quiet">{t("cancel_until")}</p>
          <ConfirmButton className="btn wide" label={t("cancel_job")} note={t("cancel_job_note")} no={t("keep_job")}
            onConfirm={() => api.cancelJob(job.id).finally(reload)} />
        </>
      )}
      {job.can_delete && (
        <ConfirmButton className="btn wide danger" label={t("delete_job")} note={t("delete_job_note")} no={t("keep_job")}
          onConfirm={async () => { await api.deleteJob(job.id); navigate("/jobs", { replace: true }); }} />
      )}
    </section>
  );
}

/** Only the customer chooses when the work is done, and can change it until they accept a bid. */
function VisitTime({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, date } = useI18n();
  const [changing, setChanging] = useState(false);
  const [bad, setBad] = useState<string>();
  const { formProps, errors, error, busy } = useForm(async (v) => {
    const when = new Date(v.when);
    const wrong = when.getTime() > Date.now() ? undefined : t("bad_time");
    setBad(wrong);
    if (wrong) return;
    await api.setVisit(job.id, when);
    setChanging(false);
    await reload();
  });
  if (!job.needs_visit_time && !changing) {
    return (
      <section className="panel">
        <h2>{t("scheduled")}</h2>
        <p><strong>{date(job.scheduled_at!)}</strong></p>
        <p className="quiet">{t("visit_note_plain")}</p>
        <button type="button" className="btn" onClick={() => setChanging(true)}>{t("visit_change")}</button>
      </section>
    );
  }
  return (
    <section className={`panel ${job.needs_visit_time ? "attention" : ""}`}>
      <h2>{t("job_when")}</h2>
      <p className="quiet">{t(job.needs_visit_time ? "visit_note" : "visit_note_plain")}</p>
      <form {...formProps}>
        <Field label={t("scheduled")} name="when" type="datetime-local" required min={localInput(new Date())}
          defaultValue={job.scheduled_at ? localInput(new Date(job.scheduled_at)) : undefined} error={errors.when ?? bad} />
        <Problem error={error} />
        <button className="btn primary wide" disabled={busy}>{t("visit_save")}</button>
        {changing && <button type="button" className="btn wide" onClick={() => setChanging(false)}>{t("cancel")}</button>}
      </form>
    </section>
  );
}

function Progress({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const next = NEXT[job.status];
  const canAssign = user!.role === "owner" && (job.status === "new" || job.status === "assigned");
  if (!next && !canAssign) return null;
  return (
    <section className="panel">
      <h2>{t("progress")}</h2>
      {next && (
        <ConfirmButton key={next} className="btn primary wide" label={t(`go_${next}` as TextKey)} note={t("status_no_undo")}
          onConfirm={() => api.setStatus(job.id, next).finally(reload)} />
      )}
      {canAssign && <Assign job={job} reload={reload} />}
      {canAssign && job.status === "new" && job.customer_id !== null && <Link to={`/open/${job.id}`}>{t("bid_on_this_job")}</Link>}
    </section>
  );
}

function Assign({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const team = useLoad(() => api.technicians(), []);
  const [picked, setPicked] = useState("");
  const { busy, error, run } = useAction();
  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => { await api.assign(job.id, Number(picked)); setPicked(""); await reload(); });
  }
  return (
    <Loaded from={team}>
      {(list) => list.length === 0
        ? <p>{t("no_technicians")} <Link to="/team">{t("invite_one")}</Link></p>
        : (
          <form onSubmit={submit} className="assign">
            <label htmlFor="technician">{t(job.technician_id ? "change_technician" : "assign_technician")}</label>
            <div className="row">
              <select id="technician" value={picked} onChange={(e) => setPicked(e.target.value)}>
                <option value="">{t("choose_technician")}</option>
                {list.filter((u) => u.is_active && u.id !== job.technician_id).map((u) => <option key={u.id} value={u.id}>{u.id === user!.id ? t("you_name", { name: u.full_name }) : u.full_name}</option>)}
              </select>
              <button className="btn" disabled={busy || !picked}>{t("assign")}</button>
            </div>
            <Problem error={error} />
          </form>
        )}
    </Loaded>
  );
}

function CheckIns({ job }: { job: Job }) {
  const { t, date, num } = useI18n();
  const { user } = useAuth();
  const list = useLoad(() => api.checkins(job.id), [job.id]);
  const { busy, error, run } = useAction();
  const [geoError, setGeoError] = useState<TextKey | null>(null);
  const canCheckIn = job.technician_id === user!.id && ["assigned", "on_the_way", "in_progress"].includes(job.status);

  function checkIn() {
    setGeoError(null);
    run(async () => {
      let position: GeolocationPosition;
      try {
        position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20_000 }));
      } catch (e) {
        setGeoError((e as GeolocationPositionError).code === 1 ? "geo_denied" : "geo_failed");
        return;
      }
      await api.checkIn(job.id, position.coords.latitude, position.coords.longitude);
      await list.reload();
    });
  }

  return (
    <section className="panel">
      <h2>{t("checkins")}</h2>
      {canCheckIn && <button className="btn wide" disabled={busy} onClick={checkIn}>{t(busy ? "locating" : "check_in")}</button>}
      {geoError && <p className="problem" role="alert">{t(geoError)}</p>}
      <Problem error={error} />
      <Loaded from={list}>
        {(rows) => rows.length === 0 ? <p className="quiet">{t("no_checkins")}</p> : (
          <ul className="plain">
            {rows.map((c) => (
              <li key={c.id}>
                <span>{date(c.created_at)}<small>{num(+c.latitude.toFixed(3))}, {num(+c.longitude.toFixed(3))}</small></span>
                <a href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`} target="_blank" rel="noreferrer">{t("open_map")}</a>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}
