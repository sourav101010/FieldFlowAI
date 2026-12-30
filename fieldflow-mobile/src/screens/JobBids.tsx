import { useState } from "react";
import { View } from "react-native";
import { api, type Job, type Offer } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useForm, useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Badge, BID_TONE, ConfirmButton, Field, FormField, H2, Hint, Item, Link, Loaded, Notice, Panel, Price, Record, Row, Submit, T } from "../ui";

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
    <Panel attention={deciding && !!bids.data?.length}>
      <H2>{t("bids")}</H2>
      <Loaded from={bids}>
        {(list) => list.length === 0 ? <T quiet>{t("waiting_for_bids")}</T>
          : list.map((b, i) => <Item key={b.id} first={i === 0}><OfferRow bid={b} budget={job.budget_bdt} deciding={deciding} refresh={refresh} /></Item>)}
      </Loaded>
    </Panel>
  );
}

function OfferRow({ bid, budget, deciding, refresh }: { bid: Offer; budget: number | null; deciding: boolean; refresh: () => Promise<void> }) {
  const { t, money } = useI18n();
  const go = useGo();
  const [note, setNote] = useState("");
  const diff = budget === null ? 0 : bid.price_bdt - budget;
  const open = deciding && bid.status === "pending";
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={bid.technician_name} picture={bid.technician_picture} size={52} />
        <View style={{ flex: 1 }}>
        <Link onPress={() => go.to("Technician", { id: bid.technician_id })}>{bid.technician_name}</Link>
        {bid.business_name && <Hint>{bid.business_name}</Hint>}
        <Record of={bid} />
        </View>
      </View>
      <Row style={{ justifyContent: "space-between" }}>
        <Price>{money(bid.price_bdt)}</Price>
      </Row>
      {!open && <Badge tone={BID_TONE[bid.status]}>{t(`bid_${bid.status}`)}</Badge>}
      {budget !== null && open && (
        <T semi color={diff > 0 ? C.marigoldInk : C.green}>
          {diff === 0 ? t("same_as_budget") : t(diff > 0 ? "above_budget" : "below_budget", { diff: money(Math.abs(diff)) })}
        </T>
      )}
      {bid.message && <T>{bid.message}</T>}
      {open && (
        <ConfirmButton key={bid.price_bdt} primary label={t("accept_bid")}
          note={`${budget !== null && diff !== 0 ? `${t("different_price", { price: money(bid.price_bdt), budget: money(budget) })} ` : ""}${t("accept_no_undo")}`}
          onConfirm={() => api.acceptBid(bid, note.trim() || undefined).finally(refresh)}>
          <Field label={t("note_optional")} placeholder={t("note_hint")} multiline maxLength={1000} value={note} onChange={setNote} style={{ minHeight: 64 }} />
        </ConfirmButton>
      )}
      {open && <ConfirmButton label={t("decline_bid")} note={t("decline_note")} onConfirm={() => api.declineBid(bid).finally(refresh)} />}
    </>
  );
}

/** Lets the customer tell the chosen technician something more. */
export function CustomerNote({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<string>();
  const form = useForm({ note: { initial: job.customer_note ?? "" } }, async (v) => {
    await api.setNote(job.id, v.note);
    setSaved(form.values.note);
    await reload();
  });
  return (
    <Panel>
      <FormField form={form} name="note" label={t("your_note")} hint={t("note_hint")} multiline maxLength={1000} />
      {saved === form.values.note && <Notice>{t("note_saved")}</Notice>}
      <Submit form={form} label={t("save_note")} />
    </Panel>
  );
}
