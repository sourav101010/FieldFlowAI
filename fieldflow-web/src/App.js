import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect } from "react";
import { Link, matchPath, Navigate, NavLink, Outlet, Route, Routes, useLocation, useSearchParams } from "react-router";
import { accountLabel, ownerWorks } from "./accounts";
import { Avatar } from "./avatar";
import { useAuth } from "./auth";
import { useI18n } from "./i18n";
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
const NAV = {
    owner: [["/overview", "overview"], ["/open", "open_jobs"], ["/bids", "team_bids"], ["/team", "team"], ["/plan", "plan"], ["/payments", "payments"]],
    technician: [["/open", "open_jobs"], ["/jobs", "my_jobs"], ["/bids", "my_bids"], ["/profile", "my_profile"], ["/plan", "plan"]],
    customer: [["/jobs", "my_jobs"], ["/request", "request_job"], ["/plan", "plan"]],
    admin: [["/jobs", "jobs"], ["/users", "users"], ["/businesses", "businesses"], ["/payments", "payments"], ["/services", "services"]],
};
/** Each kind of account has its own menu. */
function navFor(user) {
    if (user.is_solo)
        return [...NAV.technician, ["/payments", "payments"]];
    if (user.role === "owner") {
        const menu = user.is_team ? NAV.owner : NAV.owner.map(([to, key]) => [to, to === "/team" ? "technicians" : to === "/bids" ? "technicians_bids" : key]);
        return ownerWorks(user) ? [...menu, ["/jobs?mine=1", "my_jobs"], ["/profile", "my_profile"]] : menu;
    }
    return NAV[user.role];
}
const EVERYONE = ["owner", "technician", "customer", "admin"];
const PAGES = [
    { path: "/overview", roles: ["owner"], page: _jsx(Overview, {}) },
    { path: "/jobs", roles: EVERYONE, page: _jsx(Jobs, {}) },
    { path: "/jobs/new", roles: ["owner"], page: _jsx(NewJob, {}) },
    { path: "/request", roles: ["customer"], page: _jsx(NewJob, {}) },
    { path: "/jobs/:id", roles: EVERYONE, page: _jsx(JobDetail, {}) },
    { path: "/open", roles: ["technician", "owner"], page: _jsx(OpenJobs, {}) },
    { path: "/open/:id", roles: ["technician", "owner"], page: _jsx(OpenJobDetail, {}) },
    { path: "/notifications", roles: EVERYONE, page: _jsx(Notifications, {}) },
    { path: "/profile", roles: ["technician", "owner"], page: _jsx(MyProfile, {}) },
    { path: "/account", roles: EVERYONE, page: _jsx(MyAccount, {}) },
    { path: "/technicians/:id", roles: EVERYONE, page: _jsx(TechnicianProfile, {}) },
    { path: "/bids", roles: ["technician", "owner"], page: _jsx(Bids, {}) },
    { path: "/team", roles: ["owner"], page: _jsx(Team, {}) },
    { path: "/plan", roles: ["owner", "technician", "customer"], page: _jsx(Plan, {}) },
    { path: "/payments", roles: ["owner", "technician", "admin"], page: _jsx(Payments, {}) },
    { path: "/payments/:id", roles: EVERYONE, page: _jsx(PaymentResult, {}) },
    { path: "/services", roles: ["admin"], page: _jsx(Services, {}) },
    { path: "/users", roles: ["admin"], page: _jsx(AdminUsers, {}) },
    { path: "/businesses", roles: ["admin"], page: _jsx(AdminBusinesses, {}) },
];
function canOpen(role, address) {
    const pathname = address.split(/[?#]/)[0];
    // "/jobs/new" also fits "/jobs/:id", so the first match in the list decides.
    return PAGES.find((p) => matchPath(p.path, pathname))?.roles.includes(role) ?? false;
}
export function LanguageButton() {
    const { t, lang } = useI18n();
    const { switchLanguage } = useAuth();
    return (_jsx("button", { type: "button", className: "lang", lang: lang === "bn" ? "en" : "bn", onClick: switchLanguage, children: t("switch_language") }));
}
function Shell() {
    const { t } = useI18n();
    const { user, signedOut, signOut, refresh } = useAuth();
    const { pathname, search } = useLocation();
    const canChange = user?.role === "technician" || user?.role === "owner";
    useEffect(() => {
        if (canChange)
            refresh().catch(() => { }); // taken off the team, or a new plan made the account a Team or a Business
    }, [pathname, canChange]);
    if (!user) {
        if (pathname === "/")
            return _jsx(Landing, {});
        // After a deliberate sign-out the next person starts fresh; otherwise come back to this page.
        const next = signedOut || pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
        return _jsx(Navigate, { to: `/sign-in${next}`, replace: true });
    }
    if (!user.phone)
        return _jsx(AddPhone, {});
    return (_jsxs(WithNotifications, { children: [_jsxs("header", { className: "topbar", children: [_jsx(Link, { to: "/", className: "brand", children: "FieldFlow" }), _jsx("nav", { children: navFor(user).map(([to, key]) => _jsx(NavLink, { to: to, children: t(key) }, to)) }), _jsxs("div", { className: "who", children: [_jsx(Link, { className: "me-icon", to: "/account", "aria-label": t("my_account"), children: _jsx(Avatar, { name: user.full_name, picture: user.picture_id, size: 36 }) }), _jsxs("span", { children: [_jsx(Link, { className: "me", to: "/account", title: t("my_account"), children: user.full_name }), _jsx("small", { children: t(accountLabel(user)) })] }), _jsx(NotificationBell, {}), _jsx(LanguageButton, {}), _jsx("button", { type: "button", className: "lang", onClick: signOut, children: t("sign_out") })] })] }), _jsx("main", { children: _jsx(Outlet, {}) }), _jsx(NotificationToast, {})] }, user.id));
}
function Only({ roles, children }) {
    const { user } = useAuth();
    return user && roles.includes(user.role) ? children : _jsx(NotFound, {});
}
/** Signed-in people skip the sign-in pages and go where they were heading, if their role can open it. */
function Guest({ children }) {
    const { user } = useAuth();
    const next = useSearchParams()[0].get("next") ?? "/";
    const { state } = useLocation();
    if (!user)
        return children;
    if (state?.invite && user.is_solo)
        return _jsx(Navigate, { to: `/join#token=${state.invite}`, replace: true });
    return _jsx(Navigate, { to: canOpen(user.role, next) ? next : "/", replace: true });
}
function Home() {
    const { user } = useAuth();
    return _jsx(Navigate, { to: NAV[user.role][0][0], replace: true });
}
function NotFound() {
    const { t } = useI18n();
    return _jsxs(_Fragment, { children: [_jsx(PageHead, { title: t("not_found") }), _jsx(Link, { to: "/", children: t("back_to_start") })] });
}
export function App() {
    const { user } = useAuth();
    return (_jsxs(_Fragment, { children: [_jsxs(Routes, { children: [_jsx(Route, { path: "/sign-in", element: _jsx(Guest, { children: _jsx(SignIn, {}) }) }), _jsx(Route, { path: "/register", element: _jsx(Guest, { children: _jsx(Register, {}) }) }), _jsx(Route, { path: "/join", element: _jsx(Join, {}) }), _jsxs(Route, { element: _jsx(Shell, {}), children: [_jsx(Route, { index: true, element: _jsx(Home, {}) }), PAGES.map(({ path, roles, page }) => (_jsx(Route, { path: path, element: _jsx(Only, { roles: roles, children: page }) }, path))), _jsx(Route, { path: "*", element: _jsx(NotFound, {}) })] })] }), _jsx(ScrollTop, {}), _jsx(BackendOff, {}), _jsx(Assistant, {}, user?.id ?? "guest")] }));
}
