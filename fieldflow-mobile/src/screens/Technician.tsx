import { View } from "react-native";
import { api } from "../api";
import type { Params } from "../go";
import { useLoad } from "../hooks";
import { Avatar } from "../Avatar";
import { useI18n } from "../i18n";
import { Gallery } from "../photos";
import { categoryKey, Fact, H1, H2, Hint, Item, Loaded, Panel, Record, Screen, Stars, T } from "../ui";

/** What customers see before choosing a technician. */
export function Technician({ route }: { route: { params: Params["Technician"] } }) {
  const { id } = route.params;
  const { t, num, date } = useI18n();
  const profile = useLoad(() => api.profile(id), [id]);
  return (
    <Screen reload={profile.reload}>
      <Loaded from={profile}>
        {(p) => (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}><Avatar name={p.full_name} picture={p.picture_id} size={84} /><View style={{ flex: 1, gap: 4 }}><H1>{p.full_name}</H1><Record of={p} /></View></View>
            <Panel>
              <Fact label={t("age")}>{p.age === null ? t("not_given") : t("age_years", { n: num(p.age) })}</Fact>
              <Fact label={t("gender")}>{p.gender ? t(`gender_${p.gender}`) : t("not_given")}</Fact>
              <Fact label={t("service_area")}>{p.service_area ?? t("not_given")}</Fact>
              <Fact label={t("business_name")}>{p.business_name ?? "–"}</Fact>
            </Panel>
            <Panel>
              <H2>{t("certificates")}</H2>
              {p.photos.length ? <Gallery base={`/technicians/${p.id}/photos`} photos={p.photos} /> : <T quiet>{t("no_certificates")}</T>}
            </Panel>
            <Panel>
              <H2>{t("reviews")}</H2>
              {p.reviews.length === 0 ? <T quiet>{t("no_ratings")}</T> : p.reviews.map((r, i) => (
                <Item key={i} first={i === 0}>
                  <Stars value={r.stars} />
                  {r.comment && <T>{r.comment}</T>}
                  <Hint>{t(categoryKey(r.category))} · {date(r.created_at)}</Hint>
                </Item>
              ))}
            </Panel>
          </>
        )}
      </Loaded>
    </Screen>
  );
}
