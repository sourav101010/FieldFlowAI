import { useState } from "react";
import { View } from "react-native";
import { api, CATEGORIES, type Category } from "../api";
import { useAuth } from "../auth";
import { DateField } from "../DateField";
import { useGo } from "../go";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { savedDraft, savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PhotoPicker } from "../photos";
import { categoryKey, Chips, EMAIL, FormField, isPrice, Labelled, Panel, Screen, Submit, toNumber } from "../ui";

/** The number itself, or the request link from the website, which ends in ?business=4. */
function businessNumber(text: string): number {
  return toNumber(/business=(\d{1,9})/.exec(text)?.[1] ?? text);
}

/** Owners add a job here; customers use the same form to request one. */
export function NewJob() {
  const { t, date } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  const [photos, setPhotos] = useState<string[]>([]);
  const [place, setPlace] = useState(savedLocation.get);
  const isCustomer = user!.role === "customer";
  const [draft] = useState(() => (isCustomer ? savedDraft.get() : { title: "", address: "", category: "" }));
  const form = useForm({
    category: { required: true, initial: draft.category },
    title: { required: true, min: 3, initial: draft.title },
    description: { required: true },
    budget: { required: isCustomer },
    when: { required: isCustomer },
    address: { initial: draft.address },
    customer_email: { email: true },
    business: {},
  }, async (v) => {
    const budget = isCustomer ? toNumber(v.budget) : undefined;
    const business = v.business ? businessNumber(v.business) : undefined;
    const wrong = {
      budget: budget === undefined || isPrice(budget) ? undefined : t("bad_price"),
      when: !isCustomer || new Date(v.when).getTime() > Date.now() ? undefined : t("bad_time"),
      // Without a number every technician sees the request.
      business: business === undefined || (Number.isInteger(business) && business > 0 && business < 1e9) ? undefined : t("bad_business_no"),
    };
    if (wrong.budget || wrong.when || wrong.business) return wrong;
    const job = await api.createJob({
      title: v.title,
      description: v.description,
      category: v.category as Category,
      budget_bdt: budget,
      scheduled_at: isCustomer ? new Date(v.when).toISOString() : undefined,
      address: v.address || undefined,
      location_id: place?.id,
      business_id: business,
      customer_email: v.customer_email.toLowerCase() || undefined,
    });
    if (isCustomer) savedDraft.clear();
    // The job exists now, so a failed photo must not make the person post it twice.
    let photosFailed = false;
    for (const uri of photos) await api.addPhoto(job.id, uri).catch(() => { photosFailed = true; });
    go.replace("Job", { id: job.id, photosFailed });
  });

  return (
    <Screen>
      <Panel>
        <Labelled label={t("category")} error={form.errors.category}>
          <Chips label={t("category")} value={form.values.category} onPick={(c) => form.set("category", c)}
            options={CATEGORIES.map((c) => ({ value: c as string, label: t(categoryKey(c)) }))} />
        </Labelled>
        <FormField form={form} name="title" label={t("job_title")} hint={t("job_title_hint")} maxLength={200} />
        <FormField form={form} name="description" label={t("description")} multiline />
        <PhotoPicker photos={photos} change={setPhotos} />
        {isCustomer && <FormField form={form} name="budget" label={t("budget")} hint={t("budget_hint")} keyboardType="decimal-pad" />}
        {isCustomer && (
          <DateField label={t("job_when")} hint={t("job_when_hint")} time min={new Date()} error={form.errors.when} text={(d) => date(d.toISOString())}
            value={form.values.when ? new Date(form.values.when) : null} onChange={(d) => form.set("when", d?.toISOString() ?? "")} />
        )}
        <Labelled label={t("location")}>
          <LocationPicker value={place} empty={t("location_none")} onClear={() => setPlace(null)} onPick={(l) => { setPlace(l); savedLocation.set(l); }} />
        </Labelled>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4 }}>
          <View style={{ flex: 1 }}><FormField form={form} name="address" label={t("address_optional")} maxLength={255} autoComplete={isCustomer ? "street-address" : "off"} /></View>
          <MapButton onPick={(a, l) => { form.set("address", a); setPlace(l); savedLocation.set(l); }} />
        </View>
        {isCustomer
          ? <FormField form={form} name="business" label={t("business_no_optional")} hint={t("business_no_hint")} autoCapitalize="none" autoCorrect={false} />
          : <FormField form={form} name="customer_email" label={t("customer_email_optional")} hint={t("customer_email_hint")} {...EMAIL} autoComplete="off" />}
        <Submit form={form} label={t(isCustomer ? "send_request" : "save_job")} />
      </Panel>
    </Screen>
  );
}
