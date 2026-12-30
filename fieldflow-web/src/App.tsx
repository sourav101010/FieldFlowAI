import { useEffect, type ReactNode } from "react";
import { Link, matchPath, Navigate, NavLink, Outlet, Route, Routes, useLocation, useSearchParams } from "react-router";
import type { Role, User } from "./api";
import { accountLabel, ownerWorks } from "./accounts";
import { Avatar } from "./avatar";
import { useAuth } from "./auth";
import { useI18n, type TextKey } from "./i18n";
import { Assistant } from "./assistant";
import { AdminBusinesses, AdminUsers } from "./pages/Admin";
import { Bids } from "./pages/Bids";
import { Landing } from "./pages/Landing";
import { JobDetail } from "./pages/JobDetail";
import { Jobs } from "./pages/Jobs";
import { NewJob } from "./pages/NewJob";
import { OpenJobDetail, OpenJobs } from "./pages/OpenJobs";
import { MyAccount, MyProfile, TechnicianProfile } from "./pages/Profile";
import { NotificationBell, Notifications, NotificationToast, WithNotifications } from "./pages/Notifications";
import { Overview } from "./pages/Overview";
import { PaymentResult, Payments } from "./pages/Payments";
import { Plan } from "./pages/Plan";
import { AddPhone, Join, Register, SignIn } from "./pages/SignIn";
import { ScrollTop } from "./ScrollTop";
import { BackendOff } from "./BackendOff";
import { Services } from "./pages/Services";
import { Team } from "./pages/Team";
import { PageHead } from "./ui";

const NAV: Record<Role, [string, TextKey][]> = {
  owner: [["/overview", "overview"], ["/open", "open_jobs"], ["/bids", "team_bids"], ["/team", "team"], ["/plan", "plan"], ["/payments", "payments"]],
  technician: [["/open", "open_jobs"], ["/jobs", "my_jobs"], ["/bids", "my_bids"], ["/profile", "my_profile"], ["/plan", "plan"]],
  customer: [["/jobs", "my_jobs"], ["/request", "request_job"], ["/plan", "plan"]],
  admin: [["/jobs", "jobs"], ["/users", "users"], ["/businesses", "businesses"], ["/payments", "payments"], ["/services", "services"]],
};

/** Each kind of account has its own menu. */
function navFor(user: User): [string, TextKey][] {
  if (user.is_solo) return [...NAV.technician, ["/payments", "payments"]];
  if (user.role === "owner") {
    const menu: [string, TextKey][] = user.is_team ? NAV.owner : NAV.owner.map(([to, key]) => [to, to === "/team" ? "technicians" : to === "/bids" ? "technicians_bids" : key]);
    return ownerWorks(user) ? [...menu, ["/jobs?mine=1", "my_jobs"], ["/profile", "my_profile"]] : menu;
  }
  return NAV[user.role];
}

const EVERYONE: Role[] = ["owner", "technician", "customer", "admin"];
const PAGES: { path: string; roles: Role[]; page: ReactNode }[] = [
  { path: "/overview", roles: ["owner"], page: <Overview /> },
  { path: "/jobs", roles: EVERYONE, page: <Jobs /> },
  { path: "/jobs/new", roles: ["owner"], page: <NewJob /> },
  { path: "/request", roles: ["customer"], page: <NewJob /> },
  { path: "/jobs/:id", roles: EVERYONE, page: <JobDetail /> },
  { path: "/open", roles: ["technician", "owner"], page: <OpenJobs /> },
  { path: "/open/:id", roles: ["technician", "owner"], page: <OpenJobDetail /> },
  { path: "/notifications", roles: EVERYONE, page: <Notifications /> },
  { path: "/profile", roles: ["technician", "owner"], page: <MyProfile /> },
  { path: "/account", roles: EVERYONE, page: <MyAccount /> },
  { path: "/technicians/:id", roles: EVERYONE, page: <TechnicianProfile /> },
  { path: "/bids", roles: ["technician", "owner"], page: <Bids /> },
  { path: "/team", roles: ["owner"], page: <Team /> },
  { path: "/plan", roles: ["owner", "technician", "customer"], page: <Plan /> },
  { path: "/payments", roles: ["owner", "technician", "admin"], page: <Payments /> },
  { path: "/payments/:id", roles: EVERYONE, page: <PaymentResult /> },
  { path: "/services", roles: ["admin"], page: <Services /> },
  { path: "/users", roles: ["admin"], page: <AdminUsers /> },
  { path: "/businesses", roles: ["admin"], page: <AdminBusinesses /> },
];

function canOpen(role: Role, address: string) {
  const pathname = address.split(/[?#]/)[0];
  // "/jobs/new" also fits "/jobs/:id", so the first match in the list decides.
  return PAGES.find((p) => matchPath(p.path, pathname))?.roles.includes(role) ?? false;
}

export function LanguageButton() {
  const { t, lang } = useI18n();
  const { switchLanguage } = useAuth();
  return (
    <button type="button" className="lang" lang={lang === "bn" ? "en" : "bn"} onClick={switchLanguage}>
      {t("switch_language")}
    </button>
  );
}

function Shell() {
  const { t } = useI18n();
  const { user, signedOut, signOut, refresh } = useAuth();
  const { pathname, search } = useLocation();
  const canChange = user?.role === "technician" || user?.role === "owner";
  useEffect(() => {
    if (canChange) refresh().catch(() => {}); // taken off the team, or a new plan made the account a Team or a Business
  }, [pathname, canChange]);
  if (!user) {
    if (pathname === "/") return <Landing />;
    // After a deliberate sign-out the next person starts fresh; otherwise come back to this page.
    const next = signedOut || pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return <Navigate to={`/sign-in${next}`} replace />;
  }
  if (!user.phone) return <AddPhone />;
  return (
    <WithNotifications key={user.id}>
      <header className="topbar">
        <Link to="/" className="brand">FieldFlow</Link>
        <nav>{navFor(user).map(([to, key]) => <NavLink key={to} to={to}>{t(key)}</NavLink>)}</nav>
        <div className="who">
          <Link className="me-icon" to="/account" aria-label={t("my_account")}><Avatar name={user.full_name} picture={user.picture_id} size={36} /></Link>
          <span><Link className="me" to="/account" title={t("my_account")}>{user.full_name}</Link><small>{t(accountLabel(user))}</small></span>
          
          <NotificationBell />
          <LanguageButton />
          <button type="button" className="lang" onClick={signOut}>{t("sign_out")}</button>
        </div>
      </header>
      <main><Outlet /></main>
      <NotificationToast />
    </WithNotifications>
  );
}

function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? children : <NotFound />;
}

/** Signed-in people skip the sign-in pages and go where they were heading, if their role can open it. */
function Guest({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const next = useSearchParams()[0].get("next") ?? "/";
  const { state } = useLocation();
  if (!user) return children;
  if (state?.invite && user.is_solo) return <Navigate to={`/join#token=${state.invite}`} replace />;
  return <Navigate to={canOpen(user.role, next) ? next : "/"} replace />;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={NAV[user!.role][0][0]} replace />;
}

function NotFound() {
  const { t } = useI18n();
  return <><PageHead title={t("not_found")} /><Link to="/">{t("back_to_start")}</Link></>;
}

export function App() {
  const { user } = useAuth();
  return (
    <>
    <Routes>
      <Route path="/sign-in" element={<Guest><SignIn /></Guest>} />
      <Route path="/register" element={<Guest><Register /></Guest>} />
      <Route path="/join" element={<Join />} />
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        {PAGES.map(({ path, roles, page }) => (
          <Route key={path} path={path} element={<Only roles={roles}>{page}</Only>} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    <ScrollTop />
    <BackendOff />
    <Assistant key={user?.id ?? "guest"} />
    </>
  );
}
