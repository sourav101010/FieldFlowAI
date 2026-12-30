import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api, CATEGORIES } from "../api";
import { useAuth } from "../auth";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PhotoPicker } from "../photos";
import { categoryKey, Field, localInput, PageHead, Problem, toNumber } from "../ui";
/** Owners add a job here; customers use the same form to request one. */
export function NewJob() {
    const { t, num } = useI18n();
    const { user } = useAuth();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [photos, setPhotos] = useState([]);
    const [place, setPlace] = useState(savedLocation.get);
    const [address, setAddress] = useState(params.get("address") ?? "");
    const [badBudget, setBadBudget] = useState(false);
    const [badTime, setBadTime] = useState(false);
    const categoryNote = useId();
    const isCustomer = user.role === "customer";
    // An owner's request link names their business; without it every technician sees the request.
    const business = isCustomer && /^\d{1,9}$/.test(params.get("business") ?? "") ? Number(params.get("business")) : undefined;
    const { formProps, errors, error, busy } = useForm(async (v) => {
        const budget = isCustomer ? toNumber(v.budget) : undefined;
        const ok = budget === undefined || (budget > 0 && budget <= 99_999_999.99);
        setBadBudget(!ok);
        const when = isCustomer ? new Date(v.when) : undefined;
        const late = when !== undefined && !(when.getTime() > Date.now());
        setBadTime(late);
        if (!ok || late)
            return;
        const job = await api.createJob({
            title: v.title,
            description: v.description,
            category: v.category,
            budget_bdt: budget,
            scheduled_at: when?.toISOString(),
            address: v.address || undefined,
            location_id: place?.id,
            business_id: business,
            customer_email: v.customer_email?.toLowerCase() || undefined,
        });
        // The job exists now, so a failed photo must not make the person post it twice.
        let photosFailed = false;
        for (const p of photos)
            await api.addPhoto(job.id, p).catch(() => { photosFailed = true; });
        navigate(`/jobs/${job.id}`, { replace: true, state: { photosFailed } });
    });
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t(isCustomer ? "request_job" : "new_job") }), _jsxs("form", { ...formProps, className: "panel narrow", children: [business !== undefined && (_jsxs("div", { className: "notice", children: [_jsx("p", { children: t("only_business", { id: num(business) }) }), _jsx("div", { children: _jsx("button", { type: "button", className: "btn small", onClick: () => setParams({}, { replace: true }), children: t("ask_everyone") }) })] })), _jsxs("fieldset", { className: "chips", "aria-describedby": errors.category && categoryNote, children: [_jsx("legend", { children: t("category") }), CATEGORIES.map((c) => (_jsxs("label", { children: [_jsx("input", { type: "radio", name: "category", value: c, defaultChecked: params.get("category") === c, required: true }), t(categoryKey(c))] }, c))), errors.category && _jsx("p", { id: categoryNote, className: "field-error", children: errors.category })] }), _jsx(Field, { label: t("job_title"), name: "title", defaultValue: params.get("title") ?? "", required: true, minLength: 3, maxLength: 200, hint: t("job_title_hint"), error: errors.title }), _jsx(Field, { multiline: true, label: t("description"), name: "description", required: true, error: errors.description }), _jsx(PhotoPicker, { photos: photos, change: setPhotos }), isCustomer && (_jsx(Field, { label: t("budget"), name: "budget", inputMode: "decimal", required: true, autoComplete: "off", hint: t("budget_hint"), error: errors.budget ?? (badBudget ? t("bad_price") : undefined) })), isCustomer && (_jsx(Field, { label: t("job_when"), name: "when", type: "datetime-local", required: true, min: localInput(new Date()), hint: t("job_when_hint"), error: errors.when ?? (badTime ? t("bad_time") : undefined) })), _jsxs("div", { className: "field", children: [_jsx("strong", { children: t("location") }), _jsx(LocationPicker, { value: place, empty: t("location_none"), onClear: () => setPlace(null), onPick: (l) => { setPlace(l); savedLocation.set(l); } })] }), _jsxs("div", { className: "with-map", children: [_jsx(Field, { label: t("address_optional"), name: "address", value: address, onChange: (e) => setAddress(e.target.value), maxLength: 255, autoComplete: isCustomer ? "street-address" : "off" }), _jsx(MapButton, { onPick: (a, l) => { setAddress(a); setPlace(l); savedLocation.set(l); } })] }), !isCustomer && (_jsx(Field, { label: t("customer_email_optional"), name: "customer_email", type: "email", autoComplete: "off", hint: t("customer_email_hint"), error: errors.customer_email })), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary", disabled: busy, children: t(isCustomer ? "send_request" : "save_job") })] })] }));
}
