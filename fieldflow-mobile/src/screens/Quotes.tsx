import { useState } from "react";
import { View } from "react-native";
import { api, type Job, type Quote, type QuoteItemIn } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Btn, ConfirmButton, Field, H2, Hint, Item, Loaded, Notice, Panel, Price, Problem, QuoteBadge, Row, T, toNumber } from "../ui";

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
    <Panel>
      <H2>{t("quotes")}</H2>
      {isOwner && !cancelled && editing === null && (
        <Row>
          <Btn small primary icon="sparkles" busy={ai.busy} label={t(ai.busy ? "ai_drafting" : "ai_draft")} onPress={() => ai.run(async () => start((await api.draftQuote(job.id, lang)).items))} />
          <Btn small label={t("new_quote")} disabled={ai.busy} onPress={() => start()} />
        </Row>
      )}
      <Problem error={ai.error} />
      {editing === "new" && draft && <Notice>{t("ai_draft_check")}</Notice>}
      {editing === "new" && <Editor initial={draft} save={save} cancel={() => setEditing(null)} />}
      <Loaded from={quotes}>
        {(list) => list.length === 0
          ? editing === null && <T quiet>{t(user!.role === "customer" ? "no_quotes_customer" : "no_quotes_owner")}</T>
          : [...list].reverse().map((q) => (
            <Item key={q.id}>
              {editing === q.id ? <Editor initial={q.items} save={save} cancel={() => setEditing(null)} />
                : <QuoteView quote={q} job={job} reload={quotes.reload} edit={() => setEditing(q.id)} />}
            </Item>
          ))}
      </Loaded>
    </Panel>
  );
}

function QuoteView({ quote, job, reload, edit }: { quote: Quote; job: Job; reload: () => Promise<void>; edit: () => void }) {
  const { t, money, num, date } = useI18n();
  const { user } = useAuth();
  const role = user!.role, isOwner = role === "owner" || user!.is_solo;
  const cancelled = job.status === "cancelled";
  return (
    <>
      <Row>
        <T semi>{t("quote_no", { id: num(quote.id) })}</T>
        <QuoteBadge status={quote.status} />
      </Row>
      <Hint>{date(quote.decided_at ?? quote.created_at)}</Hint>
      {quote.items.map((i) => (
        <View key={i.id} style={{ flexDirection: "row", gap: 12, justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}><T>{i.description}</T><Hint>{num(i.quantity)} × {money(i.unit_price_bdt)}</Hint></View>
          <T semi>{money(i.line_total_bdt)}</T>
        </View>
      ))}
      <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 }}>
        <T semi>{t("total")}</T><Price>{money(quote.total_bdt)}</Price>
      </View>
      {isOwner && !cancelled && quote.status === "draft" && (
        <>
          {job.customer_id !== null
            ? <ConfirmButton primary label={t("send_to_customer")} note={t("send_no_edit")} onConfirm={() => api.sendQuote(quote.id).finally(reload)} />
            : <Hint>{t("cannot_send")}</Hint>}
          <Btn label={t("edit")} onPress={edit} />
        </>
      )}
      {role === "customer" && !cancelled && quote.status === "sent" && (
        <>
          <ConfirmButton primary label={t("approve")} note={t("status_no_undo")} onConfirm={() => api.decideQuote(quote.id, "approve").finally(reload)} />
          <ConfirmButton label={t("reject")} note={t("status_no_undo")} onConfirm={() => api.decideQuote(quote.id, "reject").finally(reload)} />
        </>
      )}
    </>
  );
}

interface Line { key: number; description: string; quantity: string; price: string }

function toItem(row: Line): QuoteItemIn | null {
  const item = { description: row.description.trim(), quantity: toNumber(row.quantity), unit_price_bdt: toNumber(row.price) };
  const ok = item.description && Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 10_000
    && item.unit_price_bdt <= 99_999_999.99;
  return ok ? item : null;
}

let nextKey = 0;
const blankRow = (): Line => ({ key: nextKey++, description: "", quantity: "1", price: "" });

function Editor({ initial, save, cancel }: { initial?: QuoteItemIn[]; save: (items: QuoteItemIn[]) => Promise<void>; cancel: () => void }) {
  const { t, money, num } = useI18n();
  const [rows, setRows] = useState<Line[]>(() => initial
    ? initial.map((i) => ({ key: nextKey++, description: i.description, quantity: String(i.quantity), price: String(i.unit_price_bdt) }))
    : [blankRow()]);
  const [invalid, setInvalid] = useState(false);
  const { busy, error, run } = useAction();
  const items = rows.map(toItem);
  const total = items.reduce((sum, i) => sum + (i ? Math.round(i.quantity * i.unit_price_bdt * 100) : 0), 0) / 100;
  const change = (key: number, part: Partial<Line>) => {
    setInvalid(false);
    setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  };
  function submit() {
    const ready = items.filter((i) => i !== null);
    setInvalid(ready.length < rows.length);
    if (ready.length === rows.length) run(() => save(ready));
  }
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r, index) => (
        <View key={r.key} style={{ gap: 8, borderLeftWidth: 3, paddingLeft: 10, borderLeftColor: invalid && !items[index] ? C.red : C.line }}>
          <Field label={t("item")} maxLength={255} value={r.description} onChange={(v) => change(r.key, { description: v })} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Field label={t("quantity")} keyboardType="number-pad" value={r.quantity} onChange={(v) => change(r.key, { quantity: v })} /></View>
            <View style={{ flex: 2 }}><Field label={t("unit_price")} keyboardType="decimal-pad" value={r.price} onChange={(v) => change(r.key, { price: v })} /></View>
          </View>
          {rows.length > 1 && <Btn small label={t("remove_item", { n: num(index + 1) })} onPress={() => setRows(rows.filter((x) => x.key !== r.key))} />}
        </View>
      ))}
      <Row style={{ justifyContent: "space-between" }}>
        <Btn small label={t("add_item")} disabled={rows.length >= 100} onPress={() => setRows([...rows, blankRow()])} />
        <T semi>{t("total")}: {money(total)}</T>
      </Row>
      {invalid && <Notice bad>{t("bad_items")}</Notice>}
      <Problem error={error} />
      <Btn primary label={t("save_draft")} busy={busy} onPress={submit} />
      <Btn label={t("cancel")} onPress={cancel} />
    </View>
  );
}
