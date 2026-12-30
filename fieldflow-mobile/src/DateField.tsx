import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useI18n } from "./i18n";
import { C, RADIUS } from "./theme";
import { Btn, Labelled, T } from "./ui";

export interface DateFieldProps {
  label: string; hint?: string; error?: string;
  value: Date | null; onChange: (value: Date | null) => void;
  /** asks for a time as well */
  time?: boolean;
  min?: Date; max?: Date;
  /** what the calendar opens on when nothing is chosen yet */
  start?: Date;
  text: (value: Date) => string;
  clearable?: boolean;
}

/** A date, or a date and time, chosen with the phone's own picker. */
export function DateField({ label, hint, error, value, onChange, time, min, max, start, text, clearable }: DateFieldProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false); // iPhone only, where the picker is part of the page
  const from = value ?? start ?? new Date();

  function pick() {
    if (Platform.OS !== "android") return setOpen(!open);
    DateTimePickerAndroid.open({
      value: from, mode: "date", minimumDate: min, maximumDate: max,
      onValueChange: (_, day) => {
        if (!time) return onChange(day);
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), from.getHours(), from.getMinutes());
        DateTimePickerAndroid.open({ value: at, mode: "time", is24Hour: false, onValueChange: (_e, chosen) => {
          onChange(new Date(day.getFullYear(), day.getMonth(), day.getDate(), chosen.getHours(), chosen.getMinutes()));
        } });
      },
    });
  }

  return (
    <Labelled label={label} hint={hint} error={error}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? text(value) : t(time ? "choose_time" : "choose_date")}`} onPress={pick}
        style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: error ? C.red : C.border, borderRadius: RADIUS, backgroundColor: C.surface }}>
        <T quiet={!value}>{value ? text(value) : t(time ? "choose_time" : "choose_date")}</T>
      </Pressable>
      {open && Platform.OS === "ios" && (
        <DateTimePicker value={from} mode={time ? "datetime" : "date"} display="spinner" minimumDate={min} maximumDate={max} onValueChange={(_, d) => onChange(d)} />
      )}
      {clearable && value && <View style={{ marginTop: 4 }}><Btn small label={t("clear")} onPress={() => onChange(null)} /></View>}
    </Labelled>
  );
}
