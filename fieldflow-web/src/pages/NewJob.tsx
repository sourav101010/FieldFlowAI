import { useId, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api, CATEGORIES, type Category } from "../api";
import { useAuth } from "../auth";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PhotoPicker } from "../photos";
import { categoryKey, Field, localInput, PageHead, Problem, toNumber } from "../ui";

/** Owners add a job here; customers use the same form to request one. */
export function NewJob() {
  const { t, num } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [place, setPlace] = useState(savedLocation.get);
  const [address, setAddress] = useState(params.get("address") ?? "");
  const [badBudget, setBadBudget] = useState(false);
  const [badTime, setBadTime] = useState(false);
  const categoryNote = useId();
  const isCustomer = user!.role === "customer";
  // An owner's request link names their business; without it every technician sees the request.
  const business = isCustomer && /^\d{1,9}$/.test(params.get("business") ?? "") ? Number(params.get("business")) : undefined;

  const { formProps, errors, error, busy } = useForm(async (v) => {
    const budget = isCustomer ? toNumber(v.budget) : undefined;
    const ok = budget === undefined || (budget > 0 && budget <= 99_999_999.99);
    setBadBudget(!ok);
    const when = isCustomer ? new Date(v.when) : undefined;
    const late = when !== undefined && !(when.getTime() > Date.now());
    setBadTime(late);
    if (!ok || late) return;
    const job = await api.createJob({
      title: v.title,
      description: v.description,
      category: v.category as Category,
      budget_bdt: budget,
      scheduled_at: when?.toISOString(),
      address: v.address || undefined,
      location_id: place?.id,
      business_id: business,
      customer_email: v.customer_email?.toLowerCase() || undefined,
    });
    // The job exists now, so a failed photo must not make the person post it twice.
    let photosFailed = false;
    for (const p of photos) await api.addPhoto(job.id, p).catch(() => { photosFailed = true; });
    navigate(`/jobs/${job.id}`, { replace: true, state: { photosFailed } });
  });

  return (
    <>
      <PageHead title={t(isCustomer ? "request_job" : "new_job")} />
      <form {...formProps} className="panel narrow">
        {business !== undefined && (
          <div className="notice">
            <p>{t("only_business", { id: num(business) })}</p>
            <div><button type="button" className="btn small" onClick={() => setParams({}, { replace: true })}>{t("ask_everyone")}</button></div>
          </div>
        )}
        <fieldset className="chips" aria-describedby={errors.category && categoryNote}>
          <legend>{t("category")}</legend>
          {CATEGORIES.map((c) => (
            <label key={c}><input type="radio" name="category" value={c} defaultChecked={params.get("category") === c} required />{t(categoryKey(c))}</label>
          ))}
          {errors.category && <p id={categoryNote} className="field-error">{errors.category}</p>}
        </fieldset>
        <Field label={t("job_title")} name="title" defaultValue={params.get("title") ?? ""} required minLength={3} maxLength={200} hint={t("job_title_hint")}
          error={errors.title} />
        <Field multiline label={t("description")} name="description" required error={errors.description} />
        <PhotoPicker photos={photos} change={setPhotos} />
        {isCustomer && (
          <Field label={t("budget")} name="budget" inputMode="decimal" required autoComplete="off" hint={t("budget_hint")}
            error={errors.budget ?? (badBudget ? t("bad_price") : undefined)} />
        )}
        {isCustomer && (
          <Field label={t("job_when")} name="when" type="datetime-local" required min={localInput(new Date())} hint={t("job_when_hint")}
            error={errors.when ?? (badTime ? t("bad_time") : undefined)} />
        )}
        <div className="field"><strong>{t("location")}</strong>
          <LocationPicker value={place} empty={t("location_none")} onClear={() => setPlace(null)} onPick={(l) => { setPlace(l); savedLocation.set(l); }} /></div>
        <div className="with-map"><Field label={t("address_optional")} name="address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={255} autoComplete={isCustomer ? "street-address" : "off"} />
          <MapButton onPick={(a, l) => { setAddress(a); setPlace(l); savedLocation.set(l); }} /></div>
        {!isCustomer && (
          <Field label={t("customer_email_optional")} name="customer_email" type="email" autoComplete="off"
            hint={t("customer_email_hint")} error={errors.customer_email} />
        )}
        <Problem error={error} />
        <button className="btn primary" disabled={busy}>{t(isCustomer ? "send_request" : "save_job")}</button>
      </form>
    </>
  );
}
