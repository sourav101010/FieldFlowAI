import { useId, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { api, ApiError, type Bid, type Job, type Location, type OpenJob } from "../api";
import { needsApproval as asksOwner, ownerWorks } from "../accounts";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { whereIs } from "../locations";
import { Gallery, Thumb } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, PageHead, Pager, Problem, toNumber, useBidCount } from "../ui";
import { Approvals, BID_COLOUR } from "./Bids";
import { BidNotice } from "./Plan";

const PAGE = 20;

export function OpenJobs() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const ignored = params.has("ignored");
  const [page, setPage] = useState(0);
  const [place, setPlace] = useState<Location | null>(null);
  const jobs = useLoad(() => api.openJobs({ ignored, limit: PAGE + 1, offset: page * PAGE, location: place?.id }), [ignored, page, place?.id]);
  const user = useAuth().user!;
  const inCompany = (user.role === "technician" && !user.is_solo) || ownerWorks(user);
  const toTake = useLoad<Job[]>(async () => inCompany ? api.jobsToTake() : [], [inCompany, user.business_id]);
  const mine = new Set(toTake.data?.map((j) => j.id)); // shown in their own list above
  return (
    <>
      <PageHead title={t("open_jobs")} />
      <BidNotice />
      {!ignored && !!toTake.data?.length && (
        <section className="lead">
          <h2>{t("to_take")}</h2>
          <p className="quiet">{t("to_take_t")}</p>
          <ul className="cards">{toTake.data.map((j) => <TakeCard key={j.id} job={j} reload={toTake.reload} />)}</ul>
        </section>
      )}
      <div className="filters">
        {[false, true].map((v) => (
          <button key={String(v)} type="button" aria-pressed={v === ignored}
            onClick={() => { setPage(0); setParams(v ? { ignored: "1" } : {}); }}>{t(v ? "ignored_jobs" : "available")}</button>
        ))}
      </div>
      <div className="place"><LocationPicker value={place} empty={t("all_bangladesh")} onClear={() => { setPage(0); setPlace(null); }} onPick={(l) => { setPage(0); setPlace(l); }} /></div>
      <Loaded from={jobs}>
        {(list) => (
          <>
            {list.every((j) => !ignored && mine.has(j.id))
              ? <p className="empty">{t(ignored ? "no_ignored" : "no_open_jobs")}</p>
              : <ul className="cards">{list.slice(0, PAGE).filter((j) => ignored || !mine.has(j.id)).map((j) => <Card key={j.id} job={j} reload={jobs.reload} />)}</ul>}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}

/** A job of the technician's own company that nobody has yet. */
function TakeCard({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, money, date, lang } = useI18n();
  const navigate = useNavigate();
  return (
    <li className="card">
      {job.photos[0] && <div className="card-photo"><Thumb path={`/jobs/${job.id}/photos/${job.photos[0].id}`} label="" /></div>}
      <div className="card-body">
        <span className="tag">{t(categoryKey(job.category))}</span>
        <h2>{job.title}</h2>
        <p className="prose">{job.description}</p>
        <p className="quiet">{whereIs(job, lang) && `${whereIs(job, lang)} · `}{date(job.created_at)}</p>
        {job.scheduled_at && <p>{t("scheduled")}: <strong>{date(job.scheduled_at)}</strong></p>}
        {job.budget_bdt !== null && <p>{t("customer_budget")}: <strong className="price">{money(job.budget_bdt)}</strong></p>}
        <div className="row">
          <ConfirmButton className="btn primary small" label={t("take_job")} note={t("take_job_note")}
            onConfirm={async () => { try { await api.takeJob(job.id); navigate(`/jobs/${job.id}`); } finally { reload(); } }} />
          {job.customer_id !== null && <Link className="btn small" to={`/open/${job.id}`}>{t("look_and_bid")}</Link>}
        </div>
      </div>
    </li>
  );
}

function Card({ job, reload }: { job: OpenJob; reload: () => Promise<void> }) {
  const { t, num, money, date, lang } = useI18n();
  const bidCount = useBidCount();
  const { busy, error, run } = useAction();
  const { user } = useAuth();
  // Owners see how far their company is with this job: with the customer, or waiting for their approval.
  const company = job.team_bids.find((b) => b.status === "pending") ?? job.team_bids.find((b) => b.status === "awaiting_approval") ?? job.team_bids[0];
  const bid = job.my_bid ?? company;
  return (
    <li className="card">
      {job.photos[0] && (
        <Link to={`/open/${job.id}`} className="card-photo" tabIndex={-1} aria-hidden="true">
          <Thumb path={`/jobs/${job.id}/photos/${job.photos[0].id}`} label="" />
          {job.photos.length > 1 && <span>{num(job.photos.length)}</span>}
        </Link>
      )}
      <div className="card-body">
        <span className="tag">{t(categoryKey(job.category))}</span>
        <h2><Link to={`/open/${job.id}`}>{job.title}</Link></h2>
        <p className="clamp">{job.description}</p>
        <p className="quiet">{whereIs(job, lang) && `${whereIs(job, lang)} · `}{date(job.created_at)}</p>
        {job.scheduled_at && <p>{t("scheduled")}: <strong>{date(job.scheduled_at)}</strong></p>}
        {job.budget_bdt !== null && <p>{t("customer_budget")}: <strong className="price">{money(job.budget_bdt)}</strong></p>}
        <p>{bid
          ? <span className={`badge ${BID_COLOUR[bid.status]}`}>{t(job.my_bid ? "your_bid" : "company_bid")}: {money(bid.price_bdt)} · {t(`bid_${bid.status}`)}</span>
          : <span className="quiet">{bidCount(job.bid_count)}</span>}</p>
        <div className="row">
          <Link className="btn primary small" to={`/open/${job.id}`}>{t(user!.role === "owner" || !job.my_bid ? "look_and_bid" : "update_bid")}</Link>
          {!isWaiting(job.my_bid) && (
            <button type="button" className="btn small" disabled={busy}
              onClick={() => run(() => api.setIgnored(job.id, !job.ignored).finally(reload))}>
              {t(job.ignored ? "stop_ignoring" : "ignore")}
            </button>
          )}
        </div>
        <Problem error={error} />
      </div>
    </li>
  );
}

export function OpenJobDetail() {
  const id = Number(useParams().id);
  const { t, date, money, lang } = useI18n();
  const bidCount = useBidCount();
  const isOwner = useAuth().user!.role === "owner";
  // When the customer accepts this technician's bid the job stops being open and becomes theirs.
  const [won, setWon] = useState(false);
  const job = useLoad(() => api.openJob(id).catch(async (e) => {
    if (e instanceof ApiError && e.status === 404) await api.job(id).then(() => setWon(true), () => {});
    throw e;
  }), [id]);
  const { busy, error, run } = useAction();
  if (won) return <Navigate to={`/jobs/${id}`} replace />;
  return (
    <>
      <Link className="back" to="/open">← {t("back_to_open")}</Link>
      <Loaded from={job}>
        {(j) => (
          <>
            <PageHead title={j.title}><span className="tag">{t(categoryKey(j.category))}</span></PageHead>
            <div className="split">
              <section className="panel">
                <p className="prose">{j.description}</p>
                {j.photos.length > 0 && <Gallery base={`/jobs/${j.id}/photos`} photos={j.photos} />}
                <dl>
                  {j.scheduled_at && <><dt>{t("scheduled")}</dt><dd><strong>{date(j.scheduled_at)}</strong></dd></>}
                  {j.budget_bdt !== null && <><dt>{t("customer_budget")}</dt><dd><strong>{money(j.budget_bdt)}</strong></dd></>}
                  <dt>{t("address")}</dt><dd>{whereIs(j, lang) || "–"}</dd>
                  <dt>{t("created")}</dt><dd>{date(j.created_at)}</dd>
                  <dt>{t("bids")}</dt><dd>{bidCount(j.bid_count)}</dd>
                </dl>
              </section>
              <div>
              <BidNotice />
              {j.team_bids.length > 0 && (
                <section className={`panel ${isOwner && j.team_bids.some((b) => b.status === "awaiting_approval") ? "attention" : ""}`}>
                  <h2>{t("company_bids")}</h2>
                  <Approvals bids={j.team_bids} reload={job.reload} readOnly={!isOwner} />
                </section>
              )}
              <section className="panel">
                <h2>{t(isOwner ? "bid_as_company" : j.my_bid ? "your_bid" : "place_bid")}</h2>
                {isOwner
                  ? <OwnerBid job={j} reload={job.reload} />
                  : <BidForm key={j.my_bid?.id ?? "new"} jobId={j.id} bid={j.my_bid} budget={j.budget_bdt} reload={job.reload} />}
                {!isWaiting(j.my_bid) && (
                  <button type="button" className="btn" disabled={busy}
                    onClick={() => run(() => api.setIgnored(j.id, !j.ignored).finally(job.reload))}>
                    {t(j.ignored ? "stop_ignoring" : "ignore")}
                  </button>
                )}
                <Problem error={error} />
              </section>
              </div>
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

const isWaiting = (bid: Bid | null) => bid?.status === "pending" || bid?.status === "awaiting_approval";

/** The owner bids for the company and says who will do the work. */
function OwnerBid({ job, reload }: { job: OpenJob; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const id = useId();
  const { user } = useAuth();
  const team = useLoad(() => api.technicians(), []);
  const [picked, setPicked] = useState(() => job.team_bids.find((b) => b.status === "pending")?.technician_id ?? 0);
  return (
    <Loaded from={team}>
      {(all) => {
        const list = all.filter((u) => u.is_active);
        if (!list.length) return <p>{t("no_technicians")} <Link to="/team">{t("invite_one")}</Link></p>;
        const technician = list.find((u) => u.id === picked) ?? list[0];
        const bid = job.team_bids.find((b) => b.technician_id === technician.id) ?? null;
        return (
          <>
            <p className="quiet">{t("bid_as_company_note")}</p>
            <div className="field">
              <label htmlFor={id}>{t("who_does_work")}</label>
              <select id={id} value={technician.id} onChange={(e) => setPicked(Number(e.target.value))}>
                {list.map((u) => <option key={u.id} value={u.id}>{u.id === user!.id ? t("you_name", { name: u.full_name }) : u.full_name}</option>)}
              </select>
            </div>
            <BidForm key={technician.id} jobId={job.id} bid={bid} budget={job.budget_bdt} reload={reload} technicianId={technician.id} />
          </>
        );
      }}
    </Loaded>
  );
}

function BidForm({ jobId, bid, budget, reload, technicianId }: {
  jobId: number; bid: Bid | null; budget: number | null; reload: () => Promise<void>;
  /** set when an owner bids for one of their technicians */
  technicianId?: number;
}) {
  const { t, money } = useI18n();
  const { user } = useAuth();
  const needsApproval = !technicianId && asksOwner(user!);
  const [bad, setBad] = useState<{ price?: string }>({});
  const { formProps, errors, error, busy } = useForm(async (v) => {
    const price = toNumber(v.price);
    const wrong = price > 0 && price <= 99_999_999.99 ? undefined : t("bad_price");
    setBad({ price: wrong });
    if (wrong) return;
    await api.placeBid(jobId, { price_bdt: price, message: v.message || undefined, technician_id: technicianId });
    await reload();
  });
  const status = technicianId ? undefined : bid?.status; // an owner already sees every bid's state above the form
  if (needsApproval && status === "pending") return <p className="notice">{t("bid_sent_by_owner")}</p>;
  return (
    <>
      {status === "pending" && <p className="notice">{t("bid_saved")}</p>}
      {status === "awaiting_approval" && <p className="notice">{t("bid_needs_approval")}</p>}
      {status === "not_approved" && <p className="problem">{t("bid_was_not_sent")}</p>}
      {status === "rejected" && <p className="problem">{t("bid_declined")}</p>}
      <form {...formProps}>
        <Field label={t("bid_price")} name="price" inputMode="decimal" required autoComplete="off"
          defaultValue={bid?.price_bdt ?? budget ?? undefined}
          hint={budget === null ? undefined : t("price_hint", { price: money(budget) })} error={errors.price ?? bad.price} />
        <Field multiline label={t("bid_message")} name="message" maxLength={1000} rows={3}
          defaultValue={bid?.message ?? ""} />
        <Problem error={error} />
        <button className="btn primary wide" disabled={busy}>{t(needsApproval ? "send_for_approval" : bid?.status === "pending" ? "update_bid" : "send_bid")}</button>
      </form>
      {(status === "awaiting_approval" || (status === "pending" && !needsApproval)) && <ConfirmButton label={t("withdraw_bid")} onConfirm={() => api.withdrawBid(jobId).finally(reload)} />}
    </>
  );
}
