import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Image, ImageBackground, Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type ImageSourcePropType } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCOUNTS } from "../accounts";
import { api } from "../api";
import { useAuth } from "../auth";
import { useGo } from "../go";
import { useLoad } from "../hooks";
import { useI18n, type TextKey } from "../i18n";
import { LocationPicker } from "../LocationPicker";
import { DHAKA, savedDraft, savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PLANS } from "../plans";
import { server } from "../server";
import { C, FONT } from "../theme";
import { Btn, categoryKey, H2, Hint, Panel, T } from "../ui";
import { ACCOUNT_ICONS, LanguageButton } from "./Guest";
import { CustomerPlan, PlanFeatures, PlanTitle } from "./Plan";

type Icon = keyof typeof Ionicons.glyphMap;
const SERVICES = [["electrical", "bulb"], ["plumbing", "water"], ["ac", "snow"], ["gas", "flame"], ["appliance", "tv"], ["painting", "color-fill"]] as const satisfies [string, Icon][];
const TINT = { electrical: "#ffd34d", plumbing: "#4aa8ff", ac: "#9fe0ff", gas: "#ff7a2f", appliance: "#dfe4ea", painting: "#e3665e" };
const STEPS: [ImageSourcePropType, TextKey, TextKey][] = [
  [require("../../assets/photos/request.jpg"), "land_s1", "land_s1t"],
  [require("../../assets/photos/compare.jpg"), "land_s2", "land_s2t"],
  [require("../../assets/photos/arrive.jpg"), "land_s3", "land_s3t"],
];

const { input: INPUT } = StyleSheet.create({ input: { flex: 1, minHeight: 50, color: "#000", fontFamily: FONT.semibold, fontSize: 16 } });

/** The first thing someone sees who has not signed in. */
export function Welcome() {
  const { t, lang } = useI18n();
  const go = useGo();
  const { top, bottom } = useSafeAreaInsets();
  const { expired } = useAuth();
  const [host, setHost] = useState(server.get());
  useFocusEffect(useCallback(() => setHost(server.get()), [])); // it may have been set on another screen
  const [place, setPlace] = useState(() => savedLocation.get() ?? DHAKA);
  const [choosing, setChoosing] = useState(false);
  const plans = useLoad(() => (host ? api.plans() : Promise.resolve(PLANS)), [host]);
  const [what, setWhat] = useState("");
  const [address, setAddress] = useState("");
  const [wanted, setWanted] = useState<{ title: string; address: string }>(); // what "Get prices" was pressed for
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const plansAt = useRef(0);
  function prices() {
    savedLocation.set(place);
    setWanted({ title: what.trim(), address: address.trim() === place[lang] ? "" : address.trim() });
    Keyboard.dismiss();
    page.current?.scrollTo({ y: Math.max(0, plansAt.current - top - 12), animated: true });
  }
  // The request form starts with this once they have an account.
  function post() { if (wanted) { savedDraft.set(wanted); savedDraft.waiting = true; } go.to("Register", { as: "customer" }); }
  return (
    <View style={{ flex: 1, backgroundColor: C.ground }}>
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24, gap: 32 }}>
        <ImageBackground source={require("../../assets/photos/hero.jpg")} style={{ minHeight: 520 + top, justifyContent: "space-between", overflow: "hidden" }} imageStyle={{ width: "100%", height: "100%" }}>
          <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "#0007" }} />
          <View style={{ paddingTop: top + 10, paddingLeft: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T size={24} semi>FieldFlow</T><LanguageButton light />
          </View>
          <View style={{ padding: 16, gap: 12 }}>
            <LocationPicker value={place} empty="" onPick={(l) => { setPlace(l); savedLocation.set(l); }} />
            <T size={38} bold style={{ lineHeight: 48 }} accessibilityRole="header">{t("land_h1")}</T>
            {expired && <T>{t("session_ended")}</T>}
            <View style={{ borderRadius: 10, backgroundColor: "#f3f3f3", paddingHorizontal: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54 }}>
                <Ionicons name="construct" size={18} color="#000" />
                <TextInput value={what} onChangeText={setWhat} maxLength={200} placeholder={t("land_what")} placeholderTextColor="#5e5e5e" accessibilityLabel={t("land_what")} returnKeyType="next" style={INPUT} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, borderTopWidth: 1, borderTopColor: "#ccc" }}>
                <Ionicons name="home" size={18} color="#000" />
                <TextInput value={address} onChangeText={setAddress} maxLength={255} placeholder={t("land_where")} placeholderTextColor="#5e5e5e" accessibilityLabel={t("land_where")} style={INPUT} />
                <MapButton color="#000" onPick={(a, l) => { setAddress(a || l[lang]); setPlace(l); savedLocation.set(l); }} />
              </View>
            </View>
            <Btn primary label={t("land_see")} onPress={prices} />
          </View>
        </ImageBackground>

        {!host && <View style={{ paddingHorizontal: 16 }}><Panel attention><T>{t("server_help")}</T><Btn label={t("server")} onPress={() => go.to("Server")} /></Panel></View>}

        <Block title="land_explore">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {SERVICES.map(([c, icon]) => (
              <Pressable key={c} accessibilityRole="button" onPress={() => { savedDraft.set({ title: "", address: "", category: c }); savedDraft.waiting = true; go.to("SignIn", { customer: c }); }}
                style={{ flexBasis: "30%", flexGrow: 1, minHeight: 104, padding: 12, justifyContent: "space-between", borderRadius: 12, backgroundColor: C.card }}>
                <Ionicons name={icon} size={32} color={TINT[c]} /><T size={15} semi>{t(categoryKey(c))}</T>
              </Pressable>
            ))}
          </View>
        </Block>

        <Block title="land_how">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
            {STEPS.map(([photo, title, text]) => (
              <View key={title} style={{ width: 260, gap: 6 }}>
                <Image source={photo} style={{ width: 260, height: 160, borderRadius: 10 }} accessible={false} />
                <T size={17} semi>{t(title)}</T><Hint>{t(text)}</Hint>
              </View>
            ))}
          </ScrollView>
        </Block>

        <Block title="land_vision_h">
          <Image source={require("../../assets/photos/vision.jpg")} style={{ width: "100%", height: 200, borderRadius: 10 }} accessible={false} />
          <T>{t("land_vision_t")}</T>
        </Block>

        <Block title="land_problem_h">
          <T quiet>{t("land_problem_t")}</T>
          {([1, 2, 3, 4] as const).map((n) => (
            <Panel key={n}><T semi>{t(`land_p${n}`)}</T><Hint>{t(`land_p${n}t`)}</Hint><T><T semi>{t("land_solution")}: </T>{t(`land_p${n}s`)}</T></Panel>
          ))}
        </Block>

        <View onLayout={(e) => { plansAt.current = e.nativeEvent.layout.y; }}>
        <Block title="land_plans_h">
          <T quiet>{t("land_plans_t")}</T>
          {wanted && (
            <Panel attention>
              <T semi>{t("land_prices")}{wanted.title ? `: ${wanted.title}` : ""}</T>
              <Hint>{[wanted.address, place[lang]].filter(Boolean).join(", ")}</Hint>
              <T>{t("land_prices_t")}</T>
              <Btn primary label={t("land_post")} onPress={post} />
            </Panel>
          )}
          <CustomerPlan><Btn label={t("sign_up")} onPress={post} /></CustomerPlan>
          {(plans.data ?? PLANS).map((p) => <Panel key={p.plan}><PlanTitle info={p} /><PlanFeatures info={p} />
            <Btn label={t("sign_up")} onPress={() => go.to("Register", { as: p.plan === "free" ? "solo" : p.plan })} /></Panel>)}
        </Block>
        </View>

        <Block title="land_earn_h">
          <Image source={require("../../assets/photos/earn.jpg")} style={{ width: "100%", height: 200, borderRadius: 10, borderWidth: 3, borderColor: "#276ef1" }} accessible={false} />
          <T size={17} semi>{t("land_earn")}</T><T quiet>{t("land_earn_t")}</T>
          <Btn label={t("land_earn_go")} onPress={() => go.to("Register", { as: "solo" })} />
          <Btn label={t("land_biz_go")} onPress={() => go.to("Register", { as: "business" })} />
          <Btn label={t("join_team")} onPress={() => go.to("Join")} />
        </Block>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, padding: 12, paddingBottom: 12 + bottom, borderTopWidth: 1, borderTopColor: C.line }}>
        <View style={{ flex: 1 }}><Btn label={t("log_in")} onPress={() => { savedDraft.waiting = false; go.to("SignIn"); }} /></View>
        <View style={{ flex: 1 }}><Btn primary label={t("sign_up")} onPress={() => setChoosing(true)} /></View>
        <Btn icon="sparkles" label="AI" name={t("ai_open")} onPress={() => go.to("Assistant")} />
      </View>
      <SignUpSheet open={choosing} close={() => setChoosing(false)} />
    </View>
  );
}

/** "Sign up" opens a short list from the bottom: who is signing up? */
function SignUpSheet({ open, close }: { open: boolean; close: () => void }) {
  const { t } = useI18n();
  const go = useGo();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={close} style={{ flex: 1, backgroundColor: "#000a" }} />
      <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12, paddingBottom: 12 + bottom, marginTop: -20 }}>
        <T size={20} bold color="#000" style={{ padding: 10 }} accessibilityRole="header">{t("sign_up")}</T>
        {ACCOUNTS.map((a) => (
          <Pressable key={a} accessibilityRole="button" accessibilityLabel={t(`as_${a}`)} android_ripple={{ color: "#00000018" }} onPress={() => { close(); go.to("Register", { as: a }); }}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 66, paddingHorizontal: 10 }}>
            <View style={{ flex: 1 }}><T size={18} bold color="#000">{t(`as_${a}`)}</T><T size={14} color="#555">{t(`as_${a}_t`)}</T></View>
            <Ionicons name={ACCOUNT_ICONS[a]} size={26} color="#000" />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => { close(); go.to("Join"); }} style={{ minHeight: 52, justifyContent: "center", paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: "#ddd" }}>
          <T semi color="#000" style={{ textDecorationLine: "underline" }}>{t("have_code")}</T>
        </Pressable>
      </View>
    </Modal>
  );
}

function Block({ title, children }: { title: TextKey; children: ReactNode }) {
  const { t } = useI18n();
  return <View style={{ paddingHorizontal: 16, gap: 14 }}><H2 size={24} bold>{t(title)}</H2>{children}</View>;
}
