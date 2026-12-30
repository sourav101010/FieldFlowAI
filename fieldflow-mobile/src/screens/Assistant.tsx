import { useHeaderHeight } from "@react-navigation/elements";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type ChatMessage } from "../api";
import { useAuth } from "../auth";
import { useAction } from "../hooks";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Btn, Input, Link, Notice, Problem, T } from "../ui";

const QUESTIONS = ["ai_q1", "ai_q2", "ai_q3", "ai_q4"] as const;
const KEEP = 16; // older messages are left out, so requests stay small
/** The chat stays while the app is open, for the same person only. */
let kept: { who: number | null; messages: ChatMessage[] } = { who: null, messages: [] };

/** Questions about FieldFlow. The key for Gemini lives on the backend, never in the app. */
export function Assistant() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const who = user?.id ?? null;
  const { bottom } = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [messages, setMessages] = useState<ChatMessage[]>(kept.who === who ? kept.messages : []);
  const [text, setText] = useState("");
  const [enabled, setEnabled] = useState(true);
  const { busy, error, run } = useAction();
  const list = useRef<ScrollViewInstance>(null);
  useEffect(() => { kept = { who, messages }; }, [messages, who]);
  useEffect(() => { api.aiConfig().then((c) => setEnabled(c.enabled)).catch(() => {}); }, []);

  function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    // After a failed question, asking again replaces it instead of piling up.
    const before = messages.at(-1)?.role === "user" ? messages.slice(0, -1) : messages;
    const next: ChatMessage[] = [...before, { role: "user", text: q }];
    setMessages(next);
    setText("");
    run(async () => {
      const { reply } = await api.chat(next.slice(-KEEP), lang);
      setMessages([...next, { role: "assistant", text: reply }]);
    });
  }
  const last = messages.at(-1);
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1, backgroundColor: C.ground }}>
      <ScrollView ref={list} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }} onContentSizeChange={() => list.current?.scrollToEnd()}>
        <Bubble>{t("ai_hello")}</Bubble>
        {!enabled && <Notice bad>{t("ai_off")}</Notice>}
        {messages.length === 0 && enabled && QUESTIONS.map((k) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => send(t(k))}
            style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: C.border, borderRadius: 99 }}><T>{t(k)}</T></Pressable>
        ))}
        {messages.map((m, i) => <Bubble key={i} mine={m.role === "user"}>{m.text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+ /gm, "").replace(/^\* /gm, "- ")}</Bubble>)}
        {busy && <Bubble>{t("ai_thinking")}</Bubble>}
        <Problem error={error} retry={last?.role === "user" ? () => send(last.text) : undefined} />
        {messages.length > 0 && !busy && <Link onPress={() => setMessages([])}>{t("ai_clear")}</Link>}
      </ScrollView>
      <View style={{ padding: 12, paddingBottom: 12 + bottom, gap: 8, borderTopWidth: 1, borderTopColor: C.line }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <View style={{ flex: 1 }}><Input multiline maxLength={2000} value={text} onChangeText={setText} placeholder={t("ai_placeholder")} accessibilityLabel={t("ai_placeholder")} style={{ minHeight: 48, maxHeight: 130 }} /></View>
          <Btn primary label={t("ai_send")} disabled={busy || !text.trim() || !enabled} onPress={() => send(text)} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ children, mine }: { children: string; mine?: boolean }) {
  return (
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "88%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: mine ? "#fff" : C.card }}>
      <T selectable color={mine ? "#000" : C.ink}>{children}</T>
    </View>
  );
}
