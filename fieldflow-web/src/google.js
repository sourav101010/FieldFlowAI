import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { BACK } from "./BackendOff";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { Problem } from "./ui";
const SCRIPT = "https://accounts.google.com/gsi/client";
/** The email inside Google's token, only to show it. The backend does the real check. */
export function emailIn(credential) {
    try {
        const part = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(atob(part)).email ?? "";
    }
    catch {
        return "";
    }
}
/** Google's own button. `onCredential` receives the ID token for the backend to check. While Google sign-in is off,
 * the same button says how to turn it on; a public site without it shows none. */
export function GoogleButton({ onCredential }) {
    const { t, lang } = useI18n();
    const box = useRef(null);
    const { error, run } = useAction();
    const [config, setConfig] = useState();
    const [told, setTold] = useState(false);
    const [failed, setFailed] = useState(false);
    const clientId = config?.client_id;
    const latest = useRef(onCredential);
    latest.current = onCredential; // Google keeps the first callback, so read the newest form values through this
    useEffect(() => {
        const load = () => { api.googleConfig().then(setConfig).catch(() => { }); };
        load();
        window.addEventListener(BACK, load);
        return () => window.removeEventListener(BACK, load);
    }, []);
    useEffect(() => {
        if (!clientId)
            return;
        const draw = () => {
            const google = window.google;
            if (!google || !box.current)
                return;
            google.accounts.id.initialize({ client_id: clientId, callback: (r) => run(() => latest.current(r.credential)) });
            google.accounts.id.renderButton(box.current, { theme: "filled_black", size: "large", shape: "rectangular", text: "continue_with", width: Math.min(box.current.clientWidth, 400), locale: lang });
        };
        if (window.google)
            return draw();
        let script = document.querySelector(`script[src="${SCRIPT}"]`);
        if (!script) {
            script = Object.assign(document.createElement("script"), { src: SCRIPT, async: true });
            document.head.append(script);
        }
        const fail = () => { setFailed(true); script.remove(); }; // removed, so the next visit tries again
        script.addEventListener("load", draw);
        script.addEventListener("error", fail);
        return () => { script.removeEventListener("load", draw); script.removeEventListener("error", fail); };
    }, [lang, clientId]);
    if (!clientId && !config?.setup)
        return null;
    if (!clientId)
        return (_jsxs("div", { className: "google", children: [_jsxs("button", { type: "button", className: "btn google-off", onClick: () => setTold(true), children: [_jsx(GoogleMark, {}), t("google_continue")] }), told && _jsx("div", { className: "notice", role: "status", children: _jsx("p", { children: t("google_off") }) }), _jsx("p", { className: "or", children: t("or") })] }));
    return (_jsxs("div", { className: "google", children: [_jsx("div", { ref: box, className: "google-box" }), failed && _jsx("p", { className: "notice", children: t("google_not_loaded") }), _jsx(Problem, { error: error }), _jsx("p", { className: "or", children: t("or") })] }));
}
const GoogleMark = () => (_jsxs("svg", { viewBox: "0 0 48 48", width: "20", height: "20", "aria-hidden": "true", children: [_jsx("path", { fill: "#EA4335", d: "M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" }), _jsx("path", { fill: "#4285F4", d: "M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z" }), _jsx("path", { fill: "#FBBC05", d: "M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z" }), _jsx("path", { fill: "#34A853", d: "M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-5 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" })] }));
