import { useId, useRef, useState, type ChangeEvent } from "react";
import { Link, Navigate, useParams } from "react-router";
import { api, GENDERS, type Gender, type MyProfile as Mine } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { AddButton, Gallery, square } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, PageHead, PhoneField, Problem, Record, Stars } from "../ui";

const MAX_PHOTOS = 10;

/** What customers see before choosing a technician. */
export function TechnicianProfile() {
  const id = Number(useParams().id);
  const { t, num, date } = useI18n();
  const profile = useLoad(() => api.profile(id), [id]);
  return (
    <Loaded from={profile}>
      {(p) => (
        <>
          <div className="head-avatar"><Avatar name={p.full_name} picture={p.picture_id} size={84} /><PageHead title={p.full_name} /></div>
          <div className="split">
            <div>
              <section className="panel">
                <p><Record of={p} /></p>
                <dl>
                  <dt>{t("age")}</dt><dd>{p.age === null ? t("not_given") : t("age_years", { n: num(p.age) })}</dd>
                  <dt>{t("gender")}</dt><dd>{p.gender ? t(`gender_${p.gender}`) : t("not_given")}</dd>
                  <dt>{t("service_area")}</dt><dd>{p.service_area ?? t("not_given")}</dd>
                  <dt>{t("business_name")}</dt><dd>{p.business_name ?? "–"}</dd>
                </dl>
              </section>
              <section className="panel">
                <h2>{t("certificates")}</h2>
                {p.photos.length ? <Gallery base={`/technicians/${p.id}/photos`} photos={p.photos} /> : <p className="quiet">{t("no_certificates")}</p>}
              </section>
            </div>
            <section className="panel">
              <h2>{t("reviews")}</h2>
              {p.reviews.length === 0 ? <p className="quiet">{t("no_ratings")}</p> : (
                <ul className="plain">
                  {p.reviews.map((r, i) => (
                    <li key={i}>
                      <span><Stars value={r.stars} />{r.comment && <p className="prose">{r.comment}</p>}
                        <small>{t(categoryKey(r.category))} · {date(r.created_at)}</small></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </Loaded>
  );
}

export function MyProfile() {
  const { user } = useAuth();
  return user!.role === "owner" && !user!.works_as_technician ? <Navigate to="/team" replace /> : <ProfilePage />;
}

function ProfilePage() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const profile = useLoad(() => api.myProfile(), []);
  return (
    <>
      <PageHead title={t("my_profile")}><Link className="btn" to={`/technicians/${user!.id}`}>{t("view_as_customer")}</Link></PageHead>
      <Loaded from={profile}>
        {(p) => (
          <div className="split">
            <div><PictureForm /><Details profile={p} reload={profile.reload} /></div>
            <div>
              <section className="panel">
                <h2>{t("rating")}</h2>
                <p><Record of={p} /></p>
              </section>
              <Certificates profile={p} reload={profile.reload} />
              <ChangePassword />
              {user!.is_solo && <p><Link to="/join">{t("have_code")}</Link></p>}
              {p.business_name && user!.role === "technician" && (
                <section className="panel">
                  <h2>{t("your_company")}: {p.business_name}</h2>
                  <ConfirmButton label={t("leave_company")} note={t("leave_note")}
                    onConfirm={async () => { await api.leaveCompany(); await Promise.all([refresh(), profile.reload()]); }} />
                </section>
              )}
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}

function Details({ profile, reload }: { profile: Mine; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const [gender, setGender] = useState<Gender | "">(profile.gender ?? "");
  const [saved, setSaved] = useState(false);
  const genderId = useId();
  const { formProps, errors, error, busy } = useForm(async (v) => {
    await api.saveProfile({
      full_name: v.full_name,
      date_of_birth: v.date_of_birth || undefined,
      gender: gender || undefined,
      service_area: v.service_area || undefined,
    });
    setSaved(true);
    await Promise.all([reload(), refresh()]); // the name also shows in the top bar
  });
  return (
    <section className="panel">
      <p className="quiet">{t("profile_intro")}</p>
      <form {...formProps} onChange={() => setSaved(false)}>
        <Field label={t("full_name")} name="full_name" required minLength={2} maxLength={120} autoComplete="name"
          defaultValue={profile.full_name} error={errors.full_name} />
        <Field label={t("date_of_birth")} name="date_of_birth" type="date" autoComplete="bday"
          defaultValue={profile.date_of_birth ?? ""} hint={t("date_of_birth_hint")} />
        <div className="field">
          <label htmlFor={genderId}>{t("gender")}</label>
          <select id={genderId} value={gender} onChange={(e) => setGender(e.target.value as Gender | "")}>
            <option value="">{t("not_given")}</option>
            {GENDERS.map((g) => <option key={g} value={g}>{t(`gender_${g}`)}</option>)}
          </select>
        </div>
        <Field label={t("service_area")} name="service_area" maxLength={200} defaultValue={profile.service_area ?? ""}
          hint={t("service_area_hint")} />
        {saved && <p className="notice" role="status">{t("profile_saved")}</p>}
        <Problem error={error} />
        <button className="btn primary" disabled={busy}>{t("save_profile")}</button>
      </form>
    </section>
  );
}

function Certificates({ profile, reload }: { profile: Mine; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const [caption, setCaption] = useState("");
  const { busy, error, run } = useAction();
  const add = (photos: Blob[]) => run(async () => {
    try {
      for (const p of photos) await api.addProfilePhoto(p, caption.trim());
      setCaption("");
    } finally { await reload(); }
  });
  return (
    <section className="panel">
      <h2>{t("certificates")}</h2>
      {profile.photos.length === 0 ? <p className="quiet">{t("no_certificates")}</p> : (
        <Gallery base={`/technicians/${profile.id}/photos`} photos={profile.photos}
          remove={(id) => api.removeProfilePhoto(id).finally(reload)} />
      )}
      <Field label={t("caption")} hint={t("caption_hint")} maxLength={120} value={caption} onChange={(e: ChangeEvent<HTMLInputElement>) => setCaption(e.target.value)} />
      <div><AddButton room={MAX_PHOTOS - profile.photos.length} disabled={busy} onAdd={add} /></div>
      <Problem error={error} />
    </section>
  );
}

/** For everyone: the number others call, and the password. */
export function MyAccount() {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <>
      <PageHead title={t("my_account")} />
      <div className="account"><section className="panel"><p><strong>{user!.full_name}</strong></p><p className="quiet">{user!.email}</p></section><PictureForm /><section className="panel"><h2>{t("phone")}</h2><PhoneForm /></section><ChangePassword /></div>
    </>
  );
}

/** For everyone. Others see the picture next to the name. */
function PictureForm() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [unreadable, setUnreadable] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  async function pick(file: File) {
    setUnreadable(false);
    const photo = await square(file).catch(() => null);
    if (!photo) return setUnreadable(true);
    await run(async () => { await api.setPicture(photo); await refresh(); });
  }
  return (
    <section className="panel">
      <h2>{t("picture")}</h2>
      <div className="picture-form">
        <Avatar name={user!.full_name} picture={user!.picture_id} size={104} />
        <div>
          <p className="quiet">{t("picture_note")}</p>
          <input ref={input} type="file" accept="image/*" hidden aria-label={t("picture")}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) pick(file); }} />
          <div className="row">
            <button type="button" className="btn primary" disabled={busy} onClick={() => input.current!.click()}>{t(user!.picture_id ? "picture_change" : "picture_add")}</button>
            {user!.picture_id && <ConfirmButton className="btn" label={t("picture_remove")} onConfirm={async () => { await api.removePicture(); await refresh(); }} />}
          </div>
          {unreadable && <p className="problem" role="alert">{t("photo_unreadable")}</p>}
          <Problem error={error} />
        </div>
      </div>
    </section>
  );
}

export function PhoneForm() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [saved, setSaved] = useState(false);
  const { formProps, errors, error, busy } = useForm(async (v) => {
    setSaved(false);
    await api.setPhone(v.phone);
    setSaved(true);
    await refresh();
  });
  return (
    <form {...formProps}>
      <PhoneField key={user!.phone} defaultValue={user!.phone ?? ""} error={errors.phone} />
      {saved && <p className="notice" role="status">{t("phone_saved")}</p>}
      <Problem error={error} />
      <button className="btn primary" disabled={busy}>{t("save_phone")}</button>
    </form>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const [saved, setSaved] = useState(0);
  const { formProps, errors, error, busy } = useForm(async (v) => {
    await api.changePassword(v.current, v.next);
    setSaved((n) => n + 1);
  });
  return (
    <section className="panel">
      <h2>{t("change_password")}</h2>
      <form {...formProps} key={saved}>
        <Field label={t("current_password")} name="current" type="password" required autoComplete="current-password" error={errors.current} />
        <Field label={t("new_password")} name="next" type="password" required minLength={8} maxLength={72} autoComplete="new-password"
          hint={t("password_hint")} error={errors.next} />
        {saved > 0 && <p className="notice" role="status">{t("password_changed")}</p>}
        <Problem error={error} />
        <button className="btn" disabled={busy}>{t("change_password")}</button>
      </form>
    </section>
  );
}
