import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { api, ApiError } from "../api";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Field, Loaded, PageHead, Problem } from "../ui";
/** The admin turns Google sign-in, the AI assistant and online payment on here. Nothing has to be typed in a file or a terminal. */
export function Services() {
    const { t } = useI18n();
    const state = useLoad(() => api.services(), []);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("services") }), _jsx("p", { className: "notice", children: t("services_note") }), _jsx(Loaded, { from: state, children: (s) => _jsxs("div", { className: "split", children: [_jsxs("div", { children: [_jsx(Ai, { state: s, saved: state.reload }), _jsx(Pay, { state: s, saved: state.reload })] }), _jsx(Google, { state: s, saved: state.reload })] }) })] }));
}
function Service({ title, on, children }) {
    const { t } = useI18n();
    return (_jsxs("section", { className: "panel", children: [_jsxs("h2", { children: [title, " ", _jsx("span", { className: `badge ${on ? "q-approved" : "q-rejected"}`, children: t(on ? "service_on" : "service_off") })] }), children] }));
}
function Ai({ state, saved }) {
    const { t, errorText } = useI18n();
    const [result, setResult] = useState();
    const { formProps, errors, error, busy } = useForm(async (v) => {
        setResult(undefined);
        setResult(await api.setServices({ gemini_api_key: v.key.trim() }));
        await saved();
    });
    return (_jsxs(Service, { title: t("service_ai"), on: state.ai_on, children: [_jsxs("ol", { className: "steps", children: [_jsxs("li", { children: [t("service_ai_1"), " ", _jsx("a", { href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noreferrer", children: t("service_open_ai") })] }), _jsx("li", { children: t("service_ai_2") })] }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("service_ai_key"), name: "key", type: "password", autoComplete: "off", required: true, error: errors.key }), _jsx(Problem, { error: error }), result && _jsx("p", { className: "notice", role: "status", children: result.ai_problem ? `${t("service_ai_kept")} ${errorText(new ApiError(503, result.ai_problem))}` : t("service_ai_ok") }), _jsx("button", { className: "btn primary", disabled: busy, children: t("service_save") })] })] }));
}
function Google({ state, saved }) {
    const { t } = useI18n();
    const [done, setDone] = useState(false);
    const { formProps, errors, error, busy } = useForm(async (v) => {
        setDone(false);
        await api.setServices({ google_client_id: v.client.trim() });
        setDone(true);
        await saved();
    });
    return (_jsxs(Service, { title: t("service_google"), on: !!state.google_client_id, children: [_jsxs("ol", { className: "steps", children: [_jsxs("li", { children: [t("service_google_1"), " ", _jsx("a", { href: "https://console.cloud.google.com/auth/overview", target: "_blank", rel: "noreferrer", children: t("service_open_google") })] }), _jsxs("li", { children: [t("service_google_2"), _jsx("code", { children: "http://localhost" }), _jsx("code", { children: "http://localhost:5173" })] }), _jsxs("li", { children: [t("service_google_3"), _jsx("code", { children: "com.fieldflow.mobile" }), _jsx("code", { children: "5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25" })] }), _jsx("li", { children: t("service_google_4") })] }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("service_google_id"), name: "client", defaultValue: state.google_client_id ?? "", autoComplete: "off", required: true, error: errors.client }), _jsx(Problem, { error: error }), done && _jsx("p", { className: "notice", role: "status", children: t("service_google_ok") }), _jsx("button", { className: "btn primary", disabled: busy, children: t("service_save") })] })] }));
}
function Pay({ state, saved }) {
    const { t, errorText } = useI18n();
    const [result, setResult] = useState();
    const { formProps, errors, error, busy } = useForm(async (v) => {
        setResult(undefined);
        setResult(await api.setServices({ sslcommerz_store_id: v.store.trim(), sslcommerz_store_password: v.password.trim(), sslcommerz_live: v.live === "on" }));
        await saved();
    });
    return (_jsxs(Service, { title: t("service_pay"), on: state.payment !== "off", children: [_jsxs("p", { children: [t("service_pay_now"), ": ", _jsx("strong", { children: t(`service_pay_${state.payment}`) })] }), _jsxs("ol", { className: "steps", children: [_jsxs("li", { children: [t("service_pay_1"), " ", _jsx("a", { href: "https://developer.sslcommerz.com/registration/", target: "_blank", rel: "noreferrer", children: t("service_open_pay") })] }), _jsx("li", { children: t("service_pay_2") })] }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("service_pay_id"), name: "store", defaultValue: state.store_id ?? "", autoComplete: "off", required: true, error: errors.store }), _jsx(Field, { label: t("service_pay_password"), name: "password", type: "password", autoComplete: "off", required: true, error: errors.password }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", name: "live", defaultChecked: state.payment === "live" }), " ", t("service_pay_real")] }), _jsx(Problem, { error: error }), result && _jsx("p", { className: "notice", role: "status", children: result.payment_problem ? `${t("service_pay_kept")} ${errorText(new ApiError(503, result.payment_problem))}` : t("service_pay_ok") }), _jsx("button", { className: "btn primary", disabled: busy, children: t("service_save") })] })] }));
}
