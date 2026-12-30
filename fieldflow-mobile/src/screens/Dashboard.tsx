import { View } from "react-native";
import { api } from "../api";
import { useGo } from "../go";
import { useLoad } from "../hooks";
import { useI18n } from "../i18n";
import { ALL_STATUSES, Btn, H2, Hint, Item, Loaded, Notice, Panel, statusKey, T } from "../ui";
import { C } from "../theme";

/** The whole company in numbers. The Team and Business plans have it; others see where to get it. */
export function DashboardPanel({ on }: { on: boolean }) {
  const { t } = useI18n();
  const go = useGo();
  if (on) return <Numbers />;
  return <Notice><T>{t("dash_locked")}</T><Btn small label={t("plan_choose")} onPress={() => go.to("Plan")} /></Notice>;
}

function Tile({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={{ flexBasis: wide ? "46%" : "30%", flexGrow: 1, padding: 12, borderRadius: 12, backgroundColor: C.card, justifyContent: "space-between" }}>
      <Hint>{label}</Hint><T size={24} bold>{value}</T>
    </View>
  );
}

function Numbers() {
  const { t, num, money } = useI18n();
  const data = useLoad(() => api.dashboard(), []);
  return (
    <>
      <H2>{t("dashboard")}</H2>
      <Loaded from={data}>
        {(d) => (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {ALL_STATUSES.map((s) => <Tile key={s} label={t(statusKey(s))} value={num(d.jobs_by_status[s])} />)}
              <Tile wide label={t("dash_earned")} value={money(d.earned_this_month_bdt)} />
              <Tile wide label={t("dash_unpaid")} value={num(d.waiting_payment)} />
              <Tile wide label={t("dash_rating")} value={d.rating_average === null ? "–" : `★ ${num(d.rating_average)}`} />
            </View>
            {d.technicians.length > 0 && (
              <Panel>
                {d.technicians.map((x, i) => (
                  <Item key={x.id} first={i === 0}>
                    <T semi>{x.full_name}</T>
                    <Hint>{t("dash_active")}: {num(x.active_jobs)} · {t("dash_done")}: {num(x.completed_jobs)}{x.rating_average === null ? "" : ` · ★ ${num(x.rating_average)}`}</Hint>
                  </Item>
                ))}
              </Panel>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}
