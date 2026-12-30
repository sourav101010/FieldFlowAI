import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { api, ApiError, CATEGORIES } from "../api";
import { ACCOUNTS, signUpAs } from "../accounts";
import { LanguageButton } from "../App";
import { useAuth } from "../auth";
import { emailIn, GoogleButton } from "../google";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Icon } from "../icons";
import { ACCOUNT_ICONS } from "../signup";
import { ConfirmButton, Field, Loaded, PhoneField, Problem, categoryKey, useTitle } from "../ui";
import { PhoneForm } from "./Profile";
function Gate({ title, children }) {
    const { t } = useI18n();
    useTitle(title);
    return (_jsxs("div", { className: "gate", children: [_jsxs("div", { className: "gate-side", children: [_jsx(Link, { to: "/", className: "brand", children: "FieldFlow" }), _jsx("p", { children: t("tagline") })] }), _jsxs("main", { className: "gate-main", children: [_jsx(LanguageButton, {}), _jsxs("div", { className: "gate-form", children: [_jsx("h1", { children: title }), children] })] })] }));
}
export function SignIn() {
    const { t } = useI18n();
    const { signIn, signInWithGoogle, expired } = useAuth();
    const { search } = useLocation();
    const navigate = useNavigate();
    const params = new URLSearchParams(search);
    const customer = params.get("as") === "customer"; // came from a kind of work on the front page
    const work = CATEGORIES.find((c) => c === new URLSearchParams(params.get("next")?.split("?")[1]).get("category"));
    const { formProps, errors, error, busy } = useForm((v) => signIn(v.email, v.password));
    return (_jsxs(Gate, { title: t(customer ? "sign_in_customer" : "sign_in"), children: [customer && _jsxs("p", { className: "chosen", children: [_jsx(Icon, { name: ACCOUNT_ICONS.customer, size: 26 }), _jsxs("span", { children: [_jsx("strong", { children: work ? t(categoryKey(work)) : t("as_customer") }), _jsx("small", { children: t("sign_in_customer_t") })] })] }), expired && _jsx("p", { className: "notice", children: t("session_ended") }), _jsx(GoogleButton, { onCredential: (c) => signInWithGoogle(c).catch((e) => {
                    // Google knows them but FieldFlow doesn't yet: ask who they are and create the account.
                    if (e instanceof ApiError && e.status === 404)
                        navigate(`/register${search}`, { state: { google: c } });
                    else
                        throw e;
                }) }), _jsxs("form", { ...formProps, children: [_jsx(Field, { label: t("email"), name: "email", type: "email", autoComplete: "username", required: true, error: errors.email }), _jsx(Field, { label: t("password"), name: "password", type: "password", autoComplete: "current-password", required: true, error: errors.password }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary wide", disabled: busy, children: t("sign_in") })] }), _jsxs("p", { children: [t("no_account"), " ", _jsx(Link, { to: `/register${search}`, children: t("create_account") })] }), _jsxs("p", { children: [t("have_code"), " ", _jsx(Link, { to: "/join", children: t("join_team") })] })] }));
}
/** Only for someone who comes here without having said who they are, such as from the sign-in page. */
function ChooseAccount({ google }) {
    const { t } = useI18n();
    const { search } = useLocation();
    const linkTo = (a) => { const q = new URLSearchParams(search); q.set("as", a); return `/register?${q}`; };
    return (_jsxs(Gate, { title: t("sign_up"), children: [google && _jsx("p", { children: t("google_finish_as", { email: emailIn(google) }) }), _jsx("p", { children: t("i_am") }), _jsx("ul", { className: "choose", children: ACCOUNTS.map((a) => (_jsx("li", { children: _jsxs(Link, { to: linkTo(a), state: google ? { google } : undefined, children: [_jsxs("span", { children: [_jsx("strong", { children: t(`as_${a}`) }), _jsx("small", { children: t(`as_${a}_t`) })] }), _jsx(Icon, { name: ACCOUNT_ICONS[a], size: 26 })] }) }, a))) }), _jsxs("p", { children: [t("have_account"), " ", _jsx(Link, { to: `/sign-in${search}`, children: t("sign_in") })] })] }));
}
/** The kind of account was chosen with the click that led here, so it is not asked again. */
export function Register() {
    const { t, num, lang } = useI18n();
    const { signIn, signInWithGoogle } = useAuth();
    const { search, state } = useLocation();
    const [google, setGoogle] = useState(state?.google); // signed in at Google, no account here yet
    const asked = new URLSearchParams(search).get("as");
    const as = ACCOUNTS.find((a) => a === asked);
    const { role, is_team } = signUpAs(as ?? "customer");
    const { formProps, errors, error, busy } = useForm(async (v) => {
        if (google) {
            return signInWithGoogle(google, { role, is_team, phone: v.phone, business_name: role === "owner" ? v.business_name : undefined })
                .catch((e) => { if (e instanceof ApiError && e.status === 401)
                setGoogle(undefined); throw e; }); // Google's token lasts an hour
        }
        const email = v.email.toLowerCase();
        await api.register({
            email,
            full_name: v.full_name,
            password: v.password,
            phone: v.phone,
            role,
            is_team,
            business_name: role === "owner" ? v.business_name : undefined,
        });
        await signIn(email, v.password, lang);
    });
    if (!as)
        return _jsx(ChooseAccount, { google: google });
    return (_jsxs(Gate, { title: t(google ? "google_finish" : "create_account"), children: [_jsxs("p", { className: "chosen", children: [_jsx(Icon, { name: ACCOUNT_ICONS[as], size: 26 }), _jsxs("span", { children: [_jsx("strong", { children: t(`as_${as}`) }), _jsx("small", { children: t(`as_${as}_t`) })] })] }), google ? _jsx("p", { children: t("google_finish_as", { email: emailIn(google) }) })
                // Someone who already has an account is simply signed in; a new person finishes this page.
                : _jsx(GoogleButton, { onCredential: (c) => signInWithGoogle(c).catch((e) => { if (e instanceof ApiError && e.status === 404)
                        setGoogle(c);
                    else
                        throw e; }) }), _jsxs("form", { ...formProps, children: [role === "technician" && _jsxs("p", { className: "quiet", children: [t("technician_note"), " ", _jsx(Link, { to: "/join", children: t("have_code") })] }), role === "owner" && _jsx("p", { className: "quiet", children: t("free_first", { plan: t(is_team ? "plan_team" : "plan_business"), n: num(is_team ? 5 : 10) }) }), role === "owner" && (_jsx(Field, { label: t(is_team ? "team_name" : "business_name"), name: "business_name", required: true, minLength: 2, maxLength: 120, autoComplete: "organization", error: errors.business_name })), !google && _jsxs(_Fragment, { children: [_jsx(Field, { label: t("full_name"), name: "full_name", required: true, minLength: 2, maxLength: 120, autoComplete: "name", error: errors.full_name }), _jsx(Field, { label: t("email"), name: "email", type: "email", required: true, autoComplete: "username", error: errors.email })] }), _jsx(PhoneField, { error: errors.phone }), !google && _jsx(Field, { label: t("password"), name: "password", type: "password", required: true, minLength: 8, maxLength: 72, autoComplete: "new-password", hint: t("password_hint"), error: errors.password }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary wide", disabled: busy, children: t("create_account") })] }), google && _jsx("button", { type: "button", className: "link", onClick: () => setGoogle(undefined), children: t("google_other") }), _jsxs("p", { children: [t("have_account"), " ", _jsx(Link, { to: `/sign-in${search}`, children: t("sign_in") })] })] }));
}
export function Join() {
    const { t } = useI18n();
    const { user, signOut, refresh } = useAuth();
    const navigate = useNavigate();
    // In a link the code sits after "#", which browsers never send to a server or its logs. It can also be typed.
    const inviteToken = new URLSearchParams(useLocation().hash.slice(1)).get("token");
    const code = useForm(async (v) => {
        const typed = v.code.includes("token=") ? new URLSearchParams(v.code.split("#")[1]).get("token") ?? v.code : v.code;
        navigate({ pathname: "/join", hash: `token=${encodeURIComponent(typed)}` });
    });
    if (inviteToken && user?.is_solo) {
        return (_jsxs(Gate, { title: t("join_team"), children: [_jsx("p", { children: t("join_as", { email: user.email }) }), _jsx(ConfirmButton, { className: "btn primary wide", label: t("join_team"), note: t("join_closes_bids"), onConfirm: async () => { await api.joinCompany(inviteToken); await refresh(); navigate("/"); } }), _jsx(Link, { to: "/", children: t("cancel") })] }));
    }
    return (_jsxs(Gate, { title: t("join_team"), children: [!inviteToken ? (_jsxs("form", { ...code.formProps, children: [_jsx(Field, { label: t("code_label"), name: "code", required: true, autoComplete: "off", placeholder: "ABCDE-23456", error: code.errors.code }), _jsx("button", { className: "btn primary wide", children: t("continue_") })] })) : (_jsx(ChoosePassword, { token: inviteToken }, inviteToken)), _jsxs("p", { children: [t("join_have_account"), " ", _jsx(Link, { to: "/sign-in", state: { invite: inviteToken }, onClick: signOut, children: t("sign_in") })] })] }));
}
/** Behind the link in the email. The owner has already given the name and the phone number. */
function ChoosePassword({ token }) {
    const { t, lang } = useI18n();
    const { signIn, signOut } = useAuth();
    const navigate = useNavigate();
    const invite = useLoad(() => api.inviteDetails(token), [token]);
    const { formProps, errors, error, busy } = useForm(async (v) => {
        const { email } = await api.acceptInvite({ token, password: v.password, full_name: v.full_name, phone: v.phone });
        signOut(); // the owner may have opened the link while signed in
        await signIn(email, v.password, lang);
        navigate("/", { replace: true });
    });
    return (_jsx(Loaded, { from: invite, children: (i) => (_jsxs(_Fragment, { children: [_jsx("p", { children: t("join_hello", { company: i.business_name, email: i.email }) }), i.has_account ? _jsx("p", { className: "notice", children: t("join_sign_in_first", { email: i.email }) }) : (_jsxs("form", { ...formProps, children: [!i.full_name && _jsx(Field, { label: t("full_name"), name: "full_name", required: true, minLength: 2, maxLength: 120, autoComplete: "name", error: errors.full_name }), _jsx(PhoneField, { defaultValue: i.phone ?? "", error: errors.phone }), _jsx(Field, { label: t("choose_password"), name: "password", type: "password", required: true, minLength: 8, maxLength: 72, autoComplete: "new-password", hint: t("password_hint"), error: errors.password }), _jsx(Problem, { error: error }), _jsx("button", { className: "btn primary wide", disabled: busy, children: t("join_team") })] }))] })) }));
}
/** Accounts from before phone numbers were required, and new Google ones, stop here once. */
export function AddPhone() {
    const { t } = useI18n();
    const { signOut } = useAuth();
    return (_jsxs(Gate, { title: t("phone_needed"), children: [_jsx("p", { children: t("phone_needed_t") }), _jsx(PhoneForm, {}), _jsx("button", { type: "button", className: "link", onClick: signOut, children: t("sign_out") })] }));
}
