import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api, type Location } from "./api";
import { useI18n } from "./i18n";
import { C, FONT } from "./theme";
import { Problem, T } from "./ui";

interface Props {
  value: Location | null;
  onPick: (l: Location) => void;
  /** adds a line to the list for "no particular place" */
  onClear?: () => void;
  /** what to show while nothing is chosen */
  empty: string;
}

/** Shows the chosen place with "Change" next to it, which opens a search through all of Bangladesh. */
export function LocationPicker(props: Props) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const { value, empty } = props;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${value?.[lang] ?? empty}, ${t("change_location")}`} onPress={() => setOpen(true)}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
        <Ionicons name="location" size={18} color={C.ink} />
        <T style={{ flexShrink: 1 }}>{value?.[lang] ?? empty}</T>
        <T size={15} style={{ textDecorationLine: "underline" }}>{t("change_location")}</T>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaProvider>{open && <Search {...props} close={() => setOpen(false)} />}</SafeAreaProvider>
      </Modal>
    </>
  );
}

function Search({ value, onPick, onClear, empty, close }: Props & { close: () => void }) {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; list: Location[] }>();
  const [error, setError] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  const q = text.trim();
  useEffect(() => {
    let old = false;
    const timer = setTimeout(() => {
      api.locations(q).then((list) => { if (!old) { setFound({ q, list }); setError(null); } }, (e) => { if (!old) setError(e); });
    }, q ? 200 : 0);
    return () => { old = true; clearTimeout(timer); };
  }, [q, again]);
  const row = (key: string, name: string, more: string, on: boolean, press: () => void) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => { close(); press(); }} android_ripple={{ color: "#ffffff22" }}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 58, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: on ? C.card : undefined }}>
      <Ionicons name={key ? "location-outline" : "globe-outline"} size={22} color={C.ink} />
      <View style={{ flex: 1 }}><T semi>{name}</T>{!!more && <T size={14} quiet>{more}</T>}</View>
    </Pressable>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.ground }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16 }}>
        <T size={20} bold accessibilityRole="header">{t("choose_location")}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={close} style={{ width: 56, height: 56, alignItems: "center", justifyContent: "center" }}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 10 }}>
        <TextInput autoFocus value={text} onChangeText={setText} maxLength={80} autoCorrect={false} placeholder={t("location_search")} placeholderTextColor="#5e5e5e" accessibilityLabel={t("location_search")}
          style={{ minHeight: 54, paddingHorizontal: 16, borderRadius: 10, backgroundColor: "#f3f3f3", color: "#000", fontFamily: FONT.semibold, fontSize: 16 }} />
        <Problem error={error} retry={() => setAgain((n) => n + 1)} />
        {found?.list.length === 0 && <T accessibilityLiveRegion="polite">{t("location_empty")}</T>}
      </View>
      <FlatList data={found?.list ?? []} keyExtractor={(l) => l.id} keyboardShouldPersistTaps="handled"
        ListHeaderComponent={found && !found.q ? <>{onClear && row("", empty, "", !value, onClear)}<T size={14} semi quiet style={{ paddingHorizontal: 16, paddingTop: 10 }}>{t("location_districts")}</T></> : undefined}
        renderItem={({ item: l }) => { const [name, ...rest] = l[lang].split(", "); return row(l.id, name, rest.join(", "), l.id === value?.id, () => onPick(l)); }} />
    </SafeAreaView>
  );
}
