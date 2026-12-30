import { useState } from "react";
import { Link } from "react-router";
import { api, type Bid, type BidWithJob } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { categoryKey, ConfirmButton, Loaded, PageHead, Pager, statusKey } from "../ui";

const PAGE = 20;
export const BID_COLOUR = { awaiting_approval: "q-sent", pending: "q-sent", accepted: "q-approved", rejected: "", not_approved: "" };

/** A technician's own bids, or all bids of an owner's company. */
export function Bids() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isOwner = user!.role === "owner";
  // The second tab: bids to approve for an owner, the company's bids for its technicians.
  const [second, setSecond] = useState(false);
  const [page, setPage] = useState(0);
  const bids = useLoad(() => api.bids({ limit: PAGE + 1, offset: page * PAGE, waiting: isOwner && second, team: !isOwner && second }), [page, second]);
  const empty = isOwner ? (second ? "no_waiting_approval" : user!.is_team ? "no_team_bids" : "no_technicians_bids") : second ? "no_company_bids" : "no_my_bids";
  return (
    <>
      <PageHead title={t(!isOwner ? "my_bids" : user!.is_team ? "team_bids" : "technicians_bids")} />
      {!user!.is_solo && !(isOwner && user!.is_team) && (
        <div className="filters">
          {[false, true].map((v) => (
            <button key={String(v)} type="button" aria-pressed={v === second} onClick={() => { setPage(0); setSecond(v); }}>
              {t(v ? (isOwner ? "waiting_approval" : "company_bids") : isOwner ? "all" : "my_bids")}
            </button>
          ))}
        </div>
      )}
      <Loaded from={bids}>
        {(list) => (
          <>
            {list.length === 0 ? <p className="empty">{t(empty)}</p> : (
              <div className="panel"><Approvals bids={list.slice(0, PAGE)} reload={bids.reload} readOnly={!isOwner} /></div>
            )}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}

/** Bids of a company or technician. An owner can send, hold back or take back the ones still open. */
export function Approvals({ bids, reload, readOnly }: { bids: (Bid | BidWithJob)[]; reload: () => Promise<void>; readOnly?: boolean }) {
  return <ul className="plain">{bids.map((b) => <Row key={b.id} bid={b} reload={reload} readOnly={readOnly} />)}</ul>;
}

function Row({ bid: b, reload, readOnly }: { bid: Bid | BidWithJob; reload: () => Promise<void>; readOnly?: boolean }) {
  const { t, money, date } = useI18n();
  const { user } = useAuth();
  const job = "job_title" in b ? b : null;
  const isOpen = job?.job_open ?? true; // without job details this is the page of an open job
  const mine = b.technician_id === user!.id;
  const link = job && (job.job_open ? `/open/${b.job_id}` : b.status === "accepted" && (mine || user!.role === "owner") ? `/jobs/${b.job_id}` : null);
  return (
    <li>
      <span className="with-avatar">
        {(!mine || !job) && <Avatar name={b.technician_name} picture={b.technician_picture} />}
        <span>
        <strong>{!job ? b.technician_name : link ? <Link to={link}>{job.job_title}</Link> : job.job_title}</strong>
        {job && <small>{t(categoryKey(job.job_category))}{!mine && ` · ${b.technician_name}`}</small>}
        {job?.job_budget_bdt != null && b.status === "awaiting_approval" && <small>{t("customer_budget")}: {money(job.job_budget_bdt)}</small>}
        {job && !job.job_cancelled && (job.job_status || job.visit_at) && <small>{[job.job_status && t(statusKey(job.job_status)), job.visit_at && `${t("scheduled")}: ${date(job.visit_at)}`].filter(Boolean).join(" · ")}</small>}
        {b.message && <small>{b.message}</small>}
        </span>
      </span>
      <span className="bid-side">
        <span><strong>{money(b.price_bdt)}</strong></span>
        {job?.job_cancelled ? <span className="badge q-rejected">{t("bid_job_cancelled")}</span>
          : <span className={`badge ${BID_COLOUR[b.status]}`}>{t(`bid_${b.status}`)}</span>}
      </span>
      {!readOnly && isOpen && (b.status === "awaiting_approval" || b.status === "pending") && (
        <div className="row offer-actions">
          {b.status === "awaiting_approval" && (
            <ConfirmButton key={b.price_bdt} className="btn primary small" label={t("approve_bid")} note={t("approve_bid_note", { name: b.technician_name })}
              onConfirm={() => api.approveBid(b).finally(reload)} />
          )}
          <ConfirmButton key={b.status} className="btn small" label={t(b.status === "pending" ? "take_back_bid" : "reject_bid")}
            onConfirm={() => api.rejectBid(b).finally(reload)} />
        </div>
      )}
    </li>
  );
}
