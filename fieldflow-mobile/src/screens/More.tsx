import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { accountLabel, ownerWorks } from "../accounts";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Btn, H2, Hint, Panel, Screen, T } from "../ui";

/** The account, and the pages that don't fit in the bar at the bottom. */
export function More() {
  const { t } = useI18n();
  const { user, signOut, switchLanguage } = useAuth();
  const go = useGo();
  const isOwner = user!.role === "owner", solo = user!.is_solo;
  const rows: { icon: keyof typeof Ionicons.glyphMap; label: string; open: () => void }[] = [];
  rows.push({ icon: "person-circle-outline", label: t("my_account"), open: () => go.to("Account") });
  if (isOwner) rows.push({ icon: "briefcase-outline", label: t("all_jobs"), open: () => go.to("AllJobs") });
  if (ownerWorks(user!)) {
    rows.push({ icon: "construct-outline", label: t("my_jobs"), open: () => go.to("AllJobs", { mine: true }) });
    rows.push({ icon: "person-outline", label: t("my_profile"), open: () => go.to("MyProfile") });
  }
  rows.push({ icon: "sparkles-outline", label: t("ai_open"), open: () => go.to("Assistant") });
  if (user!.role === "admin") rows.push({ icon: "key-outline", label: t("services"), open: () => go.to("Services") });
  if (user!.role !== "admin") rows.push({ icon: "ribbon-outline", label: t("plan"), open: () => go.to("Plan") });
  if (isOwner || solo) {
    rows.push({ icon: "card-outline", label: t("payments"), open: () => go.to("PaymentList") });
  }
  if (solo) rows.push({ icon: "enter-outline", label: t("join_team"), open: () => go.to("Join") });
  rows.push({ icon: "language-outline", label: t("switch_language"), open: switchLanguage });
  rows.push({ icon: "desktop-outline", label: t("server"), open: () => go.to("Server") });
  return (
    <Screen>
      <Panel>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("picture")} onPress={() => go.to("Account")}><Avatar name={user!.full_name} picture={user!.picture_id} size={64} /></Pressable>
        <View style={{ flex: 1 }}><H2>{user!.full_name}</H2><Hint>{user!.email}</Hint><Hint>{user!.phone}</Hint><Hint>{t(accountLabel(user!))}</Hint></View>
        </View>
      </Panel>
      <Panel style={{ paddingVertical: 4, paddingHorizontal: 0, gap: 0 }}>
        {rows.map((r, i) => (
          <Pressable key={r.icon} accessibilityRole="button" onPress={r.open} android_ripple={{ color: "#ffffff22" }}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <Ionicons name={r.icon} size={22} color={C.greenBright} />
            <T style={{ flex: 1 }}>{r.label}</T>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Pressable>
        ))}
      </Panel>
      <Btn label={t("sign_out")} onPress={signOut} />
    </Screen>
  );
}
