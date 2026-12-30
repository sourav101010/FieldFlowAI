import { StackActions, useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { api, type Notification } from "../api";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { targetOf, useInbox, useSentence } from "../notifications";
import { C, RADIUS } from "../theme";
import { Badge, Btn, Empty, Hint, Loaded, Pager, Problem, Screen, T } from "../ui";

const PAGE = 20;

export function Notifications() {
  const { t, date } = useI18n();
  const nav = useNavigation();
  const inbox = useInbox();
  const sentence = useSentence();
  const [page, setPage] = useState(0);
  const list = useLoad(() => api.notifications({ limit: PAGE + 1, offset: page * PAGE }), [page]);
  const { busy, error, run } = useAction();
  const refresh = () => Promise.all([list.reload(), inbox.reload()]);
  function open(n: Notification) {
    if (!n.read) api.readNotification(n.id).then(refresh, () => {});
    const target = targetOf(n);
    if (target) nav.dispatch(StackActions.push(...target));
  }
  return (
    <Screen reload={refresh}>
      {!!list.data?.unread && <Btn label={t("mark_all_read")} busy={busy} onPress={() => run(async () => { await api.readAllNotifications(); await refresh(); })} />}
      <Problem error={error} />
      <Loaded from={list}>
        {({ items }) => (
          <>
            {items.length === 0 ? <Empty>{t("no_notifications")}</Empty> : (
              <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS, overflow: "hidden" }}>
                {items.slice(0, PAGE).map((n, i) => (
                  <Pressable key={n.id} accessibilityRole="button" disabled={n.read && !targetOf(n)} onPress={() => open(n)} android_ripple={{ color: "#ffffff22" }}
                    style={{ padding: 14, gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                    <T semi={!n.read}>{sentence(n)}</T>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <Hint>{date(n.created_at)}</Hint>
                      {!n.read && <Badge tone="wait">{t("unread")}</Badge>}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
            <Pager page={page} hasNext={items.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}
