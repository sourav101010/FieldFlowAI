import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router";
import type { Category, Job, JobStatus, QuoteStatus, TrackRecord } from "./api";
import { useAuth } from "./auth";
import { Avatar } from "./avatar";
import { useAction } from "./hooks";
import { whereIs } from "./locations";
import { useI18n, type TextKey } from "./i18n";

export const STATUSES: JobStatus[] = ["new", "assigned", "on_the_way", "in_progress", "completed"];
/** Every status a list can be filtered by. A cancelled job leaves the five stops. */
export const ALL_STATUSES: JobStatus[] = [...STATUSES, "cancelled"];
export const categoryKey = (c: Category) => `cat_${c}` as TextKey;
export const statusKey = (s: JobStatus) => `status_${s}` as TextKey;

let pageTitle = "FieldFlow", unreadCount = 0;
function showTitle() { document.title = unreadCount ? `(${unreadCount}) ${pageTitle}` : pageTitle; }

export function useTitle(title: string) {
  useEffect(() => { pageTitle = `${title} · FieldFlow`; showTitle(); }, [title]);
}

/** Unread notifications also show in the browser tab, for people working in another one. */
export function useUnreadTitle(unread: number) {
  useEffect(() => {
    unreadCount = unread;
    showTitle();
    return () => { unreadCount = 0; showTitle(); };
  }, [unread]);
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  useTitle(title);
  return <header className="page-head"><h1>{title}</h1>{children}</header>;
}

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t, errorText } = useI18n();
  if (!error) return null;
  return (
    <div className="problem" role="alert">
      <span>{errorText(error)}</span>
      {retry && <button className="btn small" onClick={retry}>{t("try_again")}</button>}
    </div>
  );
}

/** Shows loading and error states, then the content once data has arrived. */
export function Loaded<T>({ from, children }: {
  from: { data: T | undefined; error: unknown; reload: () => void };
  children: (data: T) => ReactNode;
}) {
  const { t } = useI18n();
  return (
    <>
      <Problem error={from.error} retry={from.reload} />
      {from.data !== undefined ? children(from.data) : !from.error && <p className="quiet">{t("loading")}</p>}
    </>
  );
}

type FieldProps = { label: string; hint?: string; error?: string } & (
  | ({ multiline?: false } & ComponentProps<"input">)
  | ({ multiline: true } & ComponentProps<"textarea">)
);
export function Field({ label, hint, error, ...rest }: FieldProps) {
  const id = useId();
  const shared = { id, "aria-invalid": !!error, "aria-describedby": error || hint ? `${id}-note` : undefined };
  let control: ReactNode;
  if (rest.multiline) {
    const { multiline: _, ...props } = rest;
    control = <textarea rows={4} {...props} {...shared} />;
  } else {
    const { multiline: _, ...props } = rest;
    control = <input {...props} {...shared} />;
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {control}
      {(error || hint) && <p id={`${id}-note`} className={error ? "field-error" : "hint"}>{error ?? hint}</p>}
    </div>
  );
}

/** For steps that can't be undone: the first click asks, the second acts. */
export function ConfirmButton({ label, text, note, no, className = "btn", children, onConfirm }: {
  label: string; text?: string; note?: string; /** what the "no" button says */ no?: string; children?: ReactNode; className?: string; onConfirm: () => Promise<unknown>;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!asking) return <button type="button" className={className} aria-label={text && label} onClick={() => setAsking(true)}>{text ?? label}</button>;
  return (
    <div className="confirm" role="group" aria-label={label}>
      <p><strong>{label}?</strong> {note}</p>
      {children}
      <div className="row">
        <button type="button" autoFocus={!children} className="btn primary small" disabled={busy}
          onClick={() => run(async () => { await onConfirm(); setAsking(false); })}>{t("confirm")}</button>
        <button type="button" className="btn small" disabled={busy} onClick={() => setAsking(false)}>{no ?? t("cancel")}</button>
      </div>
      <Problem error={error} />
    </div>
  );
}

export function CopyBox({ value, label }: { value: string; label: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const id = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch { // clipboard access is refused on plain http addresses other than localhost
      const input = document.getElementById(id) as HTMLInputElement;
      input.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="copybox">
      <input id={id} readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />
      <button type="button" className="btn" onClick={copy} aria-live="polite">{copied ? t("copied") : t("copy")}</button>
    </div>
  );
}

/** The five stops of a job. Compact in lists, labelled on the job page. */
export function Route({ status, labelled = false }: { status: JobStatus; labelled?: boolean }) {
  const { t } = useI18n();
  const at = STATUSES.indexOf(status);
  if (status === "cancelled") return labelled ? null : <span><span className="badge q-rejected">{t("status_cancelled")}</span></span>;
  if (!labelled) {
    return (
      <span className={`route-mini s-${status}`}>
        <span className="stops" aria-hidden="true">{STATUSES.map((s, i) => <i key={s} className={i <= at ? "on" : ""} />)}</span>
        {t(statusKey(status))}
      </span>
    );
  }
  return (
    <ol className="route">
      {STATUSES.map((s, i) => (
        <li key={s} className={i < at || status === "completed" ? "done" : i === at ? "here" : ""}
          aria-current={i === at ? "step" : undefined}>{t(statusKey(s))}</li>
      ))}
    </ol>
  );
}

export function QuoteBadge({ status }: { status: QuoteStatus }) {
  const { t } = useI18n();
  return <span className={`badge q-${status}`}>{t(`quote_${status}`)}</span>;
}

export function useBidCount() {
  const { t, num } = useI18n();
  return (n: number) => (n === 0 ? t("no_bids_yet") : n === 1 ? t("bid_count_one") : t("bid_count", { n: num(n) }));
}

/** A name with a phone number and a button to call it. */
export function Person({ name, picture, phone, to }: { name: string; picture: number | null; phone?: string | null; /** their profile */ to?: string }) {
  return <span className="person"><Avatar name={name} picture={picture} /><span>{to ? <Link to={to}>{name}</Link> : name}{phone && <small>{phone}</small>}</span>{phone && <Call name={name} phone={phone} />}</span>;
}

export function Call({ name, phone }: { name: string; phone: string }) {
  const { t } = useI18n();
  return <a className="btn small call" href={`tel:${phone}`} aria-label={`${t("call")}: ${name}`}>{t("call")}</a>;
}

/** The value a date-time box expects, in this computer's own time zone. */
export function localInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Every form that asks for a phone number uses this one. */
export function PhoneField({ error, own = true, defaultValue }: { error?: string; /** false when it is someone else's number */ own?: boolean; defaultValue?: string }) {
  const { t } = useI18n();
  return <Field label={t("phone")} name="phone" type="tel" inputMode="tel" required maxLength={30} autoComplete={own ? "tel" : "off"}
    placeholder="017XXXXXXXX" hint={t("phone_hint")} error={error} defaultValue={defaultValue} />;
}

export function Stars({ value }: { value: number }) {
  const { t, num } = useI18n();
  return (
    <span className="stars" role="img" aria-label={t("rating_of", { n: num(value) })}>
      <span aria-hidden="true">★★★★★</span>
      <span aria-hidden="true" className="filled" style={{ width: `${value * 20}%` }}>★★★★★</span>
    </span>
  );
}

/** Average rating and finished jobs, on one line. */
export function Record({ of }: { of: TrackRecord }) {
  const { t, num } = useI18n();
  return (
    <span className="record">
      {of.rating_average === null ? t("no_ratings") : <><Stars value={of.rating_average} /> {num(of.rating_average)} ({num(of.rating_count)})</>}
      {" · "}{t("completed_count", { n: num(of.completed_jobs) })}
    </span>
  );
}

export function JobRows({ jobs, side }: { jobs: Job[]; side?: (job: Job) => string }) {
  const { t, date, lang } = useI18n();
  const { user } = useAuth();
  return (
    <ul className="job-rows">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link to={`/jobs/${job.id}`}>
            <span className="job-main">
              <strong>{job.title}</strong>
              <span className="quiet">{t(categoryKey(job.category))}{whereIs(job, lang) && ` · ${whereIs(job, lang)}`}</span>
            </span>
            <span className="job-side quiet">
              {side && <span>{side(job)}</span>}
              {job.open_payment?.status === "reported" && <span className="badge q-sent">{t(user!.role === "customer" ? "pay_reported" : "cash_to_confirm")}</span>}
              <span>{date(job.scheduled_at ?? job.created_at)}</span>
            </span>
            <Route status={job.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Pager({ page, hasNext, go }: { page: number; hasNext: boolean; go: (page: number) => void }) {
  const { t, num } = useI18n();
  if (page === 0 && !hasNext) return null;
  return (
    <nav className="pager">
      <button className="btn small" disabled={page === 0} onClick={() => go(page - 1)}>{t("newer")}</button>
      <span>{num(page + 1)}</span>
      <button className="btn small" disabled={!hasNext} onClick={() => go(page + 1)}>{t("older")}</button>
    </nav>
  );
}

/** Accepts Bangla digits and thousands separators as people type them. */
export function toNumber(text: string): number {
  const plain = text.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : NaN;
}
