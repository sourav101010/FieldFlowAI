import { AnekBangla_400Regular } from "@expo-google-fonts/anek-bangla/400Regular";
import { AnekBangla_600SemiBold } from "@expo-google-fonts/anek-bangla/600SemiBold";
import { AnekBangla_700Bold } from "@expo-google-fonts/anek-bangla/700Bold";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "./src/auth";
import { I18nProvider } from "./src/i18n";
import { Navigation } from "./src/Navigation";

export default function App() {
  const [ready, failed] = useFonts({ AnekBangla_400Regular, AnekBangla_600SemiBold, AnekBangla_700Bold, ...Ionicons.font });
  if (!ready && !failed) return null; // without the fonts the phone's own Bangla letters are used
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <I18nProvider>
        <AuthProvider>
          <Navigation />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
