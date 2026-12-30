import { useState } from "react";
import { Avatar } from "../avatar";
import { api, type Business, type Plan, type Role } from "../api";
import { accountLabel } from "../accounts";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ConfirmButton, Loaded, PageHead, Pager, Problem } from "../ui";
import { PlanState } from "./Plan";

const PAGE = 50;
const ROLES: Role[] = ["owner", "technician", "customer", "admin"];
/** The plans that fit this account, plus the one it is on. */
const plansFor = (b: Business): Plan[] => [...new Set<Plan>(["free", ...(b.is_solo ? ["solo" as const] : ["team" as const, "business" as const]), b.plan])];

export function AdminUsers() {
  const { t } = useI18n();
  const { user: me } = useAuth();
  const [role, setRole] = useState<Role>();
  const [page, setPage] = useState(0);
  const users = useLoad(() => api.users({ role, limit: PAGE + 1, offset: page * PAGE }), [role, page]);
  return (
    <>
      <PageHead title={t("users")} />
      <div className="filters">
        {[undefined, ...ROLES].map((r) => (
          <button key={r ?? "all"} type="button" aria-pressed={r === role} onClick={() => { setRole(r); setPage(0); }}>
            {t(r ? `role_${r}` : "all")}
          </button>
        ))}
      </div>
      <Loaded from={users}>
        {(list) => (
          <>
            {list.length === 0 ? <p className="empty">{t("no_users")}</p> : (
              <div className="panel scroll">
                <table>
                  <thead><tr><th>{t("full_name")}</th><th>{t("role")}</th><th>{t("account")}</th><th /></tr></thead>
                  <tbody>
                    {list.slice(0, PAGE).map((u) => (
                      <tr key={u.id}>
                        <td><span className="with-avatar"><Avatar name={u.full_name} picture={u.picture_id} size={36} /><span>{u.full_name}<small>{u.email}</small></span></span></td>
                        <td>{t(accountLabel(u))}</td>
                        <td><span className={`badge ${u.is_active ? "q-approved" : "q-rejected"}`}>{t(u.is_active ? "active" : "blocked")}</span></td>
                        <td className="n">
                          {u.id !== me!.id && (
                            <ConfirmButton key={String(u.is_active)} className="btn small" label={t(u.is_active ? "block" : "unblock")}
                              onConfirm={async () => { await api.setUserActive(u.id, !u.is_active); await users.reload(); }} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}

export function AdminBusinesses() {
  const { t, num, money, date } = useI18n();
  const requests = useLoad(() => api.planRequests(), []);
  const businesses = useLoad(() => api.businesses(), []);
  const [saved, setSaved] = useState<Business>();
  const { busy, error, run } = useAction();
  const change = (id: number, plan: Plan) => run(async () => {
    setSaved(undefined);
    setSaved(await api.setPlan(id, plan));
    await Promise.all([businesses.reload(), requests.reload()]);
  });
  const decide = (id: number, decision: "approve" | "decline") =>
    api.decidePlanRequest(id, decision).finally(() => Promise.all([businesses.reload(), requests.reload()]));
  return (
    <>
      <PageHead title={t("businesses")} />
      {saved && <p className="notice" role="status">{t("plan_saved", { name: saved.name, plan: t(`plan_${saved.plan}`) })}</p>}
      <Problem error={error} />
      <section className={`panel lead ${requests.data?.length ? "attention" : ""}`}>
        <h2>{t("plan_requests")}</h2>
        <Loaded from={requests}>
          {(list) => list.length === 0 ? <p className="quiet">{t("no_plan_requests")}</p> : (
            <ul className="plain">
              {list.map((r) => (
                <li key={r.id}>
                  <span><strong>{r.business_name}</strong><small>{t(r.is_solo ? "as_solo" : r.is_team ? "as_team" : "as_business")}</small><small>{date(r.created_at)}</small></span>
                  <span>{t(`plan_${r.plan}`)}, {t("plan_per_month", { price: `${money(r.price_bdt)} + VAT` })}</span>
                  <div className="row">
                    <ConfirmButton className="btn primary small" label={t("plan_turn_on")} note={t("plan_turn_on_note")}
                      onConfirm={() => decide(r.id, "approve")} />
                    <ConfirmButton className="btn small" label={t("reject")} onConfirm={() => decide(r.id, "decline")} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </section>
      <Loaded from={businesses}>
        {(list) => list.length === 0 ? <p className="empty">{t("no_businesses")}</p> : (
          <div className="panel scroll">
            <table>
              <thead><tr><th>{t("business_no")}</th><th>{t("business_name")}</th><th>{t("created")}</th><th>{t("plan")}</th><th>{t("plan_expiry")}</th><th /></tr></thead>
              <tbody>
                {list.map((b) => (
                  <tr key={b.id}>
                    <td>{num(b.id)}</td><td>{b.name}<small>{t(b.is_solo ? "as_solo" : b.is_team ? "as_team" : "as_business")}</small></td><td>{date(b.created_at)}</td>
                    <td>
                      <select aria-label={`${t("plan")}: ${b.name}`} value={b.plan} disabled={busy}
                        onChange={(e) => change(b.id, e.target.value as Plan)}>
                        {plansFor(b).map((p) => <option key={p} value={p}>{t(`plan_${p}`)}</option>)}
                      </select>
                    </td>
                    <td><PlanState business={b} /></td>
                    <td className="n">
                      {b.plan !== "free" && (
                        <ConfirmButton key={b.plan_expires_at} className="btn small" label={t("plan_add_days")} note={t("plan_turn_on_note")}
                          onConfirm={async () => { await api.setPlan(b.id, b.plan); await businesses.reload(); }} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loaded>
    </>
  );
}
