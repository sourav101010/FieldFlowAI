import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";
const REFRESH_MS = 20_000;
/** Sent when a notification arrives, so the page being looked at shows the change at once. */
export const NEWS = "fieldflow-news";
/** Loads data, then keeps it fresh so changes made on another device show up here too. */
export function useLoad(load, deps) {
    const [data, setData] = useState();
    const [error, setError] = useState(null);
    const latest = useRef(0);
    const reload = useCallback(async () => {
        const mine = ++latest.current; // ignore answers that arrive after a newer request
        try {
            const result = await load();
            if (mine === latest.current) {
                setData(result);
                setError(null);
            }
        }
        catch (e) {
            if (mine === latest.current)
                setError(e);
        }
    }, deps);
    useEffect(() => {
        setData(undefined);
        setError(null);
        reload();
        const whenVisible = () => { if (document.visibilityState === "visible")
            reload(); };
        const timer = setInterval(whenVisible, REFRESH_MS);
        document.addEventListener("visibilitychange", whenVisible);
        window.addEventListener(NEWS, whenVisible);
        return () => {
            latest.current++;
            clearInterval(timer);
            document.removeEventListener("visibilitychange", whenVisible);
            window.removeEventListener(NEWS, whenVisible);
        };
    }, [reload]);
    return { data, error, reload };
}
/** Runs one action at a time and keeps its error for display. */
export function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const running = useRef(false);
    async function run(action) {
        if (running.current)
            return;
        running.current = true;
        setBusy(true);
        setError(null);
        try {
            await action();
        }
        catch (e) {
            setError(e);
        }
        finally {
            running.current = false;
            setBusy(false);
        }
    }
    return { busy, error, run };
}
/** The backend's rule: a Bangladeshi mobile number, with or without +880, in English or Bangla digits. */
const isPhone = (value) => /^(?:(?:\+|00)?880?|0)1[3-9]\d{8}$/.test(value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6)).replace(/[\s().-]/g, ""));
/** Form handling with messages in the chosen language instead of the browser's own. */
export function useForm(submit) {
    const { t } = useI18n();
    const { busy, error, run } = useAction();
    const [errors, setErrors] = useState({});
    function check(el) {
        const value = el.type === "password" ? el.value : el.value.trim();
        if (!value)
            return el.required ? t("field_required") : null;
        if (el.minLength > 0 && value.length < el.minLength)
            return t("field_short", { n: el.minLength });
        if (el.type === "email" && el.validity.typeMismatch)
            return t("field_email");
        if (el.type === "tel" && !isPhone(value))
            return t("field_phone");
        if (el.type === "number" && !el.validity.valid)
            return t("field_number");
        return null;
    }
    function onSubmit(e) {
        e.preventDefault();
        const found = {};
        const values = {};
        let first = null;
        for (const el of e.currentTarget.elements) {
            if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !el.name)
                continue;
            if (el instanceof HTMLInputElement && el.type === "radio" && !el.checked) {
                const group = e.currentTarget.elements.namedItem(el.name);
                if (el.required && group instanceof RadioNodeList && !group.value && !found[el.name]) {
                    found[el.name] = t("field_required");
                    first ??= el;
                }
                continue;
            }
            values[el.name] = el.type === "password" ? el.value : el.value.trim();
            const message = check(el);
            if (message) {
                found[el.name] = message;
                first ??= el;
            }
        }
        setErrors(found);
        if (first)
            first.focus();
        else
            run(() => submit(values));
    }
    /** A message goes away as soon as its field is changed. */
    function onInput(e) {
        const { name } = e.target;
        if (errors[name])
            setErrors(({ [name]: _, ...rest }) => rest);
    }
    return { busy, error, errors, formProps: { onSubmit, onInput, noValidate: true } };
}
