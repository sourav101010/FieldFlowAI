import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Avatar } from "../avatar";
import { api, type AdminUser, type NewInvite, type PlanUsage, type Technician } from "../api";
import { useAuth } from "../auth";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Call, ConfirmButton, CopyBox, Field, Loaded, PageHead, PhoneField, Problem } from "../ui";
import { Meter } from "./Plan";

/** Set while the owner is choosing a technician. `back`: who comes back, otherwise who makes room. `pick`: the one chosen so far. */
interface Asked { back?: boolean; pick?: number }

export function Team() {
  const { t, num } = useI18n();
  const { user } = useAuth();
  const isTeam = user!.is_team;
  const technicians = useLoad(() => api.technicians(), []);
  const usage = useLoad(() => api.myBusiness(), []);
  const [done, setDone] = useState<string>();
  const [asked, setAsked] = useState<Asked>();
  const reload = () => Promise.all([technicians.reload(), usage.reload()]);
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
    <>
      <PageHead title={t(isTeam ? "team" : "technicians")} />
      {technicians.data && usage.data && <OwnerWorks people={technicians.data} usage={usage.data} changed={reload} asked={asked} setAsked={setAsked} />}
      <div className="split">
        <section className="panel">
          <h2>{t("technicians")}</h2>
          {usage.data && <Meter label={t("technicians")} used={usage.data.technicians_used} limit={usage.data.technicians_limit} />}
          {user!.works_as_technician && <p className="quiet">{t("with_you")}</p>}
          {usage.data?.business.plan === "free" && <p className="notice">{t("free_first", { plan: t(isTeam ? "plan_team" : "plan_business"), n: num(isTeam ? 5 : 10) })} <Link to="/plan">{t("plan_choose")}</Link></p>}
          <p className="quiet">{t(isTeam ? "plan_f_free_bids" : "plan_f_approve")}</p>
          {done && <p className="notice" role="status">{done}</p>}
          <Loaded from={technicians}>
            {(all) => { const list = all.filter((u) => u.id !== user!.id); return list.length === 0 ? <p className="quiet">{t("no_technicians")}</p> : (
              <ul className="plain">
                {list.map((u) => (
                  <li key={u.id}>
                    <span className="with-avatar"><Avatar name={u.full_name} picture={u.picture_id} size={44} /><span><Link to={`/technicians/${u.id}`}>{u.full_name}</Link><small>{u.email}</small><small>{u.phone}</small>
                      {!u.is_active && <span className="badge q-rejected">{t(u.sits_out_for_owner ? "sits_out" : "deactivated")}</span>}</span></span>
                    <div className="row">
                      {u.phone && <Call name={u.full_name} phone={u.phone} />}
                      {!u.is_active && ownerHasPlace
                        ? <button type="button" className="btn small" onClick={() => setAsked({ back: true, pick: u.id })}>{t("reactivate")}</button>
                        : <ConfirmButton key={String(u.is_active)} className="btn small" label={t(u.is_active ? "deactivate" : "reactivate")}
                            onConfirm={() => setActive(u, !u.is_active)} />}
                      <ConfirmButton className="btn small" label={t("remove_technician")}
                        note={t("remove_technician_note", { name: u.full_name })} onConfirm={() => remove(u)} />
                    </div>
                  </li>
                ))}
              </ul>
            ); }}
          </Loaded>
        </section>
        <AddTechnician company={usage.data?.business.name ?? ""} changed={usage.reload} />
      </div>
    </>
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
  const chooser = useRef<HTMLFieldSetElement>(null);
  useEffect(() => { if (asked) chooser.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [asked]);
  return (
    <section className="panel lead owner-works">
      <div><h2 id="owner-works">{t("owner_works")}</h2><p className="quiet">{t(on ? "owner_works_on" : "owner_works_off", { n: num(limit), m: num(limit - 1) })}</p></div>
      {(!asked || fixing) && <button type="button" className={`btn ${on ? "" : "primary"}`} aria-describedby="owner-works" disabled={busy} onClick={press}>{t(on ? "owner_works_stop" : "owner_works_start")}</button>}
      {done && !choosing && <p className="notice" role="status">{done}</p>}
      {choosing && (
        <fieldset className="picker" ref={chooser}>
          <legend>{t(giving ? "owner_gives_title" : "owner_takes_title")}</legend>
          <p className="quiet">{t(giving ? "owner_gives_note" : fixing ? "owner_over_note" : "owner_takes_note", { n: num(limit) })}</p>
          {!giving && list.length === 0 && <p className="notice">{t("owner_no_pick")}</p>}
          <div className="picks">
            {list.map((u) => {
              const no = !giving && u.has_unfinished_jobs;
              return (
                <label key={u.id}>
                  <input type="radio" name="pick" checked={pick?.id === u.id} disabled={no || busy} onChange={() => setAsked({ back: giving, pick: u.id })} />
                  <Avatar name={u.full_name} picture={u.picture_id} size={36} />
                  <span>{u.full_name}<small>{no ? t("has_unfinished") : u.email}</small></span>
                </label>
              );
            })}
          </div>
          <div className="row">
            <button type="button" className="btn primary" disabled={!pick || busy} onClick={() => save(!giving, pick)}>
              {pick ? t(giving ? "owner_gives_do" : fixing ? "owner_over_do" : "owner_takes_do", { name }) : t("owner_pick_first")}</button>
            {giving && !usual && <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>{t("owner_gives_nobody")}</button>}
            {asked && !fixing && <button type="button" className="btn" disabled={busy} onClick={() => setAsked(undefined)}>{t("cancel")}</button>}
          </div>
        </fieldset>
      )}
      <Problem error={error} />
    </section>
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
  const { formProps, errors, error, busy } = useForm((v) => send({ email: v.email.toLowerCase(), full_name: v.full_name, phone: v.phone }));
  async function revoke(id: number) {
    await api.revokeInvite(id);
    if (made?.id === id) setMade(undefined);
    await Promise.all([invites.reload(), changed()]);
  }
  const words = made && { company, name: made.full_name ?? made.email, email: made.email, link: made.link, code: made.token };
  return (
    <section className="panel">
      <h2>{t("add_technician")}</h2>
      <p className="quiet">{t("add_technician_note")}</p>
      {made && words && (
        <div className="notice" role="status">
          <p>{t(made.emailed ? "invite_emailed" : "invite_link_ready", words)}</p>
          {!made.emailed && <>
            <p>{t("invite_not_emailed")}</p>
            <div className="row"><a className="btn small" href={`mailto:${encodeURIComponent(made.email)}?subject=${encodeURIComponent(t("invite_mail_subject", words))}&body=${encodeURIComponent(t("invite_mail_body", words))}`}>{t("send_email")}</a></div>
          </>}
          <CopyBox label={t("link_label")} value={made.link} />
          <p>{t("code_label")}: <strong>{made.token}</strong></p>
        </div>
      )}
      <form {...formProps} key={made?.id}>
        <Field label={t("full_name")} name="full_name" required minLength={2} maxLength={120} autoComplete="off" error={errors.full_name} />
        <Field label={t("technician_email")} name="email" type="email" required autoComplete="off" error={errors.email} />
        <PhoneField own={false} error={errors.phone} />
        <Problem error={error} />
        <button className="btn primary" disabled={busy}>{t("add")}</button>
      </form>
      <Loaded from={invites}>
        {(all) => {
          const pending = all.filter((i) => !i.accepted_at);
          return pending.length === 0 ? null : (
            <>
              <h3>{t("not_joined")}</h3>
              <ul className="plain">
                {pending.map((i) => (
                  <li key={i.id}>
                    <span>{i.full_name ?? i.email}<small>{i.full_name && i.email}</small><small>{i.phone}</small>
                      <small>{new Date(i.expires_at) < new Date() ? t("expired") : t("expires", { when: date(i.expires_at) })}</small></span>
                    <div className="row">
                      {i.full_name && i.phone && <ConfirmButton className="btn small" label={t("send_again")}
                        onConfirm={() => send({ email: i.email, full_name: i.full_name!, phone: i.phone! })} />}
                      <ConfirmButton className="btn small" label={t("revoke")} onConfirm={() => revoke(i.id)} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Loaded>
    </section>
  );
}
