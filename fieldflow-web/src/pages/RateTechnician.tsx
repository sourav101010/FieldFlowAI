import { useState } from "react";
import { api, type Job } from "../api";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { Field, Problem, Stars } from "../ui";

/** Shown to the customer once the job is done. */
export function RateTechnician({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, num } = useI18n();
  const [editing, setEditing] = useState(!job.rating);
  const [stars, setStars] = useState(job.rating?.stars ?? 0);
  const { formProps, errors, error, busy } = useForm(async (v) => {
    await api.rate(job.id, Number(v.stars), v.comment || undefined);
    await reload();
    setEditing(false);
  });

  if (!editing && job.rating) {
    return (
      <section className="panel">
        <h2>{t("your_rating")}</h2>
        <p><Stars value={job.rating.stars} /></p>
        {job.rating.comment && <p className="prose">{job.rating.comment}</p>}
        <p className="notice" role="status">{t("rating_saved")}</p>
        <div><button type="button" className="btn small" onClick={() => setEditing(true)}>{t("change_rating")}</button></div>
      </section>
    );
  }
  return (
    <section className="panel attention">
      <form {...formProps}>
        <fieldset className="star-input">
          <legend>{t("rate_technician", { name: job.technician_name ?? "" })}</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= stars ? "on" : ""}>
              <input type="radio" name="stars" value={n} required checked={stars === n} onChange={() => setStars(n)}
                aria-label={n === 1 ? t("stars_one") : t("stars_n", { n: num(n) })} />
              <span aria-hidden="true">★</span>
            </label>
          ))}
          {errors.stars && <p className="field-error">{errors.stars}</p>}
        </fieldset>
        <Field multiline label={t("rating_comment")} name="comment" rows={3} maxLength={1000} defaultValue={job.rating?.comment ?? ""} />
        <Problem error={error} />
        <button className="btn primary" disabled={busy}>{t("send_rating")}</button>
      </form>
    </section>
  );
}
