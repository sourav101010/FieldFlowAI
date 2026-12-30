import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api, CATEGORIES } from "../api";
import { ACCOUNTS } from "../accounts";
import { ART } from "../art";
import { askAi } from "../assistant";
import { useAuth } from "../auth";
import { useLoad } from "../hooks";
import { LocationPicker } from "../LocationPicker";
import { DHAKA, savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PLANS } from "../plans";
import { useI18n } from "../i18n";
import { Icon } from "../icons";
import { categoryKey, useTitle } from "../ui";
import { showSection } from "../sections";
import { SignUpMenu } from "../signup";
import { CustomerPlan, PlanFeatures, PlanTitle } from "./Plan";
const SERVICES = ["electrical", "plumbing", "ac", "gas", "appliance", "painting"];
const HERO_WORK = ["electrical", "ac", "gas", "appliance"]; // photos beside the plumbing one
const STEPS = [
    { icon: "list", photo: "request", title: "land_s1", text: "land_s1t" },
    { icon: "tag", photo: "compare", title: "land_s2", text: "land_s2t" },
    { icon: "person", photo: "arrive", title: "land_s3", text: "land_s3t" },
    { icon: "spark", photo: "draft", title: "land_s4", text: "land_s4t" },
    { icon: "shield", photo: "review", title: "land_s5", text: "land_s5t" },
    { icon: "star", photo: "pay", title: "land_s6", text: "land_s6t" },
];
const PROBLEMS = [1, 2, 3, 4];
const PROBLEM_ICONS = ["list", "pin", "clock", "tag"];
const MENU = [["services", "nav_services"], ["how", "nav_how"], ["plans", "nav_plans"], ["earn", "nav_earn"], ["business", "nav_business"], ["about", "nav_about"]];
const registerFor = (as, next) => `/register?${new URLSearchParams({ as, ...(next && { next: `/request?${new URLSearchParams(next)}` }) })}`;
/** Someone who picks a kind of work signs in as a customer; the request form then has it filled in. */
const signInFor = (category) => `/sign-in?${new URLSearchParams({ as: "customer", next: `/request?${new URLSearchParams({ category })}` })}`;
const Photo = ({ name, className }) => _jsx("img", { className: className, src: `/photos/${name}.jpg`, alt: "", loading: name === "hero" || name in ART ? "eager" : "lazy" });
function Section({ id, title, children, intro }) {
    const { t } = useI18n();
    return _jsxs("section", { id: id, className: "land-section", children: [_jsx("h2", { children: t(title) }), intro && _jsx("p", { className: "quiet intro", children: t(intro) }), children] });
}
/** The front page for people who have not signed in. */
export function Landing() {
    const { t, num, lang } = useI18n();
    const { switchLanguage } = useAuth();
    const plans = useLoad(() => api.plans(), []);
    const [page, setPage] = useState(0);
    const [menu, setMenu] = useState(false);
    const [place, setPlace] = useState(() => savedLocation.get() ?? DHAKA);
    const [address, setAddress] = useState("");
    const [wanted, setWanted] = useState(); // what "Get prices" was pressed for
    const plansAt = useRef(null);
    useTitle("FieldFlow");
    function request(e) {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        savedLocation.set(place); // the request form starts with it
        const next = {};
        for (const k of ["category", "title", "address"]) {
            const v = String(f.get(k) ?? "").trim();
            if (v && !(k === "address" && v === place[lang]))
                next[k] = v;
        }
        setWanted(next);
        // The plans, with this job on top of them. It waits until the job is drawn.
        requestAnimationFrame(() => { showSection("plans"); plansAt.current?.focus({ preventScroll: true }); });
    }
    function toSection(e, id) {
        if (e.ctrlKey || e.metaKey || e.shiftKey)
            return; // a new tab or window
        e.preventDefault();
        history.replaceState(history.state, "", `#${id}`);
        showSection(id);
    }
    useEffect(() => {
        if (location.hash)
            requestAnimationFrame(() => showSection(location.hash.slice(1), false));
    }, []);
    const language = _jsxs("button", { type: "button", className: "nav-pill", lang: lang === "bn" ? "en" : "bn", onClick: switchLanguage, children: [_jsx(Icon, { name: "globe", size: 16 }), t("switch_language")] });
    return (_jsxs("div", { className: "land", children: [_jsx("header", { className: "land-top", children: _jsxs("div", { className: "land-bar", children: [_jsx(Link, { to: "/", className: "brand", children: "FieldFlow" }), _jsx("nav", { className: menu ? "open" : "", onClick: () => setMenu(false), children: MENU.map(([id, key]) => _jsx("a", { className: "nav-pill", href: `#${id}`, onClick: (e) => toSection(e, id), children: t(key) }, id)) }), _jsxs("div", { className: "land-who", children: [language, _jsx("button", { type: "button", className: "nav-pill wide-only", onClick: () => askAi(), children: t("nav_help") }), _jsx(Link, { className: "nav-pill", to: "/sign-in", children: t("log_in") }), _jsx(SignUpMenu, {}), _jsx("button", { type: "button", className: "nav-pill menu-button", "aria-expanded": menu, "aria-label": t("menu"), onClick: () => setMenu(!menu), children: "\u2630" })] })] }) }), _jsxs("main", { className: "land-main", children: [_jsxs("section", { className: "hero", children: [_jsxs("div", { children: [_jsx("div", { className: "place", children: _jsx(LocationPicker, { value: place, empty: "", onPick: (l) => { setPlace(l); savedLocation.set(l); } }) }), _jsx("h1", { children: t("land_h1") }), _jsxs("form", { onSubmit: request, className: "ask", children: [_jsxs("label", { className: "pick", children: [_jsx(Icon, { name: "clock" }), _jsx("span", { className: "sr", children: t("category") }), _jsxs("select", { name: "category", defaultValue: "", children: [_jsx("option", { value: "", children: t("category") }), CATEGORIES.map((c) => _jsx("option", { value: c, children: t(categoryKey(c)) }, c))] })] }), _jsxs("div", { className: "stops-form", children: [_jsxs("label", { children: [_jsx("i", { className: "dot" }), _jsx("input", { name: "title", maxLength: 200, placeholder: t("land_what"), "aria-label": t("land_what") })] }), _jsxs("div", { className: "stop", children: [_jsxs("label", { children: [_jsx("i", { className: "square" }), _jsx("input", { name: "address", maxLength: 255, placeholder: t("land_where"), "aria-label": t("land_where"), value: address, onChange: (e) => setAddress(e.target.value) })] }), _jsx(MapButton, { onPick: (a, l) => { setAddress(a || l[lang]); setPlace(l); savedLocation.set(l); } })] })] }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn primary", children: t("land_see") }), _jsx(Link, { className: "under", to: "/sign-in", children: t("land_activity") })] })] })] }), _jsxs("div", { className: "hero-photos", children: [_jsxs("div", { className: "hero-photo", children: [_jsx(Photo, { name: "hero" }), _jsx("span", { className: "photo-tag", children: t(categoryKey("plumbing")) }), _jsxs("div", { className: "float-bar", children: [_jsx("span", { children: t("land_ready") }), _jsxs("button", { type: "button", className: "btn primary round-btn", onClick: () => askAi(), children: ["\u2726 ", t("ai_open")] })] })] }), _jsx("ul", { children: HERO_WORK.map((c) => (_jsx("li", { children: _jsxs(Link, { to: signInFor(c), children: [_jsx(Photo, { name: c }), _jsx("span", { className: "photo-tag", children: t(categoryKey(c)) })] }) }, c))) })] })] }), _jsx(Section, { id: "services", title: "land_explore", children: _jsx("ul", { className: "explore", children: SERVICES.map((c) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("h3", { children: t(categoryKey(c)) }), _jsx("p", { children: t(`land_${c}`) }), _jsx(Link, { className: "btn primary small round-btn whole", to: signInFor(c), "aria-label": `${t("land_details")}: ${t(categoryKey(c))}`, children: t("land_details") })] }), ART[c]] }, c))) }) }), _jsxs(Section, { id: "how", title: "land_how", children: [_jsx("ul", { className: "steps-row", children: STEPS.slice(page * 3, page * 3 + 3).map((s) => (_jsxs("li", { children: [_jsxs("div", { className: "overlap", children: [_jsx(Photo, { name: s.photo }), _jsx("span", { className: "tile", children: _jsx(Icon, { name: s.icon, size: 28 }) })] }), _jsx("h3", { children: t(s.title) }), _jsx("p", { children: t(s.text) })] }, s.photo))) }), _jsxs("div", { className: "turn", children: [_jsxs("span", { "aria-live": "polite", children: [num(page + 1), "/", num(2)] }), _jsx("button", { type: "button", className: "round", "aria-label": t("previous"), disabled: page === 0, onClick: () => setPage(0), children: "\u2039" }), _jsx("button", { type: "button", className: "round", "aria-label": t("next"), disabled: page === 1, onClick: () => setPage(1), children: "\u203A" })] })] }), _jsxs("section", { id: "about", className: "land-section pair", children: [_jsxs("div", { children: [_jsx("h2", { children: t("land_vision_h") }), _jsx("p", { children: t("land_vision_t") }), _jsxs("button", { type: "button", className: "btn primary round-btn", onClick: () => askAi(t("ai_q1")), children: ["\u2726 ", t("ai_q1")] })] }), _jsx(Photo, { name: "vision" })] }), _jsx(Section, { title: "land_problem_h", intro: "land_problem_t", children: _jsx("ul", { className: "problems", children: PROBLEMS.map((n) => (_jsxs("li", { children: [_jsx("span", { className: "tile", children: _jsx(Icon, { name: PROBLEM_ICONS[n - 1], size: 24 }) }), _jsx("h3", { children: t(`land_p${n}`) }), _jsx("p", { children: t(`land_p${n}t`) }), _jsxs("p", { className: "solved", children: [_jsxs("strong", { children: [t("land_solution"), ":"] }), " ", t(`land_p${n}s`)] })] }, n))) }) }), _jsxs(Section, { id: "plans", title: "land_plans_h", intro: "land_plans_t", children: [_jsx("div", { ref: plansAt, tabIndex: -1, className: "wanted", "aria-live": "polite", children: wanted && (_jsxs("div", { className: "card", children: [_jsxs("div", { children: [_jsx("strong", { children: [t("land_prices"), [wanted.title, wanted.category && t(categoryKey(wanted.category))].filter(Boolean).join(", ")].filter(Boolean).join(": ") }), _jsxs("p", { className: "where", children: [_jsx(Icon, { name: "pin", size: 16 }), " ", [wanted.address, place[lang]].filter((x, i, all) => x && all.indexOf(x) === i).join(", ")] }), _jsx("p", { children: t("land_prices_t") })] }), _jsx(Link, { className: "btn primary", to: registerFor("customer", wanted), children: t("land_post") })] })) }), _jsxs("ul", { className: "plan-cards five", children: [_jsx(CustomerPlan, { children: _jsx(Link, { className: "btn act", to: registerFor("customer", wanted), children: t("sign_up") }) }), (plans.data ?? PLANS).map((p) => (_jsxs("li", { className: "card plan-card", children: [_jsx(PlanTitle, { info: p }), _jsx(PlanFeatures, { info: p }), _jsx(Link, { className: "btn act", to: registerFor(p.plan === "free" ? "solo" : p.plan), children: t("sign_up") })] }, p.plan)))] })] }), _jsx(Section, { id: "earn", title: "land_earn_h", children: _jsxs("ul", { className: "earn", children: [_jsxs("li", { children: [_jsx(Photo, { name: "earn", className: "framed" }), _jsx("h3", { children: t("land_earn") }), _jsx("p", { children: t("land_earn_t") }), _jsx(Link, { className: "under", to: registerFor("solo"), children: t("land_earn_go") })] }), _jsxs("li", { children: [_jsx(Photo, { name: "team" }), _jsx("h3", { children: t("land_team_h") }), _jsx("p", { children: t("land_team_t") }), _jsx(Link, { className: "under", to: "/join", children: t("join_team") })] })] }) }), _jsxs("section", { id: "business", className: "land-section pair biz", children: [_jsxs("div", { className: "arch", children: [_jsx(Photo, { name: "business" }), _jsxs("div", { children: [_jsx("span", { children: _jsx(Icon, { name: "team", size: 40 }) }), _jsx("span", { children: _jsx(Icon, { name: "chart", size: 40 }) }), _jsx("span", { children: _jsx(Icon, { name: "list", size: 40 }) })] })] }), _jsxs("div", { children: [_jsx("h2", { children: t("land_biz_h") }), _jsx("p", { children: t("land_biz_t") }), _jsx(Link, { className: "btn primary", to: registerFor("business"), children: t("land_biz_go") })] })] }), _jsx(Section, { title: "land_app_h", children: _jsxs("div", { className: "apps", children: [_jsxs(Link, { to: registerFor("customer"), children: [_jsxs("span", { children: [_jsx("strong", { children: t("land_app_c") }), t("land_app_ct")] }), _jsx(Icon, { name: "arrow", size: 24 })] }), _jsxs(Link, { to: registerFor("solo"), children: [_jsxs("span", { children: [_jsx("strong", { children: t("land_app_t") }), t("land_app_tt")] }), _jsx(Icon, { name: "arrow", size: 24 })] })] }) })] }), _jsxs("footer", { className: "land-foot", children: [_jsx("p", { className: "brand", children: "FieldFlow" }), _jsx("button", { type: "button", className: "link", onClick: () => askAi(), children: t("ai_open") }), _jsxs("div", { className: "foot-cols", children: [_jsxs("div", { children: [_jsx("h3", { children: t("foot_company") }), MENU.map(([id, key]) => _jsx("a", { href: `#${id}`, onClick: (e) => toSection(e, id), children: t(key) }, id))] }), _jsxs("div", { children: [_jsx("h3", { children: t("foot_product") }), SERVICES.map((c) => _jsx(Link, { to: signInFor(c), children: t(categoryKey(c)) }, c))] }), _jsxs("div", { children: [_jsx("h3", { children: t("foot_people") }), ACCOUNTS.map((a) => _jsx(Link, { to: registerFor(a), children: t(`as_${a}`) }, a)), _jsx(Link, { to: "/sign-in", children: t("log_in") })] })] }), _jsxs("div", { className: "foot-end", children: [language, _jsx("span", { children: t("foot_note") })] })] })] }));
}
