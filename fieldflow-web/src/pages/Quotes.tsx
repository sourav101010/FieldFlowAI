import { useState, type FormEvent } from "react";
import { api, type Job, type Quote, type QuoteItemIn } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, Problem, QuoteBadge, toNumber } from "../ui";

export function Quotes({ job }: { job: Job }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const isOwner = user!.role === "owner" || user!.is_solo; // an independent technician quotes their own jobs
  const cancelled = job.status === "cancelled";
  const quotes = useLoad(() => api.quotes(job.id), [job.id]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<QuoteItemIn[]>();
  const ai = useAction();
  const start = (items?: QuoteItemIn[]) => { setDraft(items); setEditing("new"); };

  async function save(items: QuoteItemIn[]) {
    if (editing === "new") await api.createQuote(job.id, items, lang);
    else await api.updateQuote(editing!, items);
    setEditing(null);
    await quotes.reload();
  }

  // While a customer is still choosing between bids, an empty quotes box would only confuse.
  if (user!.role === "customer" && job.status === "new" && !quotes.data?.length) return null;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{t("quotes")}</h2>
        {isOwner && !cancelled && editing === null && (
          <div className="row">
            <button className="btn small primary" disabled={ai.busy} onClick={() => ai.run(async () => start((await api.draftQuote(job.id, lang)).items))}>
              ✦ {t(ai.busy ? "ai_drafting" : "ai_draft")}</button>
            <button className="btn small" disabled={ai.busy} onClick={() => start()}>{t("new_quote")}</button>
          </div>
        )}
      </div>
      <Problem error={ai.error} />
      {editing === "new" && draft && <p className="notice">{t("ai_draft_check")}</p>}
      {editing === "new" && <Editor initial={draft} save={save} cancel={() => setEditing(null)} />}
      <Loaded from={quotes}>
        {(list) => list.length === 0
          ? editing === null && <p className="quiet">{t(user!.role === "customer" ? "no_quotes_customer" : "no_quotes_owner")}</p>
          : [...list].reverse().map((q) => editing === q.id
            ? <Editor key={q.id} initial={q.items} save={save} cancel={() => setEditing(null)} />
            : <QuoteView key={q.id} quote={q} job={job} reload={quotes.reload} edit={() => setEditing(q.id)} />)}
      </Loaded>
    </section>
  );
}

function QuoteView({ quote, job, reload, edit }: { quote: Quote; job: Job; reload: () => Promise<void>; edit: () => void }) {
  const { t, money, num, date } = useI18n();
  const { user } = useAuth();
  const isOwner = user!.role === "owner" || user!.is_solo;
  const role = user!.role;
  const cancelled = job.status === "cancelled";
  return (
    <article className="quote">
      <header>
        <h3>{t("quote_no", { id: num(quote.id) })}</h3>
        <QuoteBadge status={quote.status} />
        <span className="quiet">{date(quote.decided_at ?? quote.created_at)}</span>
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>{t("item")}</th><th className="n">{t("quantity")}</th><th className="n">{t("unit_price")}</th><th className="n">{t("amount")}</th></tr>
          </thead>
          <tbody>
            {quote.items.map((i) => (
              <tr key={i.id}><td>{i.description}</td><td className="n">{num(i.quantity)}</td>
                <td className="n">{money(i.unit_price_bdt)}</td><td className="n">{money(i.line_total_bdt)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><th colSpan={3}>{t("total")}</th><td className="n">{money(quote.total_bdt)}</td></tr></tfoot>
        </table>
      </div>
      {isOwner && !cancelled && quote.status === "draft" && (
        <div className="row">
          {job.customer_id !== null && (
            <ConfirmButton className="btn primary" label={t("send_to_customer")} note={t("send_no_edit")}
              onConfirm={() => api.sendQuote(quote.id).finally(reload)} />
          )}
          <button className="btn" onClick={edit}>{t("edit")}</button>
          {job.customer_id === null && <p className="hint">{t("cannot_send")}</p>}
        </div>
      )}
      {role === "customer" && !cancelled && quote.status === "sent" && (
        <div className="row">
          <ConfirmButton className="btn primary" label={t("approve")} note={t("status_no_undo")}
            onConfirm={() => api.decideQuote(quote.id, "approve").finally(reload)} />
          <ConfirmButton label={t("reject")} note={t("status_no_undo")}
            onConfirm={() => api.decideQuote(quote.id, "reject").finally(reload)} />
        </div>
      )}
    </article>
  );
}

interface Row { key: number; description: string; quantity: string; price: string }

function toItem(row: Row): QuoteItemIn | null {
  const item = { description: row.description.trim(), quantity: toNumber(row.quantity), unit_price_bdt: toNumber(row.price) };
  const ok = item.description && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 10_000
    && item.unit_price_bdt <= 99_999_999.99;
  return ok ? item : null;
}

let nextKey = 0;
const blankRow = (): Row => ({ key: nextKey++, description: "", quantity: "1", price: "" });

function Editor({ initial, save, cancel }: {
  initial?: QuoteItemIn[]; save: (items: QuoteItemIn[]) => Promise<void>; cancel: () => void;
}) {
  const { t, money, num } = useI18n();
  const [rows, setRows] = useState<Row[]>(() => initial
    ? initial.map((i) => ({ key: nextKey++, description: i.description, quantity: String(i.quantity), price: String(i.unit_price_bdt) }))
    : [blankRow()]);
  const [invalid, setInvalid] = useState(false);
  const { busy, error, run } = useAction();
  const items = rows.map(toItem);
  const total = items.reduce((sum, i) => sum + (i ? Math.round(i.quantity * i.unit_price_bdt * 100) : 0), 0) / 100;
  const change = (key: number, part: Partial<Row>) => {
    setInvalid(false);
    setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const ready = items.filter((i) => i !== null);
    setInvalid(ready.length < rows.length);
    if (ready.length === rows.length) run(() => save(ready));
  }

  return (
    <form className="quote editor" onSubmit={submit}>
      <div className="editor-row editor-labels" aria-hidden="true">
        <span>{t("item")}</span><span>{t("quantity")}</span><span>{t("unit_price")}</span><span />
      </div>
      {rows.map((r, index) => (
        <div className="editor-row" key={r.key}>
          <input aria-label={t("item")} placeholder={t("item")} maxLength={255} value={r.description}
            aria-invalid={invalid && !items[index]} onChange={(e) => change(r.key, { description: e.target.value })} />
          <input aria-label={t("quantity")} placeholder={t("quantity")} inputMode="numeric" value={r.quantity}
            aria-invalid={invalid && !items[index]} onChange={(e) => change(r.key, { quantity: e.target.value })} />
          <input aria-label={t("unit_price")} placeholder={t("unit_price")} inputMode="decimal" value={r.price}
            aria-invalid={invalid && !items[index]} onChange={(e) => change(r.key, { price: e.target.value })} />
          <button type="button" className="btn small" aria-label={t("remove_item", { n: num(index + 1) })}
            disabled={rows.length === 1} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>×</button>
        </div>
      ))}
      <div className="editor-foot">
        <button type="button" className="btn small" disabled={rows.length >= 100} onClick={() => setRows([...rows, blankRow()])}>{t("add_item")}</button>
        <strong>{t("total")}: {money(total)}</strong>
      </div>
      {invalid && <p className="problem" role="alert">{t("bad_items")}</p>}
      <Problem error={error} />
      <div className="row">
        <button className="btn primary" disabled={busy}>{t("save_draft")}</button>
        <button type="button" className="btn" onClick={cancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
