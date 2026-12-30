import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, setExpiredHandler, token, type Lang, type User } from "./api";
import { View } from "react-native";
import { forgetGoogle } from "./google";
import { useI18n } from "./i18n";
import { ServerForm } from "./ServerForm";
import { C } from "./theme";
import { Btn, Loading, Problem } from "./ui";

interface Auth {
  user: User | null;
  /** True after the backend refused a saved session, so the sign-in page can explain why. */
  expired: boolean;
  /** `keepLang` saves the given language on the account, for people who have just registered. */
  signIn: (email: string, password: string, keepLang?: Lang) => Promise<void>;
  signInWithGoogle: (credential: string, extra?: Parameters<typeof api.google>[1]) => Promise<void>;
  signOut: () => void;
  /** Reads the account again, for example after the name changed. */
  refresh: () => Promise<void>;
  /** Changes the language and remembers it on the account when signed in. */
  switchLanguage: () => void;
}

const Ctx = createContext<Auth>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { lang, setLang, t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [expired, setExpired] = useState(false);
  const [startError, setStartError] = useState<unknown>(null);
  const [ready, setReady] = useState(!token.get());

  function restore() {
    setStartError(null);
    api.me()
      .then((u) => { setUser(u); setLang(u.language); setReady(true); })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) setReady(true); // expired handler already cleared it
        else setStartError(e);
      });
  }

  useEffect(() => {
    setExpiredHandler(() => { token.clear(); setUser(null); setExpired(true); });
    if (token.get()) restore();
  }, []);

  async function signIn(email: string, password: string, keepLang?: Lang) {
    // The backend treats capitals in emails as different accounts, and phones like to add one.
    const lower = email.toLowerCase();
    const res = await api.login(email, password).catch((e) => {
      if (lower !== email && e instanceof ApiError && e.status === 401) return api.login(lower, password);
      throw e;
    });
    finish(res, keepLang);
  }

  async function signInWithGoogle(credential: string, extra?: Parameters<typeof api.google>[1]) {
    finish(await api.google(credential, extra), extra ? lang : undefined);
  }

  function finish(res: { access_token: string; user: User }, keepLang?: Lang) {
    token.set(res.access_token);
    setExpired(false);
    if (keepLang) api.setLanguage(keepLang).catch(() => {});
    else setLang(res.user.language);
    setUser(res.user);
  }

  function signOut() {
    forgetGoogle();
    token.clear();
    setExpired(false);
    setUser(null);
  }

  async function refresh() {
    setUser(await api.me());
  }

  function switchLanguage() {
    const next = lang === "bn" ? "en" : "bn";
    setLang(next);
    if (user) api.setLanguage(next).catch(() => {}); // the screen has already changed; the account catches up next time
  }

  if (!ready) {
    return (
      <View style={{ flex: 1, justifyContent: "center", gap: 14, padding: 24, backgroundColor: C.ground }}>
        {startError ? (
          <>
            <Problem error={startError} />
            <Btn primary label={t("try_again")} onPress={restore} />
            <ServerForm done={restore} />
            <Btn label={t("sign_out")} onPress={() => { signOut(); setReady(true); }} />
          </>
        ) : <Loading />}
      </View>
    );
  }
  return <Ctx.Provider value={{ user, expired, signIn, signInWithGoogle, signOut, refresh, switchLanguage }}>{children}</Ctx.Provider>;
}
