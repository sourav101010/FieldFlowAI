import { useId, useState } from "react";
import { Link } from "react-router";
import { api, type Job, type Offer } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Field, Loaded, Problem, Record } from "../ui";
import { BID_COLOUR } from "./Bids";

/** The bids on one job. The customer who posted it can accept one. */
export function JobBids({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const isCustomer = user!.role === "customer";
  const bids = useLoad(() => api.jobBids(job.id), [job.id, job.status]);
  const refresh = async () => { await Promise.all([bids.reload(), reload()]); };
  const deciding = isCustomer && job.status === "new";
  if (!deciding && !bids.data?.length) return null;
  return (
    <section className={`panel ${deciding && bids.data?.length ? "attention" : ""}`}>
      <h2>{t("bids")}</h2>
      <Loaded from={bids}>
        {(list) => list.length === 0 ? <p className="quiet">{t("waiting_for_bids")}</p> : (
          <ul className="plain">{list.map((b) => <OfferRow key={b.id} bid={b} budget={job.budget_bdt} deciding={deciding} refresh={refresh} />)}</ul>
        )}
      </Loaded>
    </section>
  );
}

function OfferRow({ bid, budget, deciding, refresh }: { bid: Offer; budget: number | null; deciding: boolean; refresh: () => Promise<void> }) {
  const { t, money } = useI18n();
  const [note, setNote] = useState("");
  const noteId = useId();
  const diff = budget === null ? 0 : bid.price_bdt - budget;
  const open = deciding && bid.status === "pending";
  return (
    <li className="offer">
      <span className="with-avatar"><Avatar name={bid.technician_name} picture={bid.technician_picture} size={52} /><span><Link to={`/technicians/${bid.technician_id}`}><strong>{bid.technician_name}</strong></Link>
        <small>{bid.business_name}</small><small><Record of={bid} /></small></span></span>
      <span className="bid-side">
        <span><strong className="price">{money(bid.price_bdt)}</strong></span>
        {!open && <span className={`badge ${BID_COLOUR[bid.status]}`}>{t(`bid_${bid.status}`)}</span>}
      </span>
      {budget !== null && open && (
        <p className={`compare ${diff > 0 ? "above" : ""}`}>
          {diff === 0 ? t("same_as_budget") : t(diff > 0 ? "above_budget" : "below_budget", { diff: money(Math.abs(diff)) })}
        </p>
      )}
      {bid.message && <p className="prose">{bid.message}</p>}
      {open && <div className="row offer-actions">
        <ConfirmButton key={bid.price_bdt} className="btn primary small" label={t("accept_bid")}
          note={`${budget !== null && diff !== 0 ? `${t("different_price", { price: money(bid.price_bdt), budget: money(budget) })} ` : ""}${t("accept_no_undo")}`}
          onConfirm={() => api.acceptBid(bid, note.trim() || undefined).finally(refresh)}>
          <div className="field">
            <label htmlFor={noteId}>{t("note_optional")}</label>
            <textarea id={noteId} rows={2} maxLength={1000} placeholder={t("note_hint")} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </ConfirmButton>
        <ConfirmButton className="btn small" label={t("decline_bid")} note={t("decline_note")}
          onConfirm={() => api.declineBid(bid).finally(refresh)} />
      </div>}
    </li>
  );
}

/** Lets the customer tell the chosen technician something more. */
export function CustomerNote({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const [saved, setSaved] = useState(false);
  const { formProps, error, busy } = useForm(async (v) => {
    setSaved(false);
    await api.setNote(job.id, v.note);
    setSaved(true);
    await reload();
  });
  return (
    <section className="panel">
      <form {...formProps} onChange={() => setSaved(false)}>
        <Field multiline label={t("your_note")} name="note" rows={3} maxLength={1000} hint={t("note_hint")}
          defaultValue={job.customer_note ?? ""} />
        {saved && <p className="notice" role="status">{t("note_saved")}</p>}
        <Problem error={error} />
        <button className="btn" disabled={busy}>{t("save_note")}</button>
      </form>
    </section>
  );
}
