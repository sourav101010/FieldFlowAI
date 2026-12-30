import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { BackendImage } from "./BackendImage";
import { FONT } from "./theme";

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => [...w][0] ?? "").join("").toUpperCase();
};

/** Someone's profile picture, or their initials. Decoration: it always stands next to the name. */
export function Avatar({ name, picture, size = 40 }: { name: string; picture: number | null | undefined; size?: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [picture]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: "#3a3a3a", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {picture && !failed
        ? <BackendImage path={`/pictures/${picture}`} onError={() => setFailed(true)} style={{ width: size, height: size }} resizeMode="cover" />
        : <Text allowFontScaling={false} style={{ color: "#fff", fontFamily: FONT.bold, fontSize: size * 0.36 }}>{initials(name)}</Text>}
    </View>
  );
}
