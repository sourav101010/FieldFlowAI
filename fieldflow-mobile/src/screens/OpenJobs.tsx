import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { needsApproval as asksOwner, ownerWorks } from "../accounts";
import { api, ApiError, type Bid, type Job, type Location, type OpenJob } from "../api";
import { useAuth } from "../auth";
import { useGo, type Params } from "../go";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { whereIs } from "../locations";
import { Gallery, Thumb } from "../photos";
import { C, RADIUS } from "../theme";
import {
  Badge, BID_TONE, Btn, categoryKey, Chips, ConfirmButton, Empty, Fact, Filters, FormField, H1, H2, Hint, isPrice, Labelled, Link, Loaded,
  Loading, Notice, Pager, Panel, Price, Problem, Row, Screen, Submit, T, Tag, toNumber, useBidCount,
} from "../ui";
import { Approvals } from "./Bids";
import { BidNotice } from "./Plan";

const PAGE = 20;
const isWaiting = (bid: Bid | null) => bid?.status === "pending" || bid?.status === "awaiting_approval";

export function OpenJobs() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"available" | "ignored">("available");
  const ignored = tab === "ignored";
  const [page, setPage] = useState(0);
  const [place, setPlace] = useState<Location | null>(null);
  const jobs = useLoad(() => api.openJobs({ ignored, limit: PAGE + 1, offset: page * PAGE, location: place?.id }), [ignored, page, place?.id]);
  const user = useAuth().user!;
  const inCompany = (user.role === "technician" && !user.is_solo) || ownerWorks(user);
  const toTake = useLoad<Job[]>(async () => inCompany ? api.jobsToTake() : [], [inCompany, user.business_id]);
  const mine = new Set(toTake.data?.map((j) => j.id)); // shown in their own list above
  return (
    <Screen reload={() => Promise.all([jobs.reload(), toTake.reload()])}>
      <BidNotice />
      {!ignored && !!toTake.data?.length && (
        <>
          <H2>{t("to_take")}</H2>
          <Hint>{t("to_take_t")}</Hint>
          {toTake.data.map((j) => <TakeCard key={j.id} job={j} reload={toTake.reload} />)}
        </>
      )}
      <Filters value={tab} onPick={(v) => { setPage(0); setTab(v); }}
        options={[{ value: "available", label: t("available") }, { value: "ignored", label: t("ignored_jobs") }]} />
      <LocationPicker value={place} empty={t("all_bangladesh")} onClear={() => { setPage(0); setPlace(null); }} onPick={(l) => { setPage(0); setPlace(l); }} />
      <Loaded from={jobs}>
        {(list) => (
          <>
            {list.every((j) => !ignored && mine.has(j.id)) ? <Empty>{t(ignored ? "no_ignored" : "no_open_jobs")}</Empty>
              : list.slice(0, PAGE).filter((j) => ignored || !mine.has(j.id)).map((j) => <Card key={j.id} job={j} reload={jobs.reload} />)}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** A job of the technician's own company that nobody has yet. */
function TakeCard({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, money, date, lang } = useI18n();
  const go = useGo();
  return (
    <Panel attention>
      {job.photos[0] && <Thumb path={`/jobs/${job.id}/photos/${job.photos[0].id}`} label="" height={170} />}
      <Tag>{t(categoryKey(job.category))}</Tag>
      <H2>{job.title}</H2>
      <T>{job.description}</T>
      <Hint>{whereIs(job, lang) ? `${whereIs(job, lang)} · ` : ""}{date(job.created_at)}</Hint>
      {job.scheduled_at && <T>{t("scheduled")}: <T semi>{date(job.scheduled_at)}</T></T>}
      {job.budget_bdt !== null && <Row><T>{t("customer_budget")}:</T><Price>{money(job.budget_bdt)}</Price></Row>}
      <ConfirmButton primary small label={t("take_job")} note={t("take_job_note")}
        onConfirm={async () => { try { await api.takeJob(job.id); go.to("Job", { id: job.id }); } finally { reload(); } }} />
      {job.customer_id !== null && <Btn small label={t("look_and_bid")} onPress={() => go.to("OpenJob", { id: job.id })} />}
    </Panel>
  );
}

function Card({ job, reload }: { job: OpenJob; reload: () => Promise<void> }) {
  const { t, num, money, date, lang } = useI18n();
  const bidCount = useBidCount();
  const go = useGo();
  const { busy, error, run } = useAction();
  const { user } = useAuth();
  // Owners see how far their company is with this job: with the customer, or waiting for their approval.
  const company = job.team_bids.find((b) => b.status === "pending") ?? job.team_bids.find((b) => b.status === "awaiting_approval") ?? job.team_bids[0];
  const bid = job.my_bid ?? company;
  const open = () => go.to("OpenJob", { id: job.id });
  return (
    <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS, overflow: "hidden" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={job.title} onPress={open} android_ripple={{ color: "#ffffff22" }}>
        {job.photos[0] && (
          <View>
            <Thumb path={`/jobs/${job.id}/photos/${job.photos[0].id}`} label="" height={170} />
            {job.photos.length > 1 && (
              <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 9, borderRadius: 4, backgroundColor: "#000c" }}><T size={14} color="#fff">{num(job.photos.length)}</T></View>
            )}
          </View>
        )}
        <View style={{ padding: 16, paddingBottom: 0, gap: 8 }}>
          <Tag>{t(categoryKey(job.category))}</Tag>
          <H2>{job.title}</H2>
          <T numberOfLines={2}>{job.description}</T>
          <Hint>{whereIs(job, lang) ? `${whereIs(job, lang)} · ` : ""}{date(job.created_at)}</Hint>
          {job.scheduled_at && <T>{t("scheduled")}: <T semi>{date(job.scheduled_at)}</T></T>}
          {job.budget_bdt !== null && <Row><T>{t("customer_budget")}:</T><Price>{money(job.budget_bdt)}</Price></Row>}
          {bid ? <Badge tone={BID_TONE[bid.status]}>{`${t(job.my_bid ? "your_bid" : "company_bid")}: ${money(bid.price_bdt)} · ${t(`bid_${bid.status}`)}`}</Badge>
            : <Hint>{bidCount(job.bid_count)}</Hint>}
        </View>
      </Pressable>
      <View style={{ padding: 16, paddingTop: 12, gap: 8 }}>
        <Row>
          <Btn primary small label={t(user!.role === "owner" || !job.my_bid ? "look_and_bid" : "update_bid")} onPress={open} />
          {!isWaiting(job.my_bid) && (
            <Btn small label={t(job.ignored ? "stop_ignoring" : "ignore")} disabled={busy}
              onPress={() => run(() => api.setIgnored(job.id, !job.ignored).finally(reload))} />
          )}
        </Row>
        <Problem error={error} />
      </View>
    </View>
  );
}

export function OpenJobScreen({ route }: { route: { params: Params["OpenJob"] } }) {
  const { id } = route.params;
  const { t, date, money, lang } = useI18n();
  const bidCount = useBidCount();
  const go = useGo();
  const isOwner = useAuth().user!.role === "owner";
  // When the customer accepts this technician's bid the job stops being open and becomes theirs.
  const [won, setWon] = useState(false);
  const job = useLoad(() => api.openJob(id).catch(async (e) => {
    if (e instanceof ApiError && e.status === 404) await api.job(id).then(() => setWon(true), () => {});
    throw e;
  }), [id]);
  const { busy, error, run } = useAction();
  useEffect(() => { if (won) go.replace("Job", { id }); }, [won]);
  if (won) return <Loading />;
  return (
    <Screen reload={job.reload}>
      <Loaded from={job}>
        {(j) => (
          <>
            <View style={{ gap: 8 }}><H1>{j.title}</H1><Tag>{t(categoryKey(j.category))}</Tag></View>
            <Panel>
              <T>{j.description}</T>
              {j.photos.length > 0 && <Gallery base={`/jobs/${j.id}/photos`} photos={j.photos} />}
              {j.scheduled_at && <Fact label={t("scheduled")}><T semi>{date(j.scheduled_at)}</T></Fact>}
              {j.budget_bdt !== null && <Fact label={t("customer_budget")}><Price>{money(j.budget_bdt)}</Price></Fact>}
              <Fact label={t("address")}>{whereIs(j, lang) || "–"}</Fact>
              <Fact label={t("created")}>{date(j.created_at)}</Fact>
              <Fact label={t("bids")}>{bidCount(j.bid_count)}</Fact>
            </Panel>
            <BidNotice />
            {j.team_bids.length > 0 && (
              <Panel attention={isOwner && j.team_bids.some((b) => b.status === "awaiting_approval")}>
                <H2>{t("company_bids")}</H2>
                <Approvals bids={j.team_bids} reload={job.reload} readOnly={!isOwner} />
              </Panel>
            )}
            <Panel>
              <H2>{t(isOwner ? "bid_as_company" : j.my_bid ? "your_bid" : "place_bid")}</H2>
              {isOwner
                ? <OwnerBid job={j} reload={job.reload} />
                : <BidForm key={j.my_bid?.id ?? "new"} jobId={j.id} bid={j.my_bid} budget={j.budget_bdt} reload={job.reload} />}
              {!isWaiting(j.my_bid) && (
                <Btn label={t(j.ignored ? "stop_ignoring" : "ignore")} disabled={busy}
                  onPress={() => run(() => api.setIgnored(j.id, !j.ignored).finally(job.reload))} />
              )}
              <Problem error={error} />
            </Panel>
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** The owner bids for the company and says who will do the work. */
function OwnerBid({ job, reload }: { job: OpenJob; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const go = useGo();
  const { user } = useAuth();
  const team = useLoad(() => api.technicians(), []);
  const [picked, setPicked] = useState(() => job.team_bids.find((b) => b.status === "pending")?.technician_id ?? 0);
  return (
    <Loaded from={team}>
      {(all) => {
        const list = all.filter((u) => u.is_active);
        if (!list.length) return <><T>{t("no_technicians")}</T><Link onPress={() => go.to("Team")}>{t("invite_one")}</Link></>;
        const technician = list.find((u) => u.id === picked) ?? list[0];
        const bid = job.team_bids.find((b) => b.technician_id === technician.id) ?? null;
        return (
          <>
            <T quiet>{t("bid_as_company_note")}</T>
            <Labelled label={t("who_does_work")}>
              <Chips label={t("who_does_work")} value={technician.id} onPick={setPicked} options={list.map((u) => ({ value: u.id, label: u.id === user!.id ? t("you_name", { name: u.full_name }) : u.full_name }))} />
            </Labelled>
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
  const form = useForm({
    price: { required: true, initial: String(bid?.price_bdt ?? budget ?? "") },
    message: { initial: bid?.message ?? "" },
  }, async (v) => {
    const price = toNumber(v.price);
    if (!isPrice(price)) return { price: t("bad_price") };
    await api.placeBid(jobId, { price_bdt: price, message: v.message || undefined, technician_id: technicianId });
    await reload();
  });
  const status = technicianId ? undefined : bid?.status; // an owner already sees every bid's state above the form
  if (needsApproval && status === "pending") return <Notice>{t("bid_sent_by_owner")}</Notice>;
  return (
    <>
      {status === "pending" && <Notice>{t("bid_saved")}</Notice>}
      {status === "awaiting_approval" && <Notice>{t("bid_needs_approval")}</Notice>}
      {status === "not_approved" && <Notice bad>{t("bid_was_not_sent")}</Notice>}
      {status === "rejected" && <Notice bad>{t("bid_declined")}</Notice>}
      <FormField form={form} name="price" label={t("bid_price")} keyboardType="decimal-pad"
        hint={budget === null ? undefined : t("price_hint", { price: money(budget) })} />
      <FormField form={form} name="message" label={t("bid_message")} multiline maxLength={1000} />
      <Submit form={form} label={t(needsApproval ? "send_for_approval" : bid?.status === "pending" ? "update_bid" : "send_bid")} />
      {(status === "awaiting_approval" || (status === "pending" && !needsApproval)) &&
        <ConfirmButton label={t("withdraw_bid")} onConfirm={() => api.withdrawBid(jobId).finally(reload)} />}
    </>
  );
}
