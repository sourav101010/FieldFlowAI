import { useEffect, useState } from "react";
import { TurboModuleRegistry, View } from "react-native";
import { api } from "./api";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { Btn, Hint, Notice, Problem, T } from "./ui";

// Google's part is native code. It is in the FieldFlow APK but not in Expo Go, where loading it would crash.
const available = () => !!TurboModuleRegistry.get("RNGoogleSignin");
const library = () => (require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin")).GoogleSignin;

/** The email inside Google's token, only to show it. The backend does the real check. */
export function emailIn(credential: string): string {
  try {
    const part = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)).email ?? "";
  } catch { return ""; }
}

/** So the next person on this phone can pick another Google account. */
export function forgetGoogle() {
  if (available()) library().signOut().catch(() => {});
}

/** `onCredential` receives the ID token for the backend to check. While Google sign-in is off on the
 * backend, the same button says how to turn it on; a public server without it shows none. */
export function GoogleButton({ onCredential, server }: { onCredential: (credential: string) => Promise<unknown>; server: string }) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  const [config, setConfig] = useState<{ client_id: string | null; setup: boolean }>();
  const [told, setTold] = useState(false);
  const clientId = config?.client_id;
  const [setup, setSetup] = useState(false);
  useEffect(() => {
    setConfig(undefined);
    if (server) api.googleConfig().then(setConfig).catch(() => {});
  }, [server]);
  if (!clientId) return !config?.setup ? null : (
    <View style={{ gap: 10 }}>
      <Btn label={t("google_continue")} icon="logo-google" onPress={() => setTold(true)} />
      {told && <Notice><T>{t("google_off")}</T></Notice>}
    </View>
  );
  if (!available()) return <Hint>{t("google_expo_go")}</Hint>;

  const press = () => run(async () => {
    setSetup(false);
    const google = library();
    google.configure({ webClientId: clientId }); // with this the token is made out to our backend
    try {
      await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await google.signIn();
      if (res.type !== "success") return; // the person closed Google's window
      if (!res.data.idToken) { setSetup(true); return; }
      await onCredential(res.data.idToken);
    } catch (e) {
      // Google's code for "this app is not registered": the Android client with the APK's SHA-1 is missing.
      const code = String((e as { code?: unknown }).code ?? "");
      if (code === "10" || code === "DEVELOPER_ERROR") setSetup(true);
      else throw e;
    }
  });
  return (
    <View style={{ gap: 10 }}>
      <Btn label={t("google_continue")} icon="logo-google" busy={busy} onPress={press} />
      {setup && <Notice bad>{t("google_setup")}</Notice>}
      <Problem error={error} />
    </View>
  );
}
