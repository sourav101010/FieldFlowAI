import { useState, type ReactNode } from "react";
import { Linking, Switch } from "react-native";
import { api, ApiError, type Services as State } from "../api";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Badge, FormField, H2, Hint, Link, Loaded, Notice, Panel, Row, Screen, Submit, T } from "../ui";

/** The admin turns Google sign-in, the AI assistant and online payment on here. Nothing has to be typed in a file or a terminal. */
export function Services() {
  const { t } = useI18n();
  const state = useLoad(() => api.services(), []);
  return (
    <Screen reload={state.reload}>
      <Hint>{t("services_note")}</Hint>
      <Loaded from={state}>{(s) => <><Ai state={s} saved={state.reload} /><Google state={s} saved={state.reload} /><Pay state={s} saved={state.reload} /></>}</Loaded>
    </Screen>
  );
}

function Service({ title, on, children }: { title: string; on: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return <Panel><Row><H2>{title}</H2><Badge tone={on ? "good" : "bad"}>{t(on ? "service_on" : "service_off")}</Badge></Row>{children}</Panel>;
}
const open = (address: string) => { Linking.openURL(address).catch(() => {}); };

function Ai({ state, saved }: { state: State; saved: () => Promise<unknown> }) {
  const { t, errorText } = useI18n();
  const [result, setResult] = useState<State>();
  const form = useForm({ key: { required: true } }, async (v) => {
    setResult(undefined);
    setResult(await api.setServices({ gemini_api_key: v.key.trim() }));
    form.set("key", "");
    await saved();
  });
  return (
    <Service title={t("service_ai")} on={state.ai_on}>
      <T>1. {t("service_ai_1")}</T>
      <Link onPress={() => open("https://aistudio.google.com/apikey")}>{t("service_open_ai")}</Link>
      <T>2. {t("service_ai_2")}</T>
      <FormField form={form} name="key" label={t("service_ai_key")} secureTextEntry autoCapitalize="none" autoComplete="off" />
      {result && <Notice>{result.ai_problem ? `${t("service_ai_kept")} ${errorText(new ApiError(503, result.ai_problem))}` : t("service_ai_ok")}</Notice>}
      <Submit form={form} label={t("service_save")} />
    </Service>
  );
}

function Google({ state, saved }: { state: State; saved: () => Promise<unknown> }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const form = useForm({ client: { required: true, initial: state.google_client_id ?? "" } }, async (v) => {
    setDone(false);
    await api.setServices({ google_client_id: v.client.trim() });
    setDone(true);
    await saved();
  });
  return (
    <Service title={t("service_google")} on={!!state.google_client_id}>
      <T>1. {t("service_google_1")}</T>
      <Link onPress={() => open("https://console.cloud.google.com/auth/overview")}>{t("service_open_google")}</Link>
      <T>2. {t("service_google_2")}</T>
      <T semi selectable>http://localhost{"\n"}http://localhost:5173</T>
      <T>3. {t("service_google_3")}</T>
      <T semi selectable>com.fieldflow.mobile{"\n"}5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25</T>
      <T>4. {t("service_google_4")}</T>
      <FormField form={form} name="client" label={t("service_google_id")} autoCapitalize="none" autoComplete="off" />
      {done && <Notice>{t("service_google_ok")}</Notice>}
      <Submit form={form} label={t("service_save")} />
    </Service>
  );
}

function Pay({ state, saved }: { state: State; saved: () => Promise<unknown> }) {
  const { t, errorText } = useI18n();
  const [result, setResult] = useState<State>();
  const [live, setLive] = useState(state.payment === "live");
  const form = useForm({ store: { required: true, initial: state.store_id ?? "" }, password: { required: true } }, async (v) => {
    setResult(undefined);
    setResult(await api.setServices({ sslcommerz_store_id: v.store.trim(), sslcommerz_store_password: v.password.trim(), sslcommerz_live: live }));
    form.set("password", "");
    await saved();
  });
  return (
    <Service title={t("service_pay")} on={state.payment !== "off"}>
      <T>{t("service_pay_now")}: <T semi>{t(`service_pay_${state.payment}`)}</T></T>
      <T>1. {t("service_pay_1")}</T>
      <Link onPress={() => open("https://developer.sslcommerz.com/registration/")}>{t("service_open_pay")}</Link>
      <T>2. {t("service_pay_2")}</T>
      <FormField form={form} name="store" label={t("service_pay_id")} autoCapitalize="none" autoComplete="off" />
      <FormField form={form} name="password" label={t("service_pay_password")} secureTextEntry autoCapitalize="none" autoComplete="off" />
      <Row><Switch value={live} onValueChange={setLive} accessibilityLabel={t("service_pay_real")} /><T style={{ flex: 1 }}>{t("service_pay_real")}</T></Row>
      {result && <Notice>{result.payment_problem ? `${t("service_pay_kept")} ${errorText(new ApiError(503, result.payment_problem))}` : t("service_pay_ok")}</Notice>}
      <Submit form={form} label={t("service_save")} />
    </Service>
  );
}
