import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { api, ApiError, type Job, type JobStatus } from "../api";
import { useAuth } from "../auth";
import { DateField } from "../DateField";
import { useGo, type Params } from "../go";
import { useAction, useForm, useLoad } from "../hooks";
import { whereIs } from "../locations";
import { useI18n, type TextKey } from "../i18n";
import { JobPhotos } from "../photos";
import {
  Btn, categoryKey, Chips, ConfirmButton, Fact, H1, H2, Hint, Item, Link, Loaded, Loading, Notice, Panel, Person, Problem, Row, Route, Screen, Stars, Submit, T, Tag,
} from "../ui";
import { CustomerNote, JobBids } from "./JobBids";
import { JobPayment } from "./Payments";
import { Quotes } from "./Quotes";
import { RateTechnician } from "./RateTechnician";

const NEXT: Partial<Record<JobStatus, JobStatus>> = {
  assigned: "on_the_way",
  on_the_way: "in_progress",
  in_progress: "completed",
};

export function JobScreen({ route }: { route: { params: Params["Job"] } }) {
  const { id, photosFailed } = route.params;
  const { t, date, money, lang } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const job = useLoad(() => api.job(id), [id]);
  const role = user!.role;
  const posted = role === "customer" || role === "owner"; // the people who may add photos
  const over = job.data?.status === "completed" || job.data?.status === "cancelled";
  // A job that isn't theirs yet may still be open for bids.
  const stillOpen = (role === "technician" || role === "owner") && job.error instanceof ApiError && job.error.status === 404;
  useEffect(() => { if (stillOpen) go.replace("OpenJob", { id }); }, [stillOpen]);
  if (stillOpen) return <Loading />;
  return (
    <Screen reload={job.reload}>
      <Loaded from={job}>
        {(j) => (
          <>
            <View style={{ gap: 8 }}><H1>{j.title}</H1><Tag>{t(categoryKey(j.category))}</Tag></View>
            {photosFailed && <Notice bad>{t("photos_not_saved")}</Notice>}
            {j.status === "cancelled" ? <Notice bad>{t(role === "customer" ? "you_cancelled" : "job_was_cancelled")}</Notice>
              : <Panel><Route status={j.status} labelled /></Panel>}
            {role === "customer" && j.can_set_visit_time && <VisitTime key={j.scheduled_at} job={j} reload={job.reload} />}
            {(role === "owner" || role === "technician") && <Progress job={j} reload={job.reload} />}
            {j.status === "completed" && <JobPayment job={j} reload={job.reload} />}
            {role === "customer" && j.status === "completed" && <RateTechnician job={j} reload={job.reload} />}
            {role !== "customer" && j.rating && (
              <Panel>
                <H2>{t("rating_from_customer")}</H2>
                <Stars value={j.rating.stars} />
                {j.rating.comment && <T>{j.rating.comment}</T>}
              </Panel>
            )}
            {role !== "technician" && <JobBids job={j} reload={job.reload} />}
            <Panel>
              <T>{j.description}</T>
              {j.customer_note && role !== "customer" && <Notice><T semi>{t("customer_note")}</T><T>{j.customer_note}</T></Notice>}
              {j.scheduled_at && <Fact label={t("scheduled")}><T semi>{date(j.scheduled_at)}</T></Fact>}
              {j.budget_bdt !== null && <Fact label={t("budget_label")}>{money(j.budget_bdt)}</Fact>}
              {j.agreed_price_bdt !== null && <Fact label={t("agreed_price")}><T semi>{money(j.agreed_price_bdt)}</T></Fact>}
              <Fact label={t("address")}>{whereIs(j, lang) || "–"}</Fact>
              <Fact label={t("technician")}>
                {j.technician_id === user!.id ? t("you") : j.technician_name
                  ? <Person name={j.technician_name} picture={j.technician_picture} phone={j.technician_phone} open={() => go.to("Technician", { id: j.technician_id! })} />
                  : t("not_assigned")}
              </Fact>
              {role !== "owner" && j.owner_name && <Fact label={t("owner_of_team")}><Person name={j.owner_name} picture={j.owner_picture} phone={j.owner_phone} /></Fact>}
              {role !== "customer" && <Fact label={t("customer")}>{j.customer_name ? <Person name={j.customer_name} picture={j.customer_picture} phone={j.customer_phone} /> : t("no_customer")}</Fact>}
              <Fact label={t("created")}>{date(j.created_at)}</Fact>
            </Panel>
            {role === "customer" && j.technician_id !== null && !over && <CustomerNote job={j} reload={job.reload} />}
            <JobPhotos jobId={j.id} photos={j.photos} canAdd={posted && !over}
              canRemove={posted && j.status === "new"} reload={job.reload} />
            {(role !== "technician" || (user!.is_solo && j.business_id === user!.business_id)) && <Quotes job={j} />}
            {role !== "customer" && <CheckIns job={j} />}
            {role === "customer" && (j.can_cancel || j.can_delete) && <ChangedMind job={j} reload={job.reload} />}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** The customer calls the job off, or removes a request no business has had yet. */
function ChangedMind({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const go = useGo();
  return (
    <Panel>
      <H2>{t("changed_mind")}</H2>
      {job.can_cancel && (
        <>
          <T quiet>{t("cancel_until")}</T>
          <ConfirmButton label={t("cancel_job")} note={t("cancel_job_note")} no={t("keep_job")} onConfirm={() => api.cancelJob(job.id).finally(reload)} />
        </>
      )}
      {job.can_delete && (
        <ConfirmButton label={t("delete_job")} note={t("delete_job_note")} no={t("keep_job")}
          onConfirm={async () => { await api.deleteJob(job.id); go.home(); }} />
      )}
    </Panel>
  );
}

/** Only the customer chooses when the work is done, and can change it until they accept a bid. */
function VisitTime({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, date } = useI18n();
  const [changing, setChanging] = useState(false);
  const form = useForm({ when: { required: true, initial: job.scheduled_at ?? "" } }, async (v) => {
    const when = new Date(v.when);
    if (when.getTime() <= Date.now()) return { when: t("bad_time") };
    await api.setVisit(job.id, when);
    setChanging(false);
    await reload();
  });
  if (!job.needs_visit_time && !changing) {
    return (
      <Panel>
        <H2>{t("scheduled")}</H2>
        <T semi>{date(job.scheduled_at!)}</T>
        <Hint>{t("visit_note_plain")}</Hint>
        <Btn label={t("visit_change")} onPress={() => setChanging(true)} />
      </Panel>
    );
  }
  return (
    <Panel attention={job.needs_visit_time}>
      <H2>{t("job_when")}</H2>
      <Hint>{t(job.needs_visit_time ? "visit_note" : "visit_note_plain")}</Hint>
      <DateField label={t("scheduled")} time min={new Date()} error={form.errors.when} text={(d) => date(d.toISOString())}
        value={form.values.when ? new Date(form.values.when) : null} onChange={(d) => form.set("when", d?.toISOString() ?? "")} />
      <Submit form={form} label={t("visit_save")} />
      {changing && <Btn label={t("cancel")} onPress={() => setChanging(false)} />}
    </Panel>
  );
}

function Progress({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const next = NEXT[job.status];
  const canAssign = user!.role === "owner" && (job.status === "new" || job.status === "assigned");
  if (!next && !canAssign) return null;
  return (
    <Panel>
      <H2>{t("progress")}</H2>
      {next && (
        <ConfirmButton key={next} primary label={t(`go_${next}` as TextKey)} note={t("status_no_undo")}
          onConfirm={() => api.setStatus(job.id, next).finally(reload)} />
      )}
      {canAssign && <Assign job={job} reload={reload} />}
      {canAssign && job.status === "new" && job.customer_id !== null && <Link onPress={() => go.to("OpenJob", { id: job.id })}>{t("bid_on_this_job")}</Link>}
    </Panel>
  );
}

function Assign({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const go = useGo();
  const { user } = useAuth();
  const team = useLoad(() => api.technicians(), []);
  const [picked, setPicked] = useState<number>();
  const { busy, error, run } = useAction();
  return (
    <Loaded from={team}>
      {(list) => list.length === 0
        ? <><T>{t("no_technicians")}</T><Link onPress={() => go.to("Team")}>{t("invite_one")}</Link></>
        : (
          <>
            <T semi>{t(job.technician_id ? "change_technician" : "assign_technician")}</T>
            <Chips label={t("choose_technician")} value={picked} onPick={setPicked}
              options={list.filter((u) => u.is_active && u.id !== job.technician_id).map((u) => ({ value: u.id, label: u.id === user!.id ? t("you_name", { name: u.full_name }) : u.full_name }))} />
            <Btn label={t("assign")} busy={busy} disabled={!picked}
              onPress={() => run(async () => { await api.assign(job.id, picked!); setPicked(undefined); await reload(); })} />
            <Problem error={error} />
          </>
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
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setGeoError("geo_denied");
      let position: Location.LocationObject;
      try {
        position = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
          new Promise<never>((_, reject) => { setTimeout(() => reject(new Error("timeout")), 20_000); }),
        ]);
      } catch { return setGeoError("geo_failed"); }
      await api.checkIn(job.id, position.coords.latitude, position.coords.longitude);
      await list.reload();
    });
  }

  return (
    <Panel>
      <H2>{t("checkins")}</H2>
      {canCheckIn && <Btn label={t(busy ? "locating" : "check_in")} busy={busy} onPress={checkIn} />}
      {geoError && <Notice bad>{t(geoError)}</Notice>}
      <Problem error={error} />
      <Loaded from={list}>
        {(rows) => rows.length === 0 ? <Hint>{t("no_checkins")}</Hint> : rows.map((c, i) => (
          <Item key={c.id} first={i === 0}>
            <Row style={{ justifyContent: "space-between" }}>
              <View><T>{date(c.created_at)}</T><Hint>{num(+c.latitude.toFixed(3))}, {num(+c.longitude.toFixed(3))}</Hint></View>
              <Link onPress={() => { Linking.openURL(`https://www.google.com/maps?q=${c.latitude},${c.longitude}`).catch(() => {}); }}>{t("open_map")}</Link>
            </Row>
          </Item>
        ))}
      </Loaded>
    </Panel>
  );
}
