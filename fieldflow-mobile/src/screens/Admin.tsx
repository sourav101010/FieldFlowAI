import { useState } from "react";
import { View } from "react-native";
import { accountLabel } from "../accounts";
import { api, type Business, type Plan, type Role } from "../api";
import { useAuth } from "../auth";
import { useAction, useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { Badge, Chips, ConfirmButton, Empty, Filters, H2, Hint, Item, Loaded, Notice, Pager, Panel, Problem, Row, Screen, T } from "../ui";
import { PlanState } from "./Plan";

const PAGE = 50;
const ROLES: Role[] = ["owner", "technician", "customer", "admin"];
/** The plans that fit this account, plus the one it is on. */
const plansFor = (b: Business): Plan[] => [...new Set<Plan>(["free", ...(b.is_solo ? ["solo" as const] : ["team" as const, "business" as const]), b.plan])];

export function AdminUsers() {
  const { t } = useI18n();
  const { user: me } = useAuth();
  const [role, setRole] = useState<Role | "all">("all");
  const [page, setPage] = useState(0);
  const users = useLoad(() => api.users({ role: role === "all" ? undefined : role, limit: PAGE + 1, offset: page * PAGE }), [role, page]);
  return (
    <Screen reload={users.reload}>
      <Filters value={role} onPick={(r) => { setRole(r); setPage(0); }}
        options={[{ value: "all" as const, label: t("all") }, ...ROLES.map((r) => ({ value: r, label: t(`role_${r}`) }))]} />
      <Loaded from={users}>
        {(list) => (
          <>
            {list.length === 0 ? <Empty>{t("no_users")}</Empty> : (
              <Panel>
                {list.slice(0, PAGE).map((u, i) => (
                  <Item key={u.id} first={i === 0}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Avatar name={u.full_name} picture={u.picture_id} /><View style={{ flex: 1 }}><T semi>{u.full_name}</T><Hint>{u.email}</Hint></View></View>
                    <Row><T>{t(accountLabel(u))}</T><Badge tone={u.is_active ? "good" : "bad"}>{t(u.is_active ? "active" : "blocked")}</Badge></Row>
                    {u.id !== me!.id && (
                      <ConfirmButton key={String(u.is_active)} small label={t(u.is_active ? "block" : "unblock")}
                        onConfirm={async () => { await api.setUserActive(u.id, !u.is_active); await users.reload(); }} />
                    )}
                  </Item>
                ))}
              </Panel>
            )}
            <Pager page={page} hasNext={list.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

export function AdminBusinesses() {
  const { t, num, money, date } = useI18n();
  const requests = useLoad(() => api.planRequests(), []);
  const businesses = useLoad(() => api.businesses(), []);
  const [saved, setSaved] = useState<Business>();
  const { error, run } = useAction();
  const reload = () => Promise.all([businesses.reload(), requests.reload()]);
  const change = (id: number, plan: Plan) => run(async () => {
    setSaved(undefined);
    setSaved(await api.setPlan(id, plan));
    await reload();
  });
  const decide = (id: number, decision: "approve" | "decline") => api.decidePlanRequest(id, decision).finally(reload);
  return (
    <Screen reload={reload}>
      <Panel attention={!!requests.data?.length}>
        <H2>{t("plan_requests")}</H2>
        <Loaded from={requests}>
          {(list) => list.length === 0 ? <T quiet>{t("no_plan_requests")}</T> : list.map((r, i) => (
            <Item key={r.id} first={i === 0}>
              <View>
                <T semi>{r.business_name}</T>
                <Hint>{t(r.is_solo ? "as_solo" : r.is_team ? "as_team" : "as_business")}</Hint>
                <Hint>{date(r.created_at)}</Hint>
              </View>
              <T>{t(`plan_${r.plan}`)}, {t("plan_per_month", { price: `${money(r.price_bdt)} + VAT` })}</T>
              <ConfirmButton primary small label={t("plan_turn_on")} note={t("plan_turn_on_note")} onConfirm={() => decide(r.id, "approve")} />
              <ConfirmButton small label={t("reject")} onConfirm={() => decide(r.id, "decline")} />
            </Item>
          ))}
        </Loaded>
      </Panel>
      {saved && <Notice>{t("plan_saved", { name: saved.name, plan: t(`plan_${saved.plan}`) })}</Notice>}
      <Problem error={error} />
      <Loaded from={businesses}>
        {(list) => list.length === 0 ? <Empty>{t("no_businesses")}</Empty> : list.map((b) => (
          <Panel key={b.id}>
            <View>
              <T semi>{b.name}</T>
              <Hint>{t("business_no")}: {num(b.id)} · {t(b.is_solo ? "as_solo" : b.is_team ? "as_team" : "as_business")}</Hint>
              <Hint>{t("created")}: {date(b.created_at)}</Hint>
            </View>
            <PlanState business={b} />
            <PlanChoice business={b} change={change} />
            {b.plan !== "free" && (
              <ConfirmButton key={b.plan_expires_at} small label={t("plan_add_days")} note={t("plan_turn_on_note")}
                onConfirm={async () => { await api.setPlan(b.id, b.plan); await businesses.reload(); }} />
            )}
          </Panel>
        ))}
      </Loaded>
    </Screen>
  );
}

/** A tap is easy to make by accident on a phone, so a new plan is confirmed first. */
function PlanChoice({ business: b, change }: { business: Business; change: (id: number, plan: Plan) => Promise<void> }) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<Plan>(b.plan);
  return (
    <>
      <Chips label={`${t("plan")}: ${b.name}`} value={picked} onPick={setPicked} options={plansFor(b).map((p) => ({ value: p, label: t(`plan_${p}`) }))} />
      {picked !== b.plan && <ConfirmButton key={picked} primary small label={`${t("plan")}: ${t(`plan_${picked}`)}`} onConfirm={() => change(b.id, picked)} />}
    </>
  );
}
