import { useState } from "react";
import { View } from "react-native";
import { api, type Bid, type BidWithJob } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { Badge, BID_TONE, categoryKey, ConfirmButton, Empty, Filters, Hint, Item, Link, Loaded, Pager, Panel, Row, Screen, statusKey, T } from "../ui";

const PAGE = 20;

/** A technician's own bids, or all bids of an owner's company. */
export function Bids() {
  const { t } = useI18n();
  const { user } = useAuth();
  const isOwner = user!.role === "owner";
  // The second tab: bids to approve for an owner, the company's bids for its technicians.
  const [tab, setTab] = useState<"first" | "second">("first");
  const second = tab === "second" && !user!.is_solo;
  const [page, setPage] = useState(0);
  const bids = useLoad(() => api.bids({ limit: PAGE + 1, offset: page * PAGE, waiting: isOwner && second, team: !isOwner && second }), [page, second]);
  const empty = isOwner ? (second ? "no_waiting_approval" : user!.is_team ? "no_team_bids" : "no_technicians_bids") : second ? "no_company_bids" : "no_my_bids";
  return (
    <Screen reload={bids.reload}>
      {!user!.is_solo && !(isOwner && user!.is_team) && (
        <Filters value={tab} onPick={(v) => { setPage(0); setTab(v); }} options={[
          { value: "first", label: t(isOwner ? "all" : "my_bids") }, { value: "second", label: t(isOwner ? "waiting_approval" : "company_bids") }]} />
      )}
      <Loaded from={bids}>
        {(list) => (
          <>
            {list.length === 0 ? <Empty>{t(empty)}</Empty>
              : <Panel><Approvals bids={list.slice(0, PAGE)} reload={bids.reload} readOnly={!isOwner} /></Panel>}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** Bids of a company or technician. An owner can send, hold back or take back the ones still open. */
export function Approvals({ bids, reload, readOnly }: { bids: (Bid | BidWithJob)[]; reload: () => Promise<void>; readOnly?: boolean }) {
  return bids.map((b, i) => <Item key={b.id} first={i === 0}><BidRow bid={b} reload={reload} readOnly={readOnly} /></Item>);
}

function BidRow({ bid: b, reload, readOnly }: { bid: Bid | BidWithJob; reload: () => Promise<void>; readOnly?: boolean }) {
  const { t, money, date } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const job = "job_title" in b ? b : null;
  const isOpen = job?.job_open ?? true; // without job details this is the page of an open job
  const mine = b.technician_id === user!.id;
  const open = !job ? undefined
    : job.job_open ? () => go.to("OpenJob", { id: b.job_id })
    : b.status === "accepted" && (mine || user!.role === "owner") ? () => go.to("Job", { id: b.job_id }) : undefined;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {(!mine || !job) && <Avatar name={b.technician_name} picture={b.technician_picture} />}
        <View style={{ flex: 1 }}>
        {open ? <Link onPress={open}>{job!.job_title}</Link> : <T semi>{job ? job.job_title : b.technician_name}</T>}
        {job && <Hint>{t(categoryKey(job.job_category))}{!mine && ` · ${b.technician_name}`}</Hint>}
        {job?.job_budget_bdt != null && b.status === "awaiting_approval" && <Hint>{t("customer_budget")}: {money(job.job_budget_bdt)}</Hint>}
        {job && !job.job_cancelled && (job.job_status || job.visit_at) && <Hint>{[job.job_status && t(statusKey(job.job_status)), job.visit_at && `${t("scheduled")}: ${date(job.visit_at)}`].filter(Boolean).join(" · ")}</Hint>}
        {b.message && <Hint>{b.message}</Hint>}
        </View>
      </View>
      <Row style={{ justifyContent: "space-between" }}>
        <T semi>{money(b.price_bdt)}</T>
      </Row>
      {job?.job_cancelled ? <Badge tone="bad">{t("bid_job_cancelled")}</Badge> : <Badge tone={BID_TONE[b.status]}>{t(`bid_${b.status}`)}</Badge>}
      {!readOnly && isOpen && (b.status === "awaiting_approval" || b.status === "pending") && (
        <>
          {b.status === "awaiting_approval" && (
            <ConfirmButton key={b.price_bdt} primary small label={t("approve_bid")} note={t("approve_bid_note", { name: b.technician_name })}
              onConfirm={() => api.approveBid(b).finally(reload)} />
          )}
          <ConfirmButton key={b.status} small label={t(b.status === "pending" ? "take_back_bid" : "reject_bid")}
            onConfirm={() => api.rejectBid(b).finally(reload)} />
        </>
      )}
    </>
  );
}
