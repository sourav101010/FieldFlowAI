import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNavigationContainerRef, DefaultTheme, NavigationContainer, StackActions } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, type ComponentType } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { User } from "./api";
import { useAuth } from "./auth";
import { useGo, type Params, type TabParams } from "./go";
import { useI18n, type TextKey } from "./i18n";
import { NotificationBanner, NotificationBell, targetOf, WithNotifications } from "./notifications";
import { savedDraft } from "./locations";
import { Services } from "./screens/Services";
import { AdminBusinesses, AdminUsers } from "./screens/Admin";
import { Assistant } from "./screens/Assistant";
import { Bids } from "./screens/Bids";
import { AddPhone, Join, LanguageButton, Register, ServerScreen, SignIn } from "./screens/Guest";
import { JobScreen } from "./screens/Job";
import { Jobs } from "./screens/Jobs";
import { More } from "./screens/More";
import { MyAccount, MyProfile } from "./screens/MyProfile";
import { NewJob } from "./screens/NewJob";
import { Notifications } from "./screens/Notifications";
import { OpenJobs, OpenJobScreen } from "./screens/OpenJobs";
import { Overview } from "./screens/Overview";
import { PaymentResult, Payments } from "./screens/Payments";
import { Plan } from "./screens/Plan";
import { Team } from "./screens/Team";
import { Technician } from "./screens/Technician";
import { Welcome } from "./screens/Welcome";
import { C, FONT } from "./theme";

const Stack = createNativeStackNavigator<Params>();
const Tab = createBottomTabNavigator<TabParams>();

type Icon = keyof typeof Ionicons.glyphMap;
interface TabInfo { name: keyof TabParams; page: ComponentType; icon: Icon; title: TextKey; short?: TextKey }
const MORE: TabInfo = { name: "More", page: More, icon: "menu", title: "more" };

function tabsFor(user: User): TabInfo[] {
  const jobs: TabInfo = { name: "Jobs", page: Jobs, icon: "briefcase", title: user.role === "owner" || user.role === "admin" ? "jobs" : "my_jobs" };
  const open: TabInfo = { name: "OpenJobs", page: OpenJobs, icon: "search", title: "open_jobs" };
  switch (user.role) {
    case "owner": return [ // all jobs are one tap away on the overview
      { name: "Overview", page: Overview, icon: "home", title: "overview" }, open,
      { name: "Bids", page: Bids, icon: "pricetags", title: user.is_team ? "team_bids" : "technicians_bids", short: "bids_short" },
      { name: "Crew", page: Team, icon: "people", title: user.is_team ? "team" : "technicians" }, MORE];
    case "technician": return [
      open, jobs, { name: "Bids", page: Bids, icon: "pricetags", title: "my_bids", short: "bids_short" },
      { name: "Profile", page: MyProfile, icon: "person", title: "my_profile", short: "profile_short" }, MORE];
    case "customer": return [jobs, { name: "Request", page: NewJob, icon: "add-circle", title: "request_job", short: "request_short" }, MORE];
    case "admin": return [
      jobs, { name: "Users", page: AdminUsers, icon: "people", title: "users" }, { name: "Businesses", page: AdminBusinesses, icon: "business", title: "businesses" },
      { name: "Payments", page: Payments, icon: "card", title: "payments" }, MORE];
  }
}

const header = {
  headerStyle: { backgroundColor: C.ground },
  headerTintColor: "#fff",
  headerTitleStyle: { fontFamily: FONT.bold, fontSize: 19 },
} as const;

function AiIcon() {
  const { t } = useI18n();
  const go = useGo();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("ai_open")} onPress={() => go.to("Assistant")} hitSlop={4} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name="sparkles" size={22} color={C.ink} />
    </Pressable>
  );
}

function Tabs() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tab.Navigator screenOptions={{
      ...header, headerRight: () => <View style={{ flexDirection: "row", alignItems: "center" }}><AiIcon /><NotificationBell /><LanguageButton light /></View>, tabBarActiveTintColor: C.greenBright, tabBarInactiveTintColor: C.muted,
      tabBarLabelStyle: { fontFamily: FONT.semibold, fontSize: 12, lineHeight: 17 }, tabBarStyle: { height: 62 + bottom, paddingTop: 4 }, tabBarHideOnKeyboard: true,
    }}>
      {tabsFor(user!).map(({ name, page, icon, title, short }) => (
        <Tab.Screen key={name} name={name} component={page}
          options={{ title: t(title), tabBarLabel: t(short ?? title), tabBarIcon: ({ color, focused }) => <Ionicons name={focused || icon === "menu" ? icon : `${icon}-outline` as Icon} size={24} color={color} /> }}
          // Requesting a job is a form of its own, on top of the tabs, so it starts empty each time.
          listeners={name === "Request" ? ({ navigation }) => ({ tabPress: (e) => { e.preventDefault(); navigation.getParent()?.navigate("NewJob"); } }) : undefined} />
      ))}
    </Tab.Navigator>
  );
}

const theme = { ...DefaultTheme, dark: true, colors: { ...DefaultTheme.colors, background: C.ground, card: C.ground, text: C.ink, border: C.line, primary: C.greenBright } };

const navigation = createNavigationContainerRef<Params>();

export function Navigation() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  // Taken off the team meanwhile, or a new plan made the account a Team or a Business.
  const moved = () => { if (user?.role === "technician" || user?.role === "owner") refresh().catch(() => {}); };
  const isCustomer = user?.role === "customer";
  const ready = !!user?.phone;
  useEffect(() => {
    if (!ready || !savedDraft.waiting) return;
    savedDraft.waiting = false;
    if (!isCustomer) return;
    const timer = setTimeout(() => navigation.navigate("NewJob"), 50); // once the signed-in screens are there
    return () => clearTimeout(timer);
  }, [ready, isCustomer]);
  return (
    <WithNotifications>
    <NavigationContainer ref={navigation} theme={theme} onStateChange={moved}>
      <Stack.Navigator screenOptions={{ ...header, headerBackButtonDisplayMode: "minimal" }}>
        {!user ? (
          <Stack.Group navigationKey="guest" screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Welcome" component={Welcome} />
            <Stack.Screen name="SignIn" component={SignIn} />
            <Stack.Screen name="Register" component={Register} />
            <Stack.Screen name="Join" component={Join} />
            <Stack.Screen name="Server" component={ServerScreen} options={{ headerShown: true, title: t("server") }} />
            <Stack.Screen name="Assistant" component={Assistant} options={{ headerShown: true, title: t("ai_name") }} />
          </Stack.Group>
        ) : !user.phone ? (
          <Stack.Screen name="Account" component={AddPhone} options={{ headerShown: false }} />
        ) : (
          <Stack.Group navigationKey={`user-${user.id}`}>
            <Stack.Screen name="Home" component={Tabs} options={{ headerShown: false }} />
            <Stack.Screen name="Job" component={JobScreen} options={{ title: t("jobs") }} />
            <Stack.Screen name="OpenJob" component={OpenJobScreen} options={{ title: t("open_jobs") }} />
            <Stack.Screen name="NewJob" component={NewJob} options={{ title: t(isCustomer ? "request_job" : "new_job") }} />
            <Stack.Screen name="Assistant" component={Assistant} options={{ title: t("ai_name") }} />
            <Stack.Screen name="Notifications" component={Notifications} options={{ title: t("notifications") }} />
            <Stack.Screen name="Technician" component={Technician} options={{ title: t("profile") }} />
            <Stack.Screen name="Team" component={Team} options={{ title: t(user.is_team ? "team" : "technicians") }} />
            <Stack.Screen name="AllJobs" component={Jobs} options={({ route }) => ({ title: t(route.params?.mine ? "my_jobs" : "all_jobs") })} />
            <Stack.Screen name="MyProfile" component={MyProfile} options={{ title: t("my_profile") }} />
            <Stack.Screen name="Plan" component={Plan} options={{ title: t("plan") }} />
            {user.role === "admin" && <Stack.Screen name="Services" component={Services} options={{ title: t("services") }} />}
            <Stack.Screen name="PaymentList" component={Payments} options={{ title: t("payments") }} />
            <Stack.Screen name="PaymentResult" component={PaymentResult} options={{ title: t("payment") }} />
            <Stack.Screen name="Account" component={MyAccount} options={{ title: t("my_account") }} />
            <Stack.Screen name="Join" component={Join} options={{ title: t("join_team") }} />
            <Stack.Screen name="Server" component={ServerScreen} options={{ title: t("server") }} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    <NotificationBanner open={(n) => navigation.dispatch(StackActions.push(...(targetOf(n) ?? ["Notifications" as const])))} />
    </WithNotifications>
  );
}
