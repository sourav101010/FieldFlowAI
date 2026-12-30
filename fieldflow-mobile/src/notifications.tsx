import { Ionicons } from "@expo/vector-icons";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pageOf } from "./accounts";
import { api, type Notification } from "./api";
import { useAuth } from "./auth";
import { useGo } from "./go";
import { tellScreens, useOnReturn } from "./hooks";
import { useI18n, type TextKey } from "./i18n";
import { C, RADIUS } from "./theme";
import { T } from "./ui";

const CHECK_MS = 8_000;
const BANNER_MS = 10_000;

/** The sentence for a notification, in the reader's language. */
export function useSentence() {
  const { t, num, date } = useI18n();
  const { user } = useAuth();
  return (n: Notification) => {
    const aboutMyBid = user?.role === "technician" && (n.kind === "bid_accepted" || n.kind === "bid_declined");
    return t(`notif_${n.kind}${aboutMyBid ? "_mine" : ""}` as TextKey, {
      name: n.kind === "rated" ? num(Number(n.name)) : n.name ?? "",
      when: n.kind === "visit_set" && n.name ? date(n.name) : "",
      job: n.kind.startsWith("plan_") ? t(`plan_${n.job_title}` as TextKey) : n.job_title,
    });
  };
}

/** The screen a notification opens. */
export function targetOf(n: Notification): [name: string, params?: object] | null {
  switch (pageOf(n)) {
    case "job": return ["Job", { id: n.job_id }];
    case "bid": return ["OpenJob", { id: n.job_id }];
    case "open": return ["Home", { screen: "OpenJobs" }];
    case "team": return ["Team"];
    case "plan": return ["Plan"];
    case "requests": return ["Home", { screen: "Businesses" }];
    default: return null;
  }
}

interface Inbox { unread: number; banner: Notification | undefined; hideBanner: () => void; reload: () => Promise<void> }
const Ctx = createContext<Inbox>(null!);
export const useInbox = () => useContext(Ctx);

/** Looks for new notifications every few seconds while the app is open, whichever screen is showing. */
export function WithNotifications({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [unread, setUnread] = useState(0);
  const [banners, setBanners] = useState<Notification[]>([]); // shown one after another, so none is missed
  const seen = useRef<number | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (userId === null) return;
    const mine = ++latest.current;
    const data = await api.notifications({ limit: 20 }).catch(() => null); // the screens themselves show connection problems
    if (!data || mine !== latest.current) return;
    setUnread(data.unread);
    // What was already there on arrival only shows as a number on the bell.
    const fresh = seen.current === null ? [] : data.items.filter((n) => n.id > seen.current! && !n.read).reverse();
    seen.current = Math.max(seen.current ?? 0, data.items[0]?.id ?? 0);
    if (!fresh.length) return;
    setBanners((old) => [...old, ...fresh].slice(-5));
    tellScreens();
  }, [userId]);

  useEffect(() => {
    seen.current = null;
    setUnread(0);
    setBanners([]);
    reload();
    const timer = setInterval(() => { if (AppState.currentState === "active") reload(); }, CHECK_MS);
    return () => { latest.current++; clearInterval(timer); };
  }, [reload]);
  useOnReturn(reload);
  const banner = banners[0];
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanners((old) => old.slice(1)), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner?.id]);
  return <Ctx.Provider value={{ unread, banner, hideBanner: () => setBanners((old) => old.slice(1)), reload }}>{children}</Ctx.Provider>;
}

export function NotificationBell() {
  const { t, num } = useI18n();
  const { unread } = useInbox();
  const go = useGo();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? t("notifications_unread", { n: num(unread) }) : t("notifications")}
      onPress={() => go.to("Notifications")} hitSlop={4} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={unread ? "notifications" : "notifications-outline"} size={24} color="#fff" />
      {unread > 0 && (
        <View style={{ position: "absolute", top: 2, right: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.marigold, alignItems: "center", justifyContent: "center" }}>
          <T size={12} bold color="#000">{unread > 99 ? `${num(99)}+` : num(unread)}</T>
        </View>
      )}
    </Pressable>
  );
}

/** Drops in from the top for a few seconds when something new arrives while the app is open. */
export function NotificationBanner({ open }: { open: (n: Notification) => void }) {
  const { t } = useI18n();
  const { top } = useSafeAreaInsets();
  const { banner, hideBanner, reload } = useInbox();
  const sentence = useSentence();
  if (!banner) return null;
  function press() {
    hideBanner();
    api.readNotification(banner!.id).then(reload, () => {});
    open(banner!);
  }
  return (
    <View accessibilityLiveRegion="polite" style={{
      position: "absolute", top: top + 8, left: 12, right: 12, flexDirection: "row", alignItems: "center", backgroundColor: C.surface, borderRadius: RADIUS,
      borderWidth: 1, borderColor: C.line, borderLeftWidth: 5, borderLeftColor: C.marigold, elevation: 8, boxShadow: "0 6px 20px #0008",
    }}>
      <Pressable accessibilityRole="button" onPress={press} style={{ flex: 1, padding: 14 }}><T semi>{sentence(banner)}</T></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={hideBanner} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="close" size={22} color={C.muted} />
      </Pressable>
    </View>
  );
}
