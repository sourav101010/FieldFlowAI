import { createElement as _createElement } from "react";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { api, GENDERS } from "../api";
import { useAuth } from "../auth";
import { Avatar } from "../avatar";
import { useAction, useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { AddButton, Gallery, square } from "../photos";
import { categoryKey, ConfirmButton, Field, Loaded, PageHead, PhoneField, Problem, Record, Stars } from "../ui";
const MAX_PHOTOS = 10;
/** What customers see before choosing a technician. */
export function TechnicianProfile() {
    const id = Number(useParams().id);
    const { t, num, date } = useI18n();
    const profile = useLoad(() => api.profile(id), [id]);
    return (_jsx(Loaded, { from: profile, children: (p) => (_jsxs(_Fragment, { children: [_jsxs("div", { className: "head-avatar", children: [_jsx(Avatar, { name: p.full_name, picture: p.picture_id, size: 84 }), _jsx(PageHead, { title: p.full_name })] }), _jsxs("div", { className: "split", children: [_jsxs("div", { children: [_jsxs("section", { className: "panel", children: [_jsx("p", { children: _jsx(Record, { of: p }) }), _jsxs("dl", { children: [_jsx("dt", { children: t("age") }), _jsx("dd", { children: p.age === null ? t("not_given") : t("age_years", { n: num(p.age) }) }), _jsx("dt", { children: t("gender") }), _jsx("dd", { children: p.gender ? t(`gender_${p.gender}`) : t("not_given") }), _jsx("dt", { children: t("service_area") }), _jsx("dd", { children: p.service_area ?? t("not_given") }), _jsx("dt", { children: t("business_name") }), _jsx("dd", { children: p.business_name ?? "–" })] })] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("certificates") }), p.photos.length ? _jsx(Gallery, { base: `/technicians/${p.id}/photos`, photos: p.photos }) : _jsx("p", { className: "quiet", children: t("no_certificates") })] })] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("reviews") }), p.reviews.length === 0 ? _jsx("p", { className: "quiet", children: t("no_ratings") }) : (_jsx("ul", { className: "plain", children: p.reviews.map((r, i) => (_jsx("li", { children: _jsxs("span", { children: [_jsx(Stars, { value: r.stars }), r.comment && _jsx("p", { className: "prose", children: r.comment }), _jsxs("small", { children: [t(categoryKey(r.category)), " \u00B7 ", date(r.created_at)] })] }) }, i))) }))] })] })] })) }));
}
export function MyProfile() {
    const { user } = useAuth();
    return user.role === "owner" && !user.works_as_technician ? _jsx(Navigate, { to: "/team", replace: true }) : _jsx(ProfilePage, {});
}
function ProfilePage() {
    const { t } = useI18n();
    const { user, refresh } = useAuth();
    const profile = useLoad(() => api.myProfile(), []);
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("my_profile"), children: _jsx(Link, { className: "btn", to: `/technicians/${user.id}`, children: t("view_as_customer") }) }), _jsx(Loaded, { from: profile, children: (p) => (_jsxs("div", { className: "split", children: [_jsxs("div", { children: [_jsx(PictureForm, {}), _jsx(Details, { profile: p, reload: profile.reload })] }), _jsxs("div", { children: [_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("rating") }), _jsx("p", { children: _jsx(Record, { of: p }) })] }), _jsx(Certificates, { profile: p, reload: profile.reload }), _jsx(ChangePassword, {}), user.is_solo && _jsx("p", { children: _jsx(Link, { to: "/join", children: t("have_code") }) }), p.business_name && user.role === "technician" && (_jsxs("section", { className: "panel", children: [_jsxs("h2", { children: [t("your_company"), ": ", p.business_name] }), _jsx(ConfirmButton, { label: t("leave_company"), note: t("leave_note"), onConfirm: async () => { await api.leaveCompany(); await Promise.all([refresh(), profile.reload()]); } })] }))] })] })) })] }));
}
function Details({ profile, reload }) {
    const { t } = useI18n();
    const { refresh } = useAuth();
    const [gender, setGender] = useState(profile.gender ?? "");
    const [saved, setSaved] = useState(false);
    const genderId = useId();
    const { formProps, errors, error, busy } = useForm(async (v) => {
        await api.saveProfile({
            full_name: v.full_name,
            date_of_birth: v.date_of_birth || undefined,
            gender: gender || undefined,
            service_area: v.service_area || undefined,
        });
        setSaved(true);
        await Promise.all([reload(), refresh()]); // the name also shows in the top bar
    });
    return (_jsxs("section", { className: "panel", children: [_jsx("p", { className: "quiet", children: t("profile_intro") }), _jsxs("form", { ...formProps, onChange: () => setSaved(false), children: [_jsx(Field, { label: t("full_name"), name: "full_name", required: true, minLength: 2, maxLength: 120, autoComplete: "name", defaultValue: profile.full_name, error: errors.full_name }), _jsx(Field, { label: t("date_of_birth"), name: "date_of_birth", type: "date", autoComplete: "bday", defaultValue: profile.date_of_birth ?? "", hint: t("date_of_birth_hint") }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: genderId, children: t("gender") }), _jsxs("select", { id: genderId, value: gender, onChange: (e) => setGender(e.target.value), children: [_jsx("option", { value: "", children: t("not_given") }), GENDERS.map((g) => _jsx("option", { value: g, children: t(`gender_${g}`) }, g))] })] }), _jsx(Field, { label: t("service_area"), name: "service_area", maxLength: 200, defaultValue: profile.service_area ?? "", hint: t("service_area_hint") }), saved && _jsx("p", { className: "notice", role: "status", children: t("profile_saved") }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary", disabled: busy, children: t("save_profile") })] })] }));
}
function Certificates({ profile, reload }) {
    const { t } = useI18n();
    const [caption, setCaption] = useState("");
    const { busy, error, run } = useAction();
    const add = (photos) => run(async () => {
        try {
            for (const p of photos)
                await api.addProfilePhoto(p, caption.trim());
            setCaption("");
        }
        finally {
            await reload();
        }
    });
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("certificates") }), profile.photos.length === 0 ? _jsx("p", { className: "quiet", children: t("no_certificates") }) : (_jsx(Gallery, { base: `/technicians/${profile.id}/photos`, photos: profile.photos, remove: (id) => api.removeProfilePhoto(id).finally(reload) })), _jsx(Field, { label: t("caption"), hint: t("caption_hint"), maxLength: 120, value: caption, onChange: (e) => setCaption(e.target.value) }), _jsx("div", { children: _jsx(AddButton, { room: MAX_PHOTOS - profile.photos.length, disabled: busy, onAdd: add }) }), _jsx(Problem, { error: error })] }));
}
/** For everyone: the number others call, and the password. */
export function MyAccount() {
    const { t } = useI18n();
    const { user } = useAuth();
    return (_jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("my_account") }), _jsxs("div", { className: "account", children: [_jsxs("section", { className: "panel", children: [_jsx("p", { children: _jsx("strong", { children: user.full_name }) }), _jsx("p", { className: "quiet", children: user.email })] }), _jsx(PictureForm, {}), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("phone") }), _jsx(PhoneForm, {})] }), _jsx(ChangePassword, {})] })] }));
}
/** For everyone. Others see the picture next to the name. */
function PictureForm() {
    const { t } = useI18n();
    const { user, refresh } = useAuth();
    const [unreadable, setUnreadable] = useState(false);
    const input = useRef(null);
    const { busy, error, run } = useAction();
    async function pick(file) {
        setUnreadable(false);
        const photo = await square(file).catch(() => null);
        if (!photo)
            return setUnreadable(true);
        await run(async () => { await api.setPicture(photo); await refresh(); });
    }
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("picture") }), _jsxs("div", { className: "picture-form", children: [_jsx(Avatar, { name: user.full_name, picture: user.picture_id, size: 104 }), _jsxs("div", { children: [_jsx("p", { className: "quiet", children: t("picture_note") }), _jsx("input", { ref: input, type: "file", accept: "image/*", hidden: true, "aria-label": t("picture"), onChange: (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file)
                                    pick(file); } }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn primary", disabled: busy, onClick: () => input.current.click(), children: t(user.picture_id ? "picture_change" : "picture_add") }), user.picture_id && _jsx(ConfirmButton, { className: "btn", label: t("picture_remove"), onConfirm: async () => { await api.removePicture(); await refresh(); } })] }), unreadable && _jsx("p", { className: "problem", role: "alert", children: t("photo_unreadable") }), _jsx(Problem, { error: error })] })] })] }));
}
export function PhoneForm() {
    const { t } = useI18n();
    const { user, refresh } = useAuth();
    const [saved, setSaved] = useState(false);
    const { formProps, errors, error, busy } = useForm(async (v) => {
        setSaved(false);
        await api.setPhone(v.phone);
        setSaved(true);
        await refresh();
    });
    return (_jsxs("form", { ...formProps, children: [_jsx(PhoneField, { defaultValue: user.phone ?? "", error: errors.phone }, user.phone), saved && _jsx("p", { className: "notice", role: "status", children: t("phone_saved") }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary", disabled: busy, children: t("save_phone") })] }));
}
function ChangePassword() {
    const { t } = useI18n();
    const [saved, setSaved] = useState(0);
    const { formProps, errors, error, busy } = useForm(async (v) => {
        await api.changePassword(v.current, v.next);
        setSaved((n) => n + 1);
    });
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("change_password") }), _createElement("form", { ...formProps, key: saved },
                _jsx(Field, { label: t("current_password"), name: "current", type: "password", required: true, autoComplete: "current-password", error: errors.current }),
                _jsx(Field, { label: t("new_password"), name: "next", type: "password", required: true, minLength: 8, maxLength: 72, autoComplete: "new-password", hint: t("password_hint"), error: errors.next }),
                saved > 0 && _jsx("p", { className: "notice", role: "status", children: t("password_changed") }),
                _jsx(Problem, { error: error }),
                _jsx("button", { className: "btn", disabled: busy, children: t("change_password") }))] }));
}
