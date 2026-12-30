import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ACCOUNTS } from "./accounts";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
export const ACCOUNT_ICONS = { customer: "person", solo: "tool", team: "team", business: "case" };
/** "Sign up" opens a short list: who is signing up? */
export function SignUpMenu() {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const button = useRef(null);
    useEffect(() => {
        if (!open)
            return;
        const away = (e) => { if (!box.current?.contains(e.target))
            setOpen(false); };
        const key = (e) => { if (e.key === "Escape") {
            setOpen(false);
            button.current?.focus();
        } };
        document.addEventListener("pointerdown", away);
        document.addEventListener("keydown", key);
        return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
    }, [open]);
    return (_jsxs("div", { className: "signup", ref: box, children: [_jsxs("button", { ref: button, type: "button", className: "nav-pill white", "aria-expanded": open, "aria-controls": "signup-list", onClick: () => setOpen(!open), children: [t("sign_up"), _jsx(Icon, { name: "down", size: 14 })] }), open && (_jsxs("ul", { id: "signup-list", children: [ACCOUNTS.map((a) => (_jsx("li", { children: _jsxs(Link, { to: `/register?as=${a}`, children: [_jsxs("span", { children: [_jsx("strong", { children: t(`as_${a}`) }), _jsx("small", { children: t(`as_${a}_t`) })] }), _jsx(Icon, { name: ACCOUNT_ICONS[a], size: 26 })] }) }, a))), _jsx("li", { className: "code", children: _jsx(Link, { to: "/join", children: t("have_code") }) })] }))] }));
}
