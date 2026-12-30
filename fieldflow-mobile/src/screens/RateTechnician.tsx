import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { api, type Job } from "../api";
import { useForm } from "../hooks";
import { useI18n } from "../i18n";
import { C } from "../theme";
import { Btn, FormField, H2, Labelled, Notice, Panel, Stars, Submit, T } from "../ui";

/** Shown to the customer once the job is done. */
export function RateTechnician({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const { t, num } = useI18n();
  const [editing, setEditing] = useState(!job.rating);
  const form = useForm({ stars: { required: true, initial: job.rating ? String(job.rating.stars) : "" }, comment: { initial: job.rating?.comment ?? "" } }, async (v) => {
    await api.rate(job.id, Number(v.stars), v.comment || undefined);
    await reload();
    setEditing(false);
  });

  if (!editing && job.rating) {
    return (
      <Panel>
        <H2>{t("your_rating")}</H2>
        <Stars value={job.rating.stars} />
        {job.rating.comment && <T>{job.rating.comment}</T>}
        <Notice>{t("rating_saved")}</Notice>
        <Btn small label={t("change_rating")} onPress={() => setEditing(true)} />
      </Panel>
    );
  }
  return (
    <Panel attention>
      <Labelled label={t("rate_technician", { name: job.technician_name ?? "" })} error={form.errors.stars}>
        <View style={{ flexDirection: "row" }} accessibilityRole="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: form.values.stars === String(n) }} style={{ padding: 6 }}
              accessibilityLabel={n === 1 ? t("stars_one") : t("stars_n", { n: num(n) })} onPress={() => form.set("stars", String(n))}>
              <Ionicons size={36} name={n <= Number(form.values.stars) ? "star" : "star-outline"} color={n <= Number(form.values.stars) ? C.star : C.border} />
            </Pressable>
          ))}
        </View>
      </Labelled>
      <FormField form={form} name="comment" label={t("rating_comment")} multiline maxLength={1000} />
      <Submit form={form} label={t("send_rating")} />
    </Panel>
  );
}
