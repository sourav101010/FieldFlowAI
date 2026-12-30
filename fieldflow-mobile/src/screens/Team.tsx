import { useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Linking, Pressable, type ScrollViewInstance, View } from "react-native";
import { C } from "../theme";
import { api, type AdminUser, type NewInvite, type PlanUsage, type Technician } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useAction, useForm, useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { Meter } from "./Plan";
import { Badge, Btn, Call, ConfirmButton, CopyBox, EMAIL, FormField, H2, Hint, Item, Link, Loaded, Notice, Panel, PHONE, PhoneField, Problem, Row, Screen, Submit, T } from "../ui";

/** Set while the owner is choosing a technician. `back`: who comes back, otherwise who makes room. `pick`: the one chosen so far. */
interface Asked { back?: boolean; pick?: number }

export function Team() {
  const { t, num } = useI18n();
  const go = useGo();
  const { user } = useAuth();
  const isTeam = user!.is_team;
  const technicians = useLoad(() => api.technicians(), []);
  const usage = useLoad(() => api.myBusiness(), []);
  const reload = () => Promise.all([technicians.reload(), usage.reload()]);
  const [done, setDone] = useState<string>();
  const [asked, setAsked] = useState<Asked>();
  const scroll = useRef<ScrollViewInstance>(null);
  // While the owner uses a place in a full company, someone can only come back when the owner stops.
  const ownerHasPlace = !!usage.data && user!.works_as_technician && usage.data.technicians_used >= usage.data.technicians_limit;

  async function remove(u: AdminUser) {
    await api.removeTechnician(u.id);
    setDone(t("removed_done", { name: u.full_name }));
    await reload();
  }
  async function setActive(u: AdminUser, active: boolean) {
    await api.setTechnicianActive(u.id, active);
    setDone(t(active ? "reactivated_done" : "deactivated_done", { name: u.full_name }));
    await reload();
  }

  return (
    <Screen reload={reload} scroll={scroll}>
      {technicians.data && usage.data && <OwnerWorks people={technicians.data} usage={usage.data} changed={reload} asked={asked} setAsked={setAsked} />}
      <Panel>
        <H2>{t("technicians")}</H2>
        {usage.data && <Meter label={t("technicians")} used={usage.data.technicians_used} limit={usage.data.technicians_limit} />}
        {user!.works_as_technician && <Hint>{t("with_you")}</Hint>}
        {usage.data?.business.plan === "free" && (
          <Notice>
            <T>{t("free_first", { plan: t(isTeam ? "plan_team" : "plan_business"), n: num(isTeam ? 5 : 10) })}</T>
            <Link onPress={() => go.to("Plan")}>{t("plan_choose")}</Link>
          </Notice>
        )}
        <Hint>{t(isTeam ? "plan_f_free_bids" : "plan_f_approve")}</Hint>
        {done && <Notice>{done}</Notice>}
        <Loaded from={technicians}>
          {(all) => { const list = all.filter((u) => u.id !== user!.id); return list.length === 0 ? <T quiet>{t("no_technicians")}</T> : list.map((u, i) => (
            <Item key={u.id} first={i === 0}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={u.full_name} picture={u.picture_id} size={44} />
              <View style={{ flex: 1 }}>
                <Link onPress={() => go.to("Technician", { id: u.id })}>{u.full_name}</Link>
                <Hint>{u.email}</Hint>
                {u.phone && <Hint>{u.phone}</Hint>}
              </View>
              </View>
              {!u.is_active && <Badge tone="bad">{t(u.sits_out_for_owner ? "sits_out" : "deactivated")}</Badge>}
              <Row>
                {u.phone && <Call phone={u.phone} />}
                {!u.is_active && ownerHasPlace
                  ? <Btn small label={t("reactivate")} onPress={() => { setAsked({ back: true, pick: u.id }); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
                  : <ConfirmButton key={String(u.is_active)} small label={t(u.is_active ? "deactivate" : "reactivate")} onConfirm={() => setActive(u, !u.is_active)} />}
                <ConfirmButton small label={t("remove_technician")} note={t("remove_technician_note", { name: u.full_name })} onConfirm={() => remove(u)} />
              </Row>
            </Item>
          )); }}
        </Loaded>
      </Panel>
      <AddTechnician company={usage.data?.business.name ?? ""} changed={usage.reload} />
    </Screen>
  );
}

/** The owner's own choice: only run the company, or do jobs as well. Doing jobs uses one of the plan's places, so in a full
 * company the same click chooses who makes room, and later who comes back. */
function OwnerWorks({ people, usage, changed, asked, setAsked }: {
  people: Technician[]; usage: PlanUsage; changed: () => Promise<unknown>; asked: Asked | undefined; setAsked: (a?: Asked) => void;
}) {
  const { t, num } = useI18n();
  const { user, refresh } = useAuth();
  const { busy, error, run } = useAction();
  const [done, setDone] = useState<string>();
  const on = user!.works_as_technician;
  const limit = usage.technicians_limit, used = usage.technicians_used;
  const over = on && used > limit; // turned on before owners used a place
  const giving = on && !!asked?.back;
  const fixing = over && !giving; // stays open until it is put right
  const choosing = giving || fixing || (!on && !!asked);
  const list = people.filter((u) => u.id !== user!.id && u.is_active !== giving);
  const usual = giving ? list.find((u) => u.sits_out_for_owner) : undefined;
  const pick = list.find((u) => u.id === asked?.pick) ?? usual;
  const name = pick?.full_name ?? "";

  const save = (next: boolean, who?: Technician) => run(async () => {
    await api.setWorksAsTechnician(next, who && (next ? { deactivate_id: who.id } : { activate_id: who.id }));
    setAsked(undefined);
    await Promise.all([refresh(), changed()]);
    setDone(who && t(next ? "owner_took" : "owner_gave", { name: who.full_name }));
  });
  function press() {
    setDone(undefined);
    if (on ? people.some((u) => !u.is_active) : used >= limit) setAsked({ back: on });
    else save(!on);
  }
  return (
    <Panel>
      <H2>{t("owner_works")}</H2>
      <Hint>{t(on ? "owner_works_on" : "owner_works_off", { n: num(limit), m: num(limit - 1) })}</Hint>
      {done && !choosing && <Notice>{done}</Notice>}
      {(!asked || fixing) && <Btn primary={!on} label={t(on ? "owner_works_stop" : "owner_works_start")} busy={busy} onPress={press} />}
      {choosing && (
        <>
          <H2>{t(giving ? "owner_gives_title" : "owner_takes_title")}</H2>
          <Hint>{t(giving ? "owner_gives_note" : fixing ? "owner_over_note" : "owner_takes_note", { n: num(limit) })}</Hint>
          {!giving && list.length === 0 && <Notice>{t("owner_no_pick")}</Notice>}
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {list.map((u) => {
              const no = !giving && u.has_unfinished_jobs, mine = pick?.id === u.id;
              return (
                <Pressable key={u.id} accessibilityRole="radio" accessibilityLabel={u.full_name} accessibilityState={{ checked: mine, disabled: no || busy }} aria-checked={mine}
                  disabled={no || busy} onPress={() => setAsked({ back: giving, pick: u.id })}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, padding: 10, borderRadius: 10, borderWidth: 2, borderColor: mine ? C.ink : C.line, opacity: no ? 0.55 : 1 }}>
                  <Ionicons name={mine ? "radio-button-on" : "radio-button-off"} size={22} color={C.ink} />
                  <Avatar name={u.full_name} picture={u.picture_id} size={36} />
                  <View style={{ flex: 1 }}><T semi={mine}>{u.full_name}</T><Hint>{no ? t("has_unfinished") : u.email}</Hint></View>
                </Pressable>
              );
            })}
          </View>
          <Btn primary disabled={!pick} busy={busy} onPress={() => save(!giving, pick)}
            label={pick ? t(giving ? "owner_gives_do" : fixing ? "owner_over_do" : "owner_takes_do", { name }) : t("owner_pick_first")} />
          {giving && !usual && <Btn disabled={busy} label={t("owner_gives_nobody")} onPress={() => save(false)} />}
          {asked && !fixing && <Btn disabled={busy} label={t("cancel")} onPress={() => setAsked(undefined)} />}
        </>
      )}
      <Problem error={error} />
    </Panel>
  );
}

/** The owner gives name, email and phone; the technician opens the emailed link and chooses the password. */
function AddTechnician({ company, changed }: { company: string; changed: () => Promise<void> }) {
  const { t, date } = useI18n();
  const invites = useLoad(() => api.invites(), []);
  const [made, setMade] = useState<NewInvite>();
  async function send(person: { email: string; full_name: string; phone: string }) {
    setMade(await api.createInvite(person));
    await Promise.all([invites.reload(), changed()]);
  }
  const form = useForm({ full_name: { required: true, min: 2 }, email: { required: true, email: true }, phone: PHONE }, async (v) => {
    await send({ email: v.email.toLowerCase(), full_name: v.full_name, phone: v.phone });
    for (const k of ["full_name", "email", "phone"] as const) form.set(k, "");
  });
  async function revoke(id: number) {
    await api.revokeInvite(id);
    if (made?.id === id) setMade(undefined);
    await Promise.all([invites.reload(), changed()]);
  }
  const words = made && { company, name: made.full_name ?? made.email, email: made.email, link: made.link, code: made.token };
  return (
    <Panel>
      <H2>{t("add_technician")}</H2>
      <Hint>{t("add_technician_note")}</Hint>
      {made && words && (
        <Notice>
          <T>{t(made.emailed ? "invite_emailed" : "invite_link_ready", words)}</T>
          {!made.emailed && <>
            <T>{t("invite_not_emailed")}</T>
            <Btn small label={t("send_email")} onPress={() => {
              Linking.openURL(`mailto:${encodeURIComponent(made.email)}?subject=${encodeURIComponent(t("invite_mail_subject", words))}&body=${encodeURIComponent(t("invite_mail_body", words))}`).catch(() => {});
            }} />
          </>}
          <CopyBox value={made.link} share={t("invite_mail_body", words)} />
          <T>{t("code_label")}: <T semi>{made.token}</T></T>
        </Notice>
      )}
      <FormField form={form} name="full_name" label={t("full_name")} maxLength={120} autoComplete="off" />
      <FormField form={form} name="email" label={t("technician_email")} {...EMAIL} autoComplete="off" />
      <PhoneField form={form} own={false} />
      <Submit form={form} label={t("add")} />
      <Loaded from={invites}>
        {(all) => {
          const pending = all.filter((i) => !i.accepted_at);
          return pending.length === 0 ? null : (
            <>
              <H2>{t("not_joined")}</H2>
              {pending.map((i, n) => (
                <Item key={i.id} first={n === 0}>
                  <View>
                    <T>{i.full_name ?? i.email}</T>
                    {i.full_name && <Hint>{i.email}</Hint>}
                    {i.phone && <Hint>{i.phone}</Hint>}
                    <Hint>{new Date(i.expires_at) < new Date() ? t("expired") : t("expires", { when: date(i.expires_at) })}</Hint>
                  </View>
                  <Row>
                    {i.full_name && i.phone && <ConfirmButton small label={t("send_again")} onConfirm={() => send({ email: i.email, full_name: i.full_name!, phone: i.phone! })} />}
                    <ConfirmButton small label={t("revoke")} onConfirm={() => revoke(i.id)} />
                  </Row>
                </Item>
              ))}
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}
