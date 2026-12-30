import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useState } from "react";
import { api, ApiError, setExpiredHandler, token } from "./api";
import { useI18n } from "./i18n";
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }) {
    const { lang, setLang, t, errorText } = useI18n();
    const [user, setUser] = useState(null);
    const [expired, setExpired] = useState(false);
    const [signedOut, setSignedOut] = useState(false);
    const [startError, setStartError] = useState(null);
    const [ready, setReady] = useState(!token.get());
    function restore() {
        setStartError(null);
        api.me()
            .then((u) => { setUser(u); setLang(u.language); setReady(true); })
            .catch((e) => {
            if (e instanceof ApiError && e.status === 401)
                setReady(true); // expired handler already cleared it
            else
                setStartError(e);
        });
    }
    useEffect(() => {
        setExpiredHandler(() => { token.clear(); setUser(null); setExpired(true); });
        if (token.get())
            restore();
    }, []);
    async function signIn(email, password, keepLang) {
        // The backend treats capitals in emails as different accounts, and phones like to add one.
        const lower = email.toLowerCase();
        const res = await api.login(email, password).catch((e) => {
            if (lower !== email && e instanceof ApiError && e.status === 401)
                return api.login(lower, password);
            throw e;
        });
        finish(res, keepLang);
    }
    async function signInWithGoogle(credential, extra) {
        finish(await api.google(credential, extra), extra ? lang : undefined);
    }
    function finish(res, keepLang) {
        token.set(res.access_token);
        setSignedOut(false);
        setExpired(false);
        if (keepLang)
            api.setLanguage(keepLang).catch(() => { });
        else
            setLang(res.user.language);
        setUser(res.user);
    }
    function signOut() {
        setSignedOut(true);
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
        if (user)
            api.setLanguage(next).catch(() => { }); // the screen has already changed; the account catches up next time
    }
    if (!ready) {
        return (_jsx("div", { className: "splash", children: startError ? (_jsxs(_Fragment, { children: [_jsx("p", { role: "alert", children: errorText(startError) }), _jsx("button", { className: "btn", onClick: restore, children: t("try_again") })] })) : _jsx("p", { children: t("loading") }) }));
    }
    return _jsx(Ctx.Provider, { value: { user, expired, signedOut, signIn, signInWithGoogle, signOut, refresh, switchLanguage }, children: children });
}
