import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { api } from "../api";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { Field, Problem, Stars } from "../ui";
/** Shown to the customer once the job is done. */
export function RateTechnician({ job, reload }) {
    const { t, num } = useI18n();
    const [editing, setEditing] = useState(!job.rating);
    const [stars, setStars] = useState(job.rating?.stars ?? 0);
    const { formProps, errors, error, busy } = useForm(async (v) => {
        await api.rate(job.id, Number(v.stars), v.comment || undefined);
        await reload();
        setEditing(false);
    });
    if (!editing && job.rating) {
        return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("your_rating") }), _jsx("p", { children: _jsx(Stars, { value: job.rating.stars }) }), job.rating.comment && _jsx("p", { className: "prose", children: job.rating.comment }), _jsx("p", { className: "notice", role: "status", children: t("rating_saved") }), _jsx("div", { children: _jsx("button", { type: "button", className: "btn small", onClick: () => setEditing(true), children: t("change_rating") }) })] }));
    }
    return (_jsx("section", { className: "panel attention", children: _jsxs("form", { ...formProps, children: [_jsxs("fieldset", { className: "star-input", children: [_jsx("legend", { children: t("rate_technician", { name: job.technician_name ?? "" }) }), [1, 2, 3, 4, 5].map((n) => (_jsxs("label", { className: n <= stars ? "on" : "", children: [_jsx("input", { type: "radio", name: "stars", value: n, required: true, checked: stars === n, onChange: () => setStars(n), "aria-label": n === 1 ? t("stars_one") : t("stars_n", { n: num(n) }) }), _jsx("span", { "aria-hidden": "true", children: "\u2605" })] }, n))), errors.stars && _jsx("p", { className: "field-error", children: errors.stars })] }), _jsx(Field, { multiline: true, label: t("rating_comment"), name: "comment", rows: 3, maxLength: 1000, defaultValue: job.rating?.comment ?? "" }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary", disabled: busy, children: t("send_rating") })] }) }));
}
