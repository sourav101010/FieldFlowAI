import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { backendAnswers, DOWN } from "./api";
import { NEWS } from "./hooks";
import { useI18n } from "./i18n";
/** Sent when the backend answers again. */
export const BACK = "fieldflow-back";
/** One clear line while the backend is off. It asks every few seconds and goes away by itself. */
export function BackendOff() {
    const { t } = useI18n();
    const [off, setOff] = useState(false);
    useEffect(() => {
        const down = () => setOff(true);
        window.addEventListener(DOWN, down);
        backendAnswers().then((ok) => { if (!ok)
            setOff(true); });
        return () => window.removeEventListener(DOWN, down);
    }, []);
    useEffect(() => {
        if (!off)
            return;
        const timer = setInterval(async () => {
            if (!await backendAnswers())
                return;
            setOff(false);
            window.dispatchEvent(new Event(BACK));
            window.dispatchEvent(new Event(NEWS)); // lists on the page load again
        }, 3000);
        return () => clearInterval(timer);
    }, [off]);
    // An open window (the map) covers the page, so the line goes inside it.
    return off ? createPortal(_jsx("p", { className: "backend-off", role: "alert", children: t("backend_off") }), document.querySelector("dialog[open]") ?? document.body) : null;
}
