import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { api, ApiError, CATEGORIES } from "../api";
import { ACCOUNTS, signUpAs, type Account } from "../accounts";
import { LanguageButton } from "../App";
import { useAuth } from "../auth";
import { emailIn, GoogleButton } from "../google";
import { useForm, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { Icon } from "../icons";
import { ACCOUNT_ICONS } from "../signup";
import { ConfirmButton, Field, Loaded, PhoneField, Problem, categoryKey, useTitle } from "../ui";
import { PhoneForm } from "./Profile";

function Gate({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  useTitle(title);
  return (
    <div className="gate">
      <div className="gate-side">
        <Link to="/" className="brand">FieldFlow</Link>
        <p>{t("tagline")}</p>
      </div>
      <main className="gate-main">
        <LanguageButton />
        <div className="gate-form">
          <h1>{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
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
  return (
    <Gate title={t(customer ? "sign_in_customer" : "sign_in")}>
      {customer && <p className="chosen"><Icon name={ACCOUNT_ICONS.customer} size={26} /><span><strong>{work ? t(categoryKey(work)) : t("as_customer")}</strong><small>{t("sign_in_customer_t")}</small></span></p>}
      {expired && <p className="notice">{t("session_ended")}</p>}
      <GoogleButton onCredential={(c) => signInWithGoogle(c).catch((e) => {
        // Google knows them but FieldFlow doesn't yet: ask who they are and create the account.
        if (e instanceof ApiError && e.status === 404) navigate(`/register${search}`, { state: { google: c } });
        else throw e;
      })} />
      <form {...formProps}>
        <Field label={t("email")} name="email" type="email" autoComplete="username" required
          error={errors.email} />
        <Field label={t("password")} name="password" type="password" autoComplete="current-password" required
          error={errors.password} />
        <Problem error={error} />
        <button className="btn primary wide" disabled={busy}>{t("sign_in")}</button>
      </form>
      <p>{t("no_account")} <Link to={`/register${search}`}>{t("create_account")}</Link></p>
      <p>{t("have_code")} <Link to="/join">{t("join_team")}</Link></p>
    </Gate>
  );
}

/** Only for someone who comes here without having said who they are, such as from the sign-in page. */
function ChooseAccount({ google }: { google?: string }) {
  const { t } = useI18n();
  const { search } = useLocation();
  const linkTo = (a: Account) => { const q = new URLSearchParams(search); q.set("as", a); return `/register?${q}`; };
  return (
    <Gate title={t("sign_up")}>
      {google && <p>{t("google_finish_as", { email: emailIn(google) })}</p>}
      <p>{t("i_am")}</p>
      <ul className="choose">
        {ACCOUNTS.map((a) => (
          <li key={a}><Link to={linkTo(a)} state={google ? { google } : undefined}>
            <span><strong>{t(`as_${a}`)}</strong><small>{t(`as_${a}_t`)}</small></span><Icon name={ACCOUNT_ICONS[a]} size={26} /></Link></li>
        ))}
      </ul>
      <p>{t("have_account")} <Link to={`/sign-in${search}`}>{t("sign_in")}</Link></p>
    </Gate>
  );
}

/** The kind of account was chosen with the click that led here, so it is not asked again. */
export function Register() {
  const { t, num, lang } = useI18n();
  const { signIn, signInWithGoogle } = useAuth();
  const { search, state } = useLocation();
  const [google, setGoogle] = useState<string | undefined>(state?.google); // signed in at Google, no account here yet
  const asked = new URLSearchParams(search).get("as");
  const as = ACCOUNTS.find((a) => a === asked);
  const { role, is_team } = signUpAs(as ?? "customer");
  const { formProps, errors, error, busy } = useForm(async (v) => {
    if (google) {
      return signInWithGoogle(google, { role, is_team, phone: v.phone, business_name: role === "owner" ? v.business_name : undefined })
        .catch((e) => { if (e instanceof ApiError && e.status === 401) setGoogle(undefined); throw e; }); // Google's token lasts an hour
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
  if (!as) return <ChooseAccount google={google} />;
  return (
    <Gate title={t(google ? "google_finish" : "create_account")}>
      <p className="chosen"><Icon name={ACCOUNT_ICONS[as]} size={26} /><span><strong>{t(`as_${as}`)}</strong><small>{t(`as_${as}_t`)}</small></span></p>
      {google ? <p>{t("google_finish_as", { email: emailIn(google) })}</p>
        // Someone who already has an account is simply signed in; a new person finishes this page.
        : <GoogleButton onCredential={(c) => signInWithGoogle(c).catch((e) => { if (e instanceof ApiError && e.status === 404) setGoogle(c); else throw e; })} />}
      <form {...formProps}>
        {role === "technician" && <p className="quiet">{t("technician_note")} <Link to="/join">{t("have_code")}</Link></p>}
        {role === "owner" && <p className="quiet">{t("free_first", { plan: t(is_team ? "plan_team" : "plan_business"), n: num(is_team ? 5 : 10) })}</p>}
        {role === "owner" && (
          <Field label={t(is_team ? "team_name" : "business_name")} name="business_name" required minLength={2} maxLength={120}
            autoComplete="organization" error={errors.business_name} />
        )}
        {!google && <>
        <Field label={t("full_name")} name="full_name" required minLength={2} maxLength={120} autoComplete="name"
          error={errors.full_name} />
        <Field label={t("email")} name="email" type="email" required autoComplete="username" error={errors.email} />
        </>}
        <PhoneField error={errors.phone} />
        {!google && <Field label={t("password")} name="password" type="password" required minLength={8} maxLength={72}
          autoComplete="new-password" hint={t("password_hint")} error={errors.password} />}
        <Problem error={error} />
        <button className="btn primary wide" disabled={busy}>{t("create_account")}</button>
      </form>
      {google && <button type="button" className="link" onClick={() => setGoogle(undefined)}>{t("google_other")}</button>}
      <p>{t("have_account")} <Link to={`/sign-in${search}`}>{t("sign_in")}</Link></p>
    </Gate>
  );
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
    return (
      <Gate title={t("join_team")}>
        <p>{t("join_as", { email: user.email })}</p>
        <ConfirmButton className="btn primary wide" label={t("join_team")} note={t("join_closes_bids")}
          onConfirm={async () => { await api.joinCompany(inviteToken); await refresh(); navigate("/"); }} />
        <Link to="/">{t("cancel")}</Link>
      </Gate>
    );
  }
  return (
    <Gate title={t("join_team")}>
      {!inviteToken ? (
        <form {...code.formProps}>
          <Field label={t("code_label")} name="code" required autoComplete="off" placeholder="ABCDE-23456" error={code.errors.code} />
          <button className="btn primary wide">{t("continue_")}</button>
        </form>
      ) : (
        <ChoosePassword key={inviteToken} token={inviteToken} />
      )}
      <p>{t("join_have_account")} <Link to="/sign-in" state={{ invite: inviteToken }} onClick={signOut}>{t("sign_in")}</Link></p>
    </Gate>
  );
}

/** Behind the link in the email. The owner has already given the name and the phone number. */
function ChoosePassword({ token }: { token: string }) {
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
  return (
    <Loaded from={invite}>
      {(i) => (
        <>
          <p>{t("join_hello", { company: i.business_name, email: i.email })}</p>
          {i.has_account ? <p className="notice">{t("join_sign_in_first", { email: i.email })}</p> : (
            <form {...formProps}>
              {!i.full_name && <Field label={t("full_name")} name="full_name" required minLength={2} maxLength={120} autoComplete="name" error={errors.full_name} />}
              <PhoneField defaultValue={i.phone ?? ""} error={errors.phone} />
              <Field label={t("choose_password")} name="password" type="password" required minLength={8} maxLength={72}
                autoComplete="new-password" hint={t("password_hint")} error={errors.password} />
              <Problem error={error} />
              <button className="btn primary wide" disabled={busy}>{t("join_team")}</button>
            </form>
          )}
        </>
      )}
    </Loaded>
  );
}

/** Accounts from before phone numbers were required, and new Google ones, stop here once. */
export function AddPhone() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  return (
    <Gate title={t("phone_needed")}>
      <p>{t("phone_needed_t")}</p>
      <PhoneForm />
      <button type="button" className="link" onClick={signOut}>{t("sign_out")}</button>
    </Gate>
  );
}
