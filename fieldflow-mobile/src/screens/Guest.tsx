import { Ionicons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ACCOUNTS, signUpAs, type Account } from "../accounts";
import { api, ApiError, type Category, type InviteDetails } from "../api";
import { useAuth } from "../auth";
import { useGo, type Params } from "../go";
import { emailIn, GoogleButton } from "../google";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { server } from "../server";
import { ServerForm } from "../ServerForm";
import { C } from "../theme";
import { Btn, categoryKey, ConfirmButton, EMAIL, FormField, H1, Hint, Link, Notice, Panel, PHONE, PhoneField, Row, Screen, Submit, T } from "../ui";
import { PhoneForm } from "./MyProfile";

export function LanguageButton({ light }: { light?: boolean }) {
  const { t } = useI18n();
  const { switchLanguage } = useAuth();
  return (
    <Pressable accessibilityRole="button" onPress={switchLanguage} hitSlop={6}
      style={{ minHeight: 38, justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: light ? "#777" : C.border, borderRadius: 8, marginHorizontal: 12 }}>
      <T size={15} color={light ? "#fff" : C.ink}>{t("switch_language")}</T>
    </Pressable>
  );
}

/** The backend address lives outside React, so a screen that shows it is drawn again once it is set. */
function useRedraw() {
  const [, set] = useState(0);
  return () => set((n) => n + 1);
}

function Gate({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  const go = useGo();
  return (
    <View style={{ flex: 1, backgroundColor: C.ground }}>
      <SafeAreaView edges={["top"]} style={{ padding: 16, gap: 8 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Row>
            {go.canBack() && <Pressable accessibilityRole="button" accessibilityLabel={t("previous")} hitSlop={10} onPress={go.back}><Ionicons name="arrow-back" size={24} color={C.ink} /></Pressable>}
            <T size={20} bold color="#fff">FieldFlow</T>
          </Row>
          <LanguageButton light />
        </Row>
      </SafeAreaView>
      <Screen>
        <H1>{title}</H1>
        {children}
      </Screen>
    </View>
  );
}

export function SignIn({ route }: { route: { params?: Params["SignIn"] } }) {
  const { t } = useI18n();
  const { signIn, signInWithGoogle, expired } = useAuth();
  const redraw = useRedraw();
  const go = useGo();
  const work = route.params?.customer, as = work ? "customer" as const : undefined;
  const form = useForm({ email: { required: true, email: true }, password: { required: true, password: true } },
    (v) => signIn(v.email, v.password));
  return (
    <Gate title={t(work ? "sign_in_customer" : "sign_in")}>
      {work && <Panel><View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Ionicons name={ACCOUNT_ICONS.customer} size={26} color={C.ink} />
        <View style={{ flex: 1 }}><T size={18} semi>{t(categoryKey(work as Category))}</T><Hint>{t("sign_in_customer_t")}</Hint></View>
      </View></Panel>}
      {expired && <Notice>{t("session_ended")}</Notice>}
      {!server.get() && <Panel attention><T>{t("server_help")}</T><ServerForm done={redraw} /></Panel>}
      <Panel>
        <FormField form={form} name="email" label={t("email")} {...EMAIL} autoComplete="username" />
        <FormField form={form} name="password" label={t("password")} secureTextEntry autoCapitalize="none" autoComplete="current-password" onSubmitEditing={form.send} />
        <Submit form={form} label={t("sign_in")} />
      </Panel>
      <GoogleButton server={server.get()} onCredential={(c) => signInWithGoogle(c).catch((e) => {
        // Google knows them but FieldFlow doesn't yet: ask who they are and create the account.
        if (e instanceof ApiError && e.status === 404) go.to("Register", { google: c, as });
        else throw e;
      })} />
      <Btn label={t("create_account")} onPress={() => go.to("Register", as && { as })} />
      <View style={{ gap: 4 }}>
        <Hint>{t("have_invite")}</Hint>
        <Link onPress={() => go.to("Join")}>{t("join_team")}</Link>
      </View>
      <Pressable accessibilityRole="button" onPress={() => go.to("Server")} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
        <Ionicons name="desktop-outline" size={18} color={C.muted} />
        <Hint>{t("server")}: {server.get().replace(/^http:\/\//, "") || "–"}</Hint>
      </Pressable>
    </Gate>
  );
}

export const ACCOUNT_ICONS: Record<Account, keyof typeof Ionicons.glyphMap> = { customer: "person", solo: "construct", team: "people", business: "briefcase" };

function AccountCard({ as }: { as: Account }) {
  const { t } = useI18n();
  return (
    <Panel>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Ionicons name={ACCOUNT_ICONS[as]} size={26} color={C.ink} />
        <View style={{ flex: 1 }}><T size={18} semi>{t(`as_${as}`)}</T><Hint>{t(`as_${as}_t`)}</Hint></View>
      </View>
    </Panel>
  );
}

/** The kind of account was chosen with the tap that led here, so it is not asked again. */
export function Register({ route }: { route: { params?: Params["Register"] } }) {
  const { t, num, lang } = useI18n();
  const { signIn, signInWithGoogle } = useAuth();
  const redraw = useRedraw();
  const go = useGo();
  const as = route.params?.as;
  const { role, is_team } = signUpAs(as ?? "customer");
  const [google, setGoogle] = useState(route.params?.google);
  const form = useForm({
    business_name: { required: role === "owner", min: 2 },
    full_name: { required: !google, min: 2 },
    email: { required: !google, email: true },
    phone: PHONE,
    password: { required: !google, min: 8, password: true },
  }, async (v) => {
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
  // Only for someone who comes here without having said who they are, such as from the sign-in page.
  if (!as) {
    return (
      <Gate title={t("sign_up")}>
        {google && <T>{t("google_finish_as", { email: emailIn(google) })}</T>}
        <T>{t("i_am")}</T>
        {ACCOUNTS.map((a) => (
          <Pressable key={a} accessibilityRole="button" accessibilityLabel={t(`as_${a}`)} android_ripple={{ color: "#ffffff22" }} onPress={() => go.replace("Register", { as: a, google })}>
            <AccountCard as={a} />
          </Pressable>
        ))}
        <Hint>{t("have_account")}</Hint>
        <Link onPress={() => go.replace("SignIn")}>{t("sign_in")}</Link>
      </Gate>
    );
  }
  return (
    <Gate title={t(google ? "google_finish" : "create_account")}>
      <AccountCard as={as} />
      {google ? <T>{t("google_finish_as", { email: emailIn(google) })}</T>
        // Someone who already has an account is simply signed in; a new person finishes this page.
        : <GoogleButton server={server.get()} onCredential={(c) => signInWithGoogle(c).catch((e) => { if (e instanceof ApiError && e.status === 404) setGoogle(c); else throw e; })} />}
      {!server.get() && <Panel attention><T>{t("server_help")}</T><ServerForm done={redraw} /></Panel>}
      <Panel>
        {role === "technician" && <Hint>{t("technician_note")}</Hint>}
        {role === "owner" && <Hint>{t("free_first", { plan: t(is_team ? "plan_team" : "plan_business"), n: num(is_team ? 5 : 10) })}</Hint>}
        {role === "owner" && <FormField form={form} name="business_name" label={t(is_team ? "team_name" : "business_name")} maxLength={120} autoComplete="organization" />}
        {!google && <>
        <FormField form={form} name="full_name" label={t("full_name")} maxLength={120} autoComplete="name" />
        <FormField form={form} name="email" label={t("email")} {...EMAIL} autoComplete="username-new" />
        </>}
        <PhoneField form={form} />
        {!google && <FormField form={form} name="password" label={t("password")} hint={t("password_hint")} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="password-new" />}
        <Submit form={form} label={t("create_account")} />
      </Panel>
      {google && <Link onPress={() => setGoogle(undefined)}>{t("google_other")}</Link>}
      <Hint>{t("have_account")}</Hint>
      <Link onPress={() => go.replace("SignIn")}>{t("sign_in")}</Link>
    </Gate>
  );
}

/** Takes the code itself or the whole link that the website makes, which ends in #token=... */
function inviteToken(text: string): string {
  const token = /token=([^&\s]+)/.exec(text)?.[1] ?? text.replace(/\s/g, "");
  return /^[\w.~%-]{8,}$/.test(token) ? decodeURIComponent(token) : "";
}

/** For someone without an account, and for an independent technician who joins a company. */
export function Join() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const go = useGo();
  const [invite, setInvite] = useState<InviteDetails & { token: string }>();
  const form = useForm({ code: { required: true } }, async (v) => {
    const token = inviteToken(v.code);
    if (!token) return { code: t("join_no_token") };
    setInvite({ ...await api.inviteDetails(token), token });
  });
  const [bad, setBad] = useState(false);
  const token = inviteToken(form.values.code);
  const codeField = <FormField form={form} name="code" label={t("invite_code")} hint={t("invite_code_hint")} autoCapitalize="characters" autoCorrect={false} placeholder="ABCDE-23456" />;
  if (user) {
    return (
      <Screen>
        <Panel>
          <T>{t("join_as", { email: user.email })}</T>
          {codeField}
          {bad && !token && <Notice bad>{t("join_no_token")}</Notice>}
          <ConfirmButton key={token} primary label={t("join_team")} note={t("join_closes_bids")} onConfirm={async () => {
            setBad(!token);
            if (!token) return false;
            await api.joinCompany(token);
            await refresh();
            go.home();
          }} />
        </Panel>
      </Screen>
    );
  }
  return (
    <Gate title={t("join_team")}>
      <Panel>
        {codeField}
        {!invite && <Submit form={form} label={t("continue_")} />}
        {invite && <T>{t("join_hello", { company: invite.business_name, email: invite.email })}</T>}
        {invite?.has_account && <Notice>{t("join_sign_in_first", { email: invite.email })}</Notice>}
        {invite && !invite.has_account && <ChoosePassword key={invite.token} invite={invite} />}
      </Panel>
      <Hint>{t("join_have_account")}</Hint>
      <Link onPress={() => go.replace("SignIn")}>{t("sign_in")}</Link>
    </Gate>
  );
}

/** The owner has already given the name and the phone number. */
function ChoosePassword({ invite }: { invite: InviteDetails & { token: string } }) {
  const { t, lang } = useI18n();
  const { signIn } = useAuth();
  const form = useForm({
    full_name: { required: true, min: 2, initial: invite.full_name ?? "" },
    phone: { ...PHONE, initial: invite.phone ?? "" },
    password: { required: true, min: 8, password: true },
  }, async (v) => {
    await api.acceptInvite({ token: invite.token, full_name: v.full_name, password: v.password, phone: v.phone });
    await signIn(invite.email, v.password, lang);
  });
  return (
    <>
      {!invite.full_name && <FormField form={form} name="full_name" label={t("full_name")} maxLength={120} autoComplete="name" />}
      <PhoneField form={form} />
      <FormField form={form} name="password" label={t("choose_password")} hint={t("password_hint")} secureTextEntry autoCapitalize="none" maxLength={72} autoComplete="password-new" />
      <Submit form={form} label={t("join_team")} />
    </>
  );
}

/** Accounts from before phone numbers were required, and new Google ones, stop here once. */
export function AddPhone() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  return (
    <Gate title={t("phone_needed")}>
      <Panel><T>{t("phone_needed_t")}</T><PhoneForm /></Panel>
      <Btn label={t("sign_out")} onPress={signOut} />
    </Gate>
  );
}

export function ServerScreen() {
  const { t } = useI18n();
  const go = useGo();
  return (
    <Screen>
      <Panel>
        <T>{t("server_help")}</T>
        <ServerForm done={() => setTimeout(go.back, 700)} />
      </Panel>
    </Screen>
  );
}
