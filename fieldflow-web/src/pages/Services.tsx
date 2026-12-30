import { useState, type ReactNode } from "react";
import { api, ApiError, type Services as State } from "../api";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Field, Loaded, PageHead, Problem } from "../ui";

/** The admin turns Google sign-in, the AI assistant and online payment on here. Nothing has to be typed in a file or a terminal. */
export function Services() {
  const { t } = useI18n();
  const state = useLoad(() => api.services(), []);
  return (
    <>
      <PageHead title={t("services")} />
      <p className="notice">{t("services_note")}</p>
      <Loaded from={state}>{(s) => <div className="split"><div><Ai state={s} saved={state.reload} /><Pay state={s} saved={state.reload} /></div><Google state={s} saved={state.reload} /></div>}</Loaded>
    </>
  );
}

function Service({ title, on, children }: { title: string; on: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <section className="panel">
      <h2>{title} <span className={`badge ${on ? "q-approved" : "q-rejected"}`}>{t(on ? "service_on" : "service_off")}</span></h2>
      {children}
    </section>
  );
}

function Ai({ state, saved }: { state: State; saved: () => Promise<void> }) {
  const { t, errorText } = useI18n();
  const [result, setResult] = useState<State>();
  const { formProps, errors, error, busy } = useForm(async (v) => {
    setResult(undefined);
    setResult(await api.setServices({ gemini_api_key: v.key.trim() }));
    await saved();
  });
  return (
    <Service title={t("service_ai")} on={state.ai_on}>
      <ol className="steps">
        <li>{t("service_ai_1")} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t("service_open_ai")}</a></li>
        <li>{t("service_ai_2")}</li>
      </ol>
      <form {...formProps}>
        <Field label={t("service_ai_key")} name="key" type="password" autoComplete="off" required error={errors.key} />
        <Problem error={error} />
        {result && <p className="notice" role="status">{result.ai_problem ? `${t("service_ai_kept")} ${errorText(new ApiError(503, result.ai_problem))}` : t("service_ai_ok")}</p>}
        <button className="btn primary" disabled={busy}>{t("service_save")}</button>
      </form>
    </Service>
  );
}

function Google({ state, saved }: { state: State; saved: () => Promise<void> }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const { formProps, errors, error, busy } = useForm(async (v) => {
    setDone(false);
    await api.setServices({ google_client_id: v.client.trim() });
    setDone(true);
    await saved();
  });
  return (
    <Service title={t("service_google")} on={!!state.google_client_id}>
      <ol className="steps">
        <li>{t("service_google_1")} <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">{t("service_open_google")}</a></li>
        <li>{t("service_google_2")}<code>http://localhost</code><code>http://localhost:5173</code></li>
        <li>{t("service_google_3")}<code>com.fieldflow.mobile</code><code>5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25</code></li>
        <li>{t("service_google_4")}</li>
      </ol>
      <form {...formProps}>
        <Field label={t("service_google_id")} name="client" defaultValue={state.google_client_id ?? ""} autoComplete="off" required error={errors.client} />
        <Problem error={error} />
        {done && <p className="notice" role="status">{t("service_google_ok")}</p>}
        <button className="btn primary" disabled={busy}>{t("service_save")}</button>
      </form>
    </Service>
  );
}

function Pay({ state, saved }: { state: State; saved: () => Promise<void> }) {
  const { t, errorText } = useI18n();
  const [result, setResult] = useState<State>();
  const { formProps, errors, error, busy } = useForm(async (v) => {
    setResult(undefined);
    setResult(await api.setServices({ sslcommerz_store_id: v.store.trim(), sslcommerz_store_password: v.password.trim(), sslcommerz_live: v.live === "on" }));
    await saved();
  });
  return (
    <Service title={t("service_pay")} on={state.payment !== "off"}>
      <p>{t("service_pay_now")}: <strong>{t(`service_pay_${state.payment}`)}</strong></p>
      <ol className="steps">
        <li>{t("service_pay_1")} <a href="https://developer.sslcommerz.com/registration/" target="_blank" rel="noreferrer">{t("service_open_pay")}</a></li>
        <li>{t("service_pay_2")}</li>
      </ol>
      <form {...formProps}>
        <Field label={t("service_pay_id")} name="store" defaultValue={state.store_id ?? ""} autoComplete="off" required error={errors.store} />
        <Field label={t("service_pay_password")} name="password" type="password" autoComplete="off" required error={errors.password} />
        <label className="check"><input type="checkbox" name="live" defaultChecked={state.payment === "live"} /> {t("service_pay_real")}</label>
        <Problem error={error} />
        {result && <p className="notice" role="status">{result.payment_problem ? `${t("service_pay_kept")} ${errorText(new ApiError(503, result.payment_problem))}` : t("service_pay_ok")}</p>}
        <button className="btn primary" disabled={busy}>{t("service_save")}</button>
      </form>
    </Service>
  );
}
