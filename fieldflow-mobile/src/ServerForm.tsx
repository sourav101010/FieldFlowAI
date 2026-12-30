import { useState } from "react";
import { View } from "react-native";
import { api } from "./api";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { server, toAddress } from "./server";
import { Btn, Field, Hint, Notice } from "./ui";

/** Tells the app where the backend is. The address changes when the computer joins another network. */
export function ServerForm({ done }: { done?: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(server.get().replace(/^http:\/\//, ""));
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const { busy, run } = useAction();
  const use = (address: string) => run(async () => {
    setMessage(undefined);
    if (!address) return setMessage({ ok: false, text: t("server_bad") });
    if (!(await api.isBackend(address))) return setMessage({ ok: false, text: t("server_no_answer", { address }) });
    server.set(address);
    setText(address.replace(/^http:\/\//, ""));
    setMessage({ ok: true, text: t("server_ok") });
    done?.();
  });
  return (
    <View style={{ gap: 12 }}>
      <Field label={t("server")} value={text} onChange={(v) => { setText(v); setMessage(undefined); }} hint={t("server_hint")}
        placeholder="192.168.0.12" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Hint>{server.get() ? t("server_now", { address: server.get() }) : t("server_none")}</Hint>
      {message && <Notice bad={!message.ok}>{message.text}</Notice>}
      <Btn primary label={t("server_save")} busy={busy} onPress={() => use(toAddress(text))} />
      {server.automatic() !== "" && server.automatic() !== server.get() && <Btn label={t("server_auto")} disabled={busy} onPress={() => use(server.automatic())} />}
    </View>
  );
}
