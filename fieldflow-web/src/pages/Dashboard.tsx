import { Link } from "react-router";
import { api } from "../api";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ALL_STATUSES, Loaded, Stars, statusKey } from "../ui";

/** The whole company in numbers. The Team and Business plans have it; others see where to get it. */
export function DashboardPanel({ on }: { on: boolean }) {
  const { t } = useI18n();
  if (on) return <Numbers />;
  return <p className="notice lead">{t("dash_locked")} <Link className="btn small" to="/plan">{t("plan_choose")}</Link></p>;
}

function Numbers() {
  const { t, num, money } = useI18n();
  const data = useLoad(() => api.dashboard(), []);
  return (
    <section className="dash">
      <h2>{t("dashboard")}</h2>
      <Loaded from={data}>
        {(d) => (
          <>
            <dl className="tiles">
              {ALL_STATUSES.map((s) => <div key={s}><dt>{t(statusKey(s))}</dt><dd>{num(d.jobs_by_status[s])}</dd></div>)}
            </dl>
            <dl className="tiles wide-tiles">
              <div><dt>{t("dash_earned")}</dt><dd>{money(d.earned_this_month_bdt)}</dd></div>
              <div><dt>{t("dash_unpaid")}</dt><dd>{num(d.waiting_payment)}</dd></div>
              <div><dt>{t("dash_rating")}</dt><dd>{d.rating_average === null ? "–" : <>{num(d.rating_average)} <Stars value={d.rating_average} /></>}</dd></div>
            </dl>
            {d.technicians.length > 0 && (
              <div className="panel scroll">
                <table>
                  <thead><tr><th>{t("technician")}</th><th className="n">{t("dash_active")}</th><th className="n">{t("dash_done")}</th><th className="n">{t("dash_rating")}</th></tr></thead>
                  <tbody>{d.technicians.map((x) => (
                    <tr key={x.id}><td><Link to={`/technicians/${x.id}`}>{x.full_name}</Link></td><td className="n">{num(x.active_jobs)}</td>
                      <td className="n">{num(x.completed_jobs)}</td><td className="n">{x.rating_average === null ? "–" : `★ ${num(x.rating_average)}`}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Loaded>
    </section>
  );
}
