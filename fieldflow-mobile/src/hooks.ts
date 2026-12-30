import { useIsFocused } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useI18n } from "./i18n";

const REFRESH_MS = 20_000;
/** Called when a notification arrives, so the screen being looked at shows the change at once. */
const screens = new Set<() => void>();
export const tellScreens = () => screens.forEach((reload) => reload());

/** Runs when the person comes back to the app, for example from the payment page. */
export function useOnReturn(action: () => void) {
  const latest = useRef(action);
  useEffect(() => { latest.current = action; });
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") latest.current(); });
    return () => sub.remove();
  }, []);
}

/** Loads data, then keeps it fresh so changes made on the website or another phone show up here too. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>(null);
  const latest = useRef(0);
  const loadedFor = useRef<unknown>(null);
  const focused = useIsFocused();

  const reload = useCallback(async () => {
    const mine = ++latest.current; // ignore answers that arrive after a newer request
    try {
      const result = await load();
      if (mine === latest.current) { setData(result); setError(null); }
    } catch (e) {
      if (mine === latest.current) setError(e);
    }
  }, deps);

  useEffect(() => {
    if (!focused) return; // a screen underneath another one rests
    if (loadedFor.current !== reload) { // new filters or another page; coming back keeps what was there
      loadedFor.current = reload;
      setData(undefined);
      setError(null);
    }
    reload();
    const timer = setInterval(() => { if (AppState.currentState === "active") reload(); }, REFRESH_MS);
    screens.add(reload);
    return () => { clearInterval(timer); screens.delete(reload); };
  }, [reload, focused]);
  useEffect(() => () => { latest.current++; }, [reload]);
  useOnReturn(() => { if (focused) reload(); });

  return { data, error, reload };
}
export type Load<T> = ReturnType<typeof useLoad<T>>;

/** Runs one action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const running = useRef(false);
  async function run(action: () => Promise<unknown>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try { await action(); } catch (e) { setError(e); } finally { running.current = false; setBusy(false); }
  }
  return { busy, error, run };
}

export interface Rule { initial?: string; required?: boolean; min?: number; email?: boolean; phone?: boolean; password?: boolean }

/** The backend's rule: a Bangladeshi mobile number, with or without +880, in English or Bangla digits. */
const isPhone = (value: string) =>
  /^(?:(?:\+|00)?880?|0)1[3-9]\d{8}$/.test(value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6)).replace(/[\s().-]/g, ""));

/** The values and messages of a form. `submit` may return messages for fields that only it can check. */
export function useForm<K extends string>(
  rules: Record<K, Rule>,
  submit: (values: Record<K, string>) => Promise<Partial<Record<K, string | undefined>> | void>,
) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  const names = Object.keys(rules) as K[];
  const [values, setValues] = useState(() => Object.fromEntries(names.map((n) => [n, rules[n].initial ?? ""])) as Record<K, string>);
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({});

  function check(rule: Rule, value: string): string | undefined {
    if (!value) return rule.required ? t("field_required") : undefined;
    if (rule.phone && !isPhone(value)) return t("field_phone");
    if (rule.min && value.length < rule.min) return t("field_short", { n: rule.min });
    if (rule.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return t("field_email");
  }

  function set(name: K, value: string) {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined })); // a message goes away as soon as its field is changed
  }

  const send = () => run(async () => {
    const ready = Object.fromEntries(names.map((n) => [n, rules[n].password ? values[n] : values[n].trim()])) as Record<K, string>;
    const found = Object.fromEntries(names.map((n) => [n, check(rules[n], ready[n])])) as Partial<Record<K, string>>;
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setErrors((await submit(ready)) ?? {});
  });

  return { values, set, errors, invalid: Object.values(errors).some(Boolean), busy, error, send };
}
export type Form<K extends string> = ReturnType<typeof useForm<K>>;
