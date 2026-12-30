import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { Problem } from "./ui";
/** Shows the chosen place with "Change" next to it, which opens a search through all of Bangladesh. */
export function LocationPicker({ value, onPick, onClear, empty }) {
    const { t, lang } = useI18n();
    const [open, setOpen] = useState(false);
    return (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "location", "aria-haspopup": "dialog", onClick: () => setOpen(true), children: [_jsx(Icon, { name: "pin", size: 16 }), _jsx("span", { children: value?.[lang] ?? empty }), _jsx("u", { children: t("change_location") })] }), open && createPortal(_jsx(Search, { value: value, empty: empty, close: () => setOpen(false), onPick: (l) => { setOpen(false); onPick(l); }, onClear: onClear && (() => { setOpen(false); onClear(); }) }), document.body)] }));
}
function Search({ value, empty, close, onPick, onClear }) {
    const { t, lang } = useI18n();
    const box = useRef(null);
    const title = useId();
    const [text, setText] = useState("");
    const [found, setFound] = useState();
    const [error, setError] = useState(null);
    const [again, setAgain] = useState(0);
    const q = text.trim();
    useEffect(() => { box.current?.showModal(); }, []);
    useEffect(() => {
        let old = false;
        const timer = setTimeout(() => {
            api.locations(q).then((list) => { if (!old) {
                setFound({ q, list });
                setError(null);
            } }, (e) => { if (!old)
                setError(e); });
        }, q ? 150 : 0);
        return () => { old = true; clearTimeout(timer); };
    }, [q, again]);
    return (_jsxs("dialog", { ref: box, className: "location-box", "aria-labelledby": title, onClose: close, onClick: (e) => { if (e.target === box.current)
            close(); }, children: [_jsxs("header", { children: [_jsx("h2", { id: title, children: t("choose_location") }), _jsx("button", { type: "button", className: "round", "aria-label": t("close"), onClick: close, children: "\u00D7" })] }), _jsxs("label", { className: "location-search", children: [_jsx(Icon, { name: "pin" }), _jsx("input", { autoFocus: true, type: "search", maxLength: 80, autoComplete: "off", value: text, placeholder: t("location_search"), "aria-label": t("location_search"), onChange: (e) => setText(e.target.value), onKeyDown: (e) => { if (e.key === "Enter") {
                            e.preventDefault();
                            if (q && found?.q === q && found.list[0])
                                onPick(found.list[0]);
                        } } })] }), _jsx(Problem, { error: error, retry: () => setAgain((n) => n + 1) }), found && (_jsxs("ul", { children: [!found.q && onClear && _jsx("li", { children: _jsxs("button", { type: "button", "aria-current": !value, onClick: onClear, children: [_jsx(Icon, { name: "globe" }), _jsx("strong", { children: empty })] }) }), !found.q && _jsx("li", { className: "head", children: t("location_districts") }), found.list.map((l) => {
                        const [name, ...rest] = l[lang].split(", ");
                        return _jsx("li", { children: _jsxs("button", { type: "button", "aria-current": l.id === value?.id, onClick: () => onPick(l), children: [_jsx(Icon, { name: "pin" }), _jsxs("span", { children: [_jsx("strong", { children: name }), _jsx("small", { children: rest.join(", ") })] })] }) }, l.id);
                    })] })), _jsx("p", { role: "status", children: found && found.list.length === 0 ? t("location_empty") : "" })] }));
}
