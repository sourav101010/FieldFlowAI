import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { api, CATEGORIES, type Category } from "../api";
import { ACCOUNTS, type Account } from "../accounts";
import { ART } from "../art";
import { askAi } from "../assistant";
import { useAuth } from "../auth";
import { useLoad } from "../hooks";
import { LocationPicker } from "../LocationPicker";
import { DHAKA, savedLocation } from "../locations";
import { MapButton } from "../MapPicker";
import { PLANS } from "../plans";
import { useI18n, type TextKey } from "../i18n";
import { Icon, type IconName } from "../icons";
import { categoryKey, useTitle } from "../ui";
import { showSection } from "../sections";
import { SignUpMenu } from "../signup";
import { CustomerPlan, PlanFeatures, PlanTitle } from "./Plan";

const SERVICES = ["electrical", "plumbing", "ac", "gas", "appliance", "painting"] as const;
const HERO_WORK = ["electrical", "ac", "gas", "appliance"] as const; // photos beside the plumbing one
const STEPS: { icon: IconName; photo: string; title: TextKey; text: TextKey }[] = [
  { icon: "list", photo: "request", title: "land_s1", text: "land_s1t" },
  { icon: "tag", photo: "compare", title: "land_s2", text: "land_s2t" },
  { icon: "person", photo: "arrive", title: "land_s3", text: "land_s3t" },
  { icon: "spark", photo: "draft", title: "land_s4", text: "land_s4t" },
  { icon: "shield", photo: "review", title: "land_s5", text: "land_s5t" },
  { icon: "star", photo: "pay", title: "land_s6", text: "land_s6t" },
];
const PROBLEMS = [1, 2, 3, 4] as const;
const PROBLEM_ICONS: IconName[] = ["list", "pin", "clock", "tag"];
const MENU: [string, TextKey][] = [["services", "nav_services"], ["how", "nav_how"], ["plans", "nav_plans"], ["earn", "nav_earn"], ["business", "nav_business"], ["about", "nav_about"]];

const registerFor = (as: Account, next?: Record<string, string>) =>
  `/register?${new URLSearchParams({ as, ...(next && { next: `/request?${new URLSearchParams(next)}` }) })}`;

/** Someone who picks a kind of work signs in as a customer; the request form then has it filled in. */
const signInFor = (category: Category) => `/sign-in?${new URLSearchParams({ as: "customer", next: `/request?${new URLSearchParams({ category })}` })}`;

const Photo = ({ name, className }: { name: string; className?: string }) =>
  <img className={className} src={`/photos/${name}.jpg`} alt="" loading={name === "hero" || name in ART ? "eager" : "lazy"} />;

function Section({ id, title, children, intro }: { id?: string; title: TextKey; children: ReactNode; intro?: TextKey }) {
  const { t } = useI18n();
  return <section id={id} className="land-section"><h2>{t(title)}</h2>{intro && <p className="quiet intro">{t(intro)}</p>}{children}</section>;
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
  const [wanted, setWanted] = useState<Record<string, string>>(); // what "Get prices" was pressed for
  const plansAt = useRef<HTMLDivElement>(null);
  useTitle("FieldFlow");

  function request(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    savedLocation.set(place); // the request form starts with it
    const next: Record<string, string> = {};
    for (const k of ["category", "title", "address"]) { const v = String(f.get(k) ?? "").trim(); if (v && !(k === "address" && v === place[lang])) next[k] = v; }
    setWanted(next);
    // The plans, with this job on top of them. It waits until the job is drawn.
    requestAnimationFrame(() => { showSection("plans"); plansAt.current?.focus({ preventScroll: true }); });
  }
  function toSection(e: MouseEvent<HTMLAnchorElement>, id: string) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab or window
    e.preventDefault();
    history.replaceState(history.state, "", `#${id}`);
    showSection(id);
  }
  useEffect(() => { // opened with a link such as /#plans
    if (location.hash) requestAnimationFrame(() => showSection(location.hash.slice(1), false));
  }, []);
  const language = <button type="button" className="nav-pill" lang={lang === "bn" ? "en" : "bn"} onClick={switchLanguage}><Icon name="globe" size={16} />{t("switch_language")}</button>;

  return (
    <div className="land">
      <header className="land-top">
        <div className="land-bar">
          <Link to="/" className="brand">FieldFlow</Link>
          <nav className={menu ? "open" : ""} onClick={() => setMenu(false)}>{MENU.map(([id, key]) => <a key={id} className="nav-pill" href={`#${id}`} onClick={(e) => toSection(e, id)}>{t(key)}</a>)}</nav>
          <div className="land-who">
            {language}
            <button type="button" className="nav-pill wide-only" onClick={() => askAi()}>{t("nav_help")}</button>
            <Link className="nav-pill" to="/sign-in">{t("log_in")}</Link>
            <SignUpMenu />
            <button type="button" className="nav-pill menu-button" aria-expanded={menu} aria-label={t("menu")} onClick={() => setMenu(!menu)}>☰</button>
          </div>
        </div>
      </header>

      <main className="land-main">
        <section className="hero">
          <div>
            <div className="place"><LocationPicker value={place} empty="" onPick={(l) => { setPlace(l); savedLocation.set(l); }} /></div>
            <h1>{t("land_h1")}</h1>
            <form onSubmit={request} className="ask">
              <label className="pick"><Icon name="clock" /><span className="sr">{t("category")}</span>
                <select name="category" defaultValue=""><option value="">{t("category")}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t(categoryKey(c))}</option>)}</select></label>
              <div className="stops-form">
                <label><i className="dot" /><input name="title" maxLength={200} placeholder={t("land_what")} aria-label={t("land_what")} /></label>
                <div className="stop"><label><i className="square" /><input name="address" maxLength={255} placeholder={t("land_where")} aria-label={t("land_where")} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
                  <MapButton onPick={(a, l) => { setAddress(a || l[lang]); setPlace(l); savedLocation.set(l); }} /></div>
              </div>
              <div className="row"><button className="btn primary">{t("land_see")}</button><Link className="under" to="/sign-in">{t("land_activity")}</Link></div>
            </form>
          </div>
          <div className="hero-photos">
            <div className="hero-photo">
              <Photo name="hero" /><span className="photo-tag">{t(categoryKey("plumbing"))}</span>
              <div className="float-bar"><span>{t("land_ready")}</span><button type="button" className="btn primary round-btn" onClick={() => askAi()}>✦ {t("ai_open")}</button></div>
            </div>
            <ul>
              {HERO_WORK.map((c) => (
                <li key={c}><Link to={signInFor(c)}><Photo name={c} /><span className="photo-tag">{t(categoryKey(c))}</span></Link></li>
              ))}
            </ul>
          </div>
        </section>

        <Section id="services" title="land_explore">
          <ul className="explore">
            {SERVICES.map((c) => (
              <li key={c}>
                <div><h3>{t(categoryKey(c))}</h3><p>{t(`land_${c}`)}</p>
                  <Link className="btn primary small round-btn whole" to={signInFor(c)} aria-label={`${t("land_details")}: ${t(categoryKey(c))}`}>{t("land_details")}</Link></div>
                {ART[c]}
              </li>
            ))}
          </ul>
        </Section>

        <Section id="how" title="land_how">
          <ul className="steps-row">
            {STEPS.slice(page * 3, page * 3 + 3).map((s) => (
              <li key={s.photo}><div className="overlap"><Photo name={s.photo} /><span className="tile"><Icon name={s.icon} size={28} /></span></div><h3>{t(s.title)}</h3><p>{t(s.text)}</p></li>
            ))}
          </ul>
          <div className="turn">
            <span aria-live="polite">{num(page + 1)}/{num(2)}</span>
            <button type="button" className="round" aria-label={t("previous")} disabled={page === 0} onClick={() => setPage(0)}>‹</button>
            <button type="button" className="round" aria-label={t("next")} disabled={page === 1} onClick={() => setPage(1)}>›</button>
          </div>
        </Section>

        <section id="about" className="land-section pair">
          <div><h2>{t("land_vision_h")}</h2><p>{t("land_vision_t")}</p>
            <button type="button" className="btn primary round-btn" onClick={() => askAi(t("ai_q1"))}>✦ {t("ai_q1")}</button></div>
          <Photo name="vision" />
        </section>

        <Section title="land_problem_h" intro="land_problem_t">
          <ul className="problems">
            {PROBLEMS.map((n) => (
              <li key={n}><span className="tile"><Icon name={PROBLEM_ICONS[n - 1]} size={24} /></span>
                <h3>{t(`land_p${n}`)}</h3><p>{t(`land_p${n}t`)}</p>
                <p className="solved"><strong>{t("land_solution")}:</strong> {t(`land_p${n}s`)}</p></li>
            ))}
          </ul>
        </Section>

        <Section id="plans" title="land_plans_h" intro="land_plans_t">
          <div ref={plansAt} tabIndex={-1} className="wanted" aria-live="polite">
            {wanted && (
              <div className="card">
                <div><strong>{[t("land_prices"), [wanted.title, wanted.category && t(categoryKey(wanted.category as Category))].filter(Boolean).join(", ")].filter(Boolean).join(": ")}</strong>
                  <p className="where"><Icon name="pin" size={16} /> {[wanted.address, place[lang]].filter((x, i, all) => x && all.indexOf(x) === i).join(", ")}</p>
                  <p>{t("land_prices_t")}</p></div>
                <Link className="btn primary" to={registerFor("customer", wanted)}>{t("land_post")}</Link>
              </div>
            )}
          </div>
          <ul className="plan-cards five">
            <CustomerPlan><Link className="btn act" to={registerFor("customer", wanted)}>{t("sign_up")}</Link></CustomerPlan>
            {(plans.data ?? PLANS).map((p) => (
              <li key={p.plan} className="card plan-card"><PlanTitle info={p} /><PlanFeatures info={p} />
                <Link className="btn act" to={registerFor(p.plan === "free" ? "solo" : p.plan)}>{t("sign_up")}</Link></li>
            ))}
          </ul>
        </Section>

        <Section id="earn" title="land_earn_h">
          <ul className="earn">
            <li><Photo name="earn" className="framed" /><h3>{t("land_earn")}</h3><p>{t("land_earn_t")}</p><Link className="under" to={registerFor("solo")}>{t("land_earn_go")}</Link></li>
            <li><Photo name="team" /><h3>{t("land_team_h")}</h3><p>{t("land_team_t")}</p><Link className="under" to="/join">{t("join_team")}</Link></li>
          </ul>
        </Section>

        <section id="business" className="land-section pair biz">
          <div className="arch"><Photo name="business" /><div><span><Icon name="team" size={40} /></span><span><Icon name="chart" size={40} /></span><span><Icon name="list" size={40} /></span></div></div>
          <div><h2>{t("land_biz_h")}</h2><p>{t("land_biz_t")}</p><Link className="btn primary" to={registerFor("business")}>{t("land_biz_go")}</Link></div>
        </section>

        <Section title="land_app_h">
          <div className="apps">
            <Link to={registerFor("customer")}><span><strong>{t("land_app_c")}</strong>{t("land_app_ct")}</span><Icon name="arrow" size={24} /></Link>
            <Link to={registerFor("solo")}><span><strong>{t("land_app_t")}</strong>{t("land_app_tt")}</span><Icon name="arrow" size={24} /></Link>
          </div>
        </Section>
      </main>

      <footer className="land-foot">
        <p className="brand">FieldFlow</p>
        <button type="button" className="link" onClick={() => askAi()}>{t("ai_open")}</button>
        <div className="foot-cols">
          <div><h3>{t("foot_company")}</h3>{MENU.map(([id, key]) => <a key={id} href={`#${id}`} onClick={(e) => toSection(e, id)}>{t(key)}</a>)}</div>
          <div><h3>{t("foot_product")}</h3>{SERVICES.map((c) => <Link key={c} to={signInFor(c)}>{t(categoryKey(c))}</Link>)}</div>
          <div><h3>{t("foot_people")}</h3>{ACCOUNTS.map((a) => <Link key={a} to={registerFor(a)}>{t(`as_${a}`)}</Link>)}<Link to="/sign-in">{t("log_in")}</Link></div>
        </div>
        <div className="foot-end">{language}<span>{t("foot_note")}</span></div>
      </footer>
    </div>
  );
}
