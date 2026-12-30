import { Ionicons } from "@expo/vector-icons";
import * as Gps from "expo-location";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { api, ApiError, type Location } from "./api";
import { useI18n, type TextKey } from "./i18n";
import { server } from "./server";
import { C, FONT } from "./theme";
import { Btn, Hint, Notice, Problem, T } from "./ui";

type Point = { lat: number; lon: number };
type Pick = (address: string, place: Location) => void;

/** The map icon in an address field: finds the person by GPS and lets them move the pin. */
export function MapButton({ onPick, color = C.ink }: { onPick: Pick; color?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t("map_choose")} onPress={() => setOpen(true)} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="location" size={24} color={color} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaProvider>{open && <MapScreen close={() => setOpen(false)} onPick={(a, p) => { setOpen(false); onPick(a, p); }} />}</SafeAreaProvider>
      </Modal>
    </>
  );
}

function MapScreen({ close, onPick }: { close: () => void; onPick: Pick }) {
  const { t, lang } = useI18n();
  const map = useRef<WebView<object>>(null);
  const [point, setPoint] = useState<Point>();
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<TextKey | null>(null);
  const [found, setFound] = useState<{ at: Point; place: Location; street: boolean }>();
  const [address, setAddress] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  const [loads, setLoads] = useState(0);
  const [noMap, setNoMap] = useState(false);
  const reload = () => { setNoMap(false); setLoads((n) => n + 1); setAgain((n) => n + 1); };
  const last = useRef<Point>(undefined); // for a map that opens later than the GPS answers

  const move = (p: Point) => map.current?.injectJavaScript(`window.goTo && goTo(${p.lat}, ${p.lon}); true;`);
  async function gps() {
    setGeoError(null);
    setLocating(true);
    try {
      const { granted } = await Gps.requestForegroundPermissionsAsync();
      if (!granted) return setGeoError("geo_denied");
      const within = (accuracy: Gps.Accuracy, ms: number) => Promise.race([
        Gps.getCurrentPositionAsync({ accuracy }),
        new Promise<never>((_, reject) => { setTimeout(() => reject(new Error("timeout")), ms); }),
      ]);
      // Indoors the satellites are often out of reach: then the place from Wi-Fi and mobile masts, or the last known one.
      const { coords } = await within(Gps.Accuracy.High, 10_000).catch(() => within(Gps.Accuracy.Balanced, 10_000))
        .catch(async (e) => { const old = await Gps.getLastKnownPositionAsync({ maxAge: 600_000 }); if (old) return old; throw e; });
      last.current = { lat: coords.latitude, lon: coords.longitude };
      setPoint(last.current);
      move(last.current);
    } catch { setGeoError("geo_failed"); } finally { setLocating(false); }
  }
  useEffect(() => { gps(); }, []);
  const lat = point?.lat.toFixed(5), lon = point?.lon.toFixed(5);
  useEffect(() => {
    if (!lat || !lon) return;
    let old = false;
    setError(null);
    const at = { lat: +lat, lon: +lon };
    // Waits until the map stands still: the address service allows one question a second.
    const timer = setTimeout(() => {
      api.here(at.lat, at.lon, lang).then(
        (h) => { if (!old) { setFound({ at, place: h.location, street: !!h.address }); setAddress(h.address ?? ""); } },
        (e) => { if (!old) { setFound(undefined); setError(e); } });
    }, 600);
    return () => { old = true; clearTimeout(timer); };
  }, [lat, lon, lang, again]);
  const current = found && lat && lon && found.at.lat === +lat && found.at.lon === +lon ? found : undefined;
  function heard(text: string) {
    let m: any;
    try { m = JSON.parse(text); } catch { return; }
    if (m?.ready) { if (last.current) move(last.current); }
    else if (Number.isFinite(m?.lat) && Number.isFinite(m?.lon)) setPoint({ lat: m.lat, lon: m.lon });
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.ground }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16 }}>
          <T size={20} bold accessibilityRole="header">{t("map_choose")}</T>
          <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={close} style={{ width: 56, height: 56, alignItems: "center", justifyContent: "center" }}><Ionicons name="close" size={26} color={C.ink} /></Pressable>
        </View>
        <WebView<object> key={loads} ref={map} onError={() => setNoMap(true)} source={{ uri: `${server.get()}/map` }} style={{ flex: 1, minHeight: 140 }} originWhitelist={["http://*", "https://*"]}
          applicationNameForUserAgent="FieldFlowAI/1.13" onMessage={(e) => heard(e.nativeEvent.data)} />
        <View style={{ padding: 16, gap: 10 }}>
          <Btn icon="locate" label={t(locating ? "locating" : "map_gps")} busy={locating} onPress={gps} />
          <Hint>{t("map_move")}</Hint>
          {geoError && <Notice bad>{t(geoError)}</Notice>}
          <Problem error={error ?? (noMap ? new ApiError(0, "unreachable") : null)} retry={reload} />
          {point && !error && (
            <>
              <T semi accessibilityLiveRegion="polite">{current ? current.place[lang] : t("map_looking")}</T>
              <TextInput value={address} onChangeText={setAddress} editable={!!current} maxLength={255} placeholder={t("map_address")} placeholderTextColor="#5e5e5e" accessibilityLabel={t("map_address")}
                style={{ minHeight: 52, paddingHorizontal: 16, borderRadius: 10, backgroundColor: "#f3f3f3", color: "#000", fontFamily: FONT.semibold, fontSize: 16 }} />
              {current && !current.street && <Hint>{t("map_no_street")}</Hint>}
              <Btn primary label={t("map_use")} busy={!current} onPress={() => { if (current) onPick(address.trim(), current.place); }} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
