import { useState } from "react";
import { View } from "react-native";
import { api, GENDERS, type Gender, type MyProfile as Mine } from "../api";
import { useAuth } from "../auth";
import { DateField } from "../DateField";
import { useGo } from "../go";
import { useAction, useForm, useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { AddButtons, Gallery } from "../photos";
import { Btn, Chips, ConfirmButton, Field, FormField, H2, Labelled, Loaded, Notice, Panel, PHONE, PhoneField, Problem, Record, Screen, Submit, T } from "../ui";

const MAX_PHOTOS = 10;

export function MyProfile() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const go = useGo();
  const profile = useLoad(() => api.myProfile(), []);
  return (
    <Screen reload={profile.reload}>
      <Btn label={t("view_as_customer")} onPress={() => go.to("Technician", { id: user!.id })} />
      <Loaded from={profile}>
        {(p) => (
          <>
            <Panel><H2>{t("rating")}</H2><Record of={p} /></Panel>
            <PictureForm />
            <Details profile={p} reload={profile.reload} />
            <Certificates profile={p} reload={profile.reload} />
            <ChangePassword />
            {p.business_name && user!.role === "technician" && (
              <Panel>
                <H2>{t("your_company")}: {p.business_name}</H2>
                <ConfirmButton label={t("leave_company")} note={t("leave_note")}
                  onConfirm={async () => { await api.leaveCompany(); await Promise.all([refresh(), profile.reload()]); }} />
              </Panel>
            )}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/** For everyone: the number others call, and the password. */
export function MyAccount() {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <Screen>
      <Panel><H2>{user!.full_name}</H2><T quiet>{user!.email}</T></Panel>
      <PictureForm />
      <Panel><H2>{t("phone")}</H2><PhoneForm /></Panel>
      <ChangePassword />
    </Screen>
  );
}

/** For everyone. Others see the picture next to the name. */
function PictureForm() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const { busy, error, run } = useAction();
  return (
    <Panel>
      <H2>{t("picture")}</H2>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Avatar name={user!.full_name} picture={user!.picture_id} size={96} />
        <T quiet style={{ flex: 1 }}>{t("picture_note")}</T>
      </View>
      <AddButtons room={1} face label={t(user!.picture_id ? "picture_change" : "picture_add")} disabled={busy}
        onAdd={([uri]) => run(async () => { await api.setPicture(uri); await refresh(); })} />
      {user!.picture_id && <ConfirmButton small label={t("picture_remove")} onConfirm={async () => { await api.removePicture(); await refresh(); }} />}
      <Problem error={error} />
    </Panel>
  );
}

export function PhoneForm() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [saved, setSaved] = useState(false);
  const form = useForm({ phone: { ...PHONE, initial: user!.phone ?? "" } }, async (v) => {
    setSaved(false);
    form.set("phone", (await api.setPhone(v.phone)).phone!);
    setSaved(true);
    await refresh();
  });
  return (
    <>
      <PhoneField form={form} />
      {saved && <Notice>{t("phone_saved")}</Notice>}
      <Submit form={form} label={t("save_phone")} />
    </>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const [saved, setSaved] = useState(false);
  const form = useForm({ current: { required: true, password: true }, next: { required: true, min: 8, password: true } }, async (v) => {
    setSaved(false);
    await api.changePassword(v.current, v.next);
    form.set("current", "");
    form.set("next", "");
    setSaved(true);
  });
  return (
    <Panel>
      <H2>{t("change_password")}</H2>
      <FormField form={form} name="current" label={t("current_password")} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      <FormField form={form} name="next" label={t("new_password")} hint={t("password_hint")} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="password-new" />
      {saved && <Notice>{t("password_changed")}</Notice>}
      <Submit form={form} label={t("change_password")} />
    </Panel>
  );
}

const two = (n: number) => String(n).padStart(2, "0");
/** A day without a time zone, as the backend stores it. */
const toDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
function fromDay(day: string): Date | null {
  const [y, m, d] = day.split("-").map(Number);
  return y ? new Date(y, m - 1, d) : null;
}

function Details({ profile, reload }: { profile: Mine; reload: () => Promise<void> }) {
  const { t, lang } = useI18n();
  const { refresh } = useAuth();
  const [saved, setSaved] = useState("");
  const form = useForm({
    full_name: { required: true, min: 2, initial: profile.full_name },
    date_of_birth: { initial: profile.date_of_birth ?? "" },
    gender: { initial: profile.gender ?? "" },
    service_area: { initial: profile.service_area ?? "" },
  }, async (v) => {
    await api.saveProfile({
      full_name: v.full_name,
      date_of_birth: v.date_of_birth || undefined,
      gender: (v.gender || undefined) as Gender | undefined,
      service_area: v.service_area || undefined,
    });
    setSaved(JSON.stringify(form.values));
    await Promise.all([reload(), refresh()]); // the name also shows under More
  });
  return (
    <Panel>
      <T quiet>{t("profile_intro")}</T>
      <FormField form={form} name="full_name" label={t("full_name")} maxLength={120} autoComplete="name" />
      <DateField label={t("date_of_birth")} hint={t("date_of_birth_hint")} clearable start={new Date(2000, 0, 1)} max={new Date()}
        value={fromDay(form.values.date_of_birth)} onChange={(d) => form.set("date_of_birth", d ? toDay(d) : "")}
        text={(d) => d.toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" })} />
      <Labelled label={t("gender")}>
        <Chips label={t("gender")} value={form.values.gender} onPick={(g) => form.set("gender", g)}
          options={[{ value: "", label: t("not_given") }, ...GENDERS.map((g) => ({ value: g as string, label: t(`gender_${g}`) }))]} />
      </Labelled>
      <FormField form={form} name="service_area" label={t("service_area")} hint={t("service_area_hint")} maxLength={200} />
      {saved === JSON.stringify(form.values) && <Notice>{t("profile_saved")}</Notice>}
      <Submit form={form} label={t("save_profile")} />
    </Panel>
  );
}

function Certificates({ profile, reload }: { profile: Mine; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const [caption, setCaption] = useState("");
  const { busy, error, run } = useAction();
  const add = (photos: string[]) => run(async () => {
    try {
      for (const uri of photos) await api.addProfilePhoto(uri, caption.trim());
      setCaption("");
    } finally { await reload(); }
  });
  return (
    <Panel>
      <H2>{t("certificates")}</H2>
      {profile.photos.length === 0 ? <T quiet>{t("no_certificates")}</T> : (
        <Gallery base={`/technicians/${profile.id}/photos`} photos={profile.photos} remove={(id) => api.removeProfilePhoto(id).finally(reload)} />
      )}
      <Field label={t("caption")} hint={t("caption_hint")} maxLength={120} value={caption} onChange={setCaption} />
      <AddButtons room={MAX_PHOTOS - profile.photos.length} disabled={busy} onAdd={add} />
      <Problem error={error} />
    </Panel>
  );
}
