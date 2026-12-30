import { useHeaderHeight } from "@react-navigation/elements";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useState, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BidStatus, Category, Job, JobStatus, QuoteStatus, TrackRecord } from "./api";
import { useAuth } from "./auth";
import { Avatar } from "./Avatar";
import { useGo } from "./go";
import { useAction, type Form } from "./hooks";
import { whereIs } from "./locations";
import { useI18n, type TextKey } from "./i18n";
import { C, FONT, RADIUS } from "./theme";

export const STATUSES: JobStatus[] = ["new", "assigned", "on_the_way", "in_progress", "completed"];
/** Every status a list can be filtered by. A cancelled job leaves the five stops. */
export const ALL_STATUSES: JobStatus[] = [...STATUSES, "cancelled"];
export const categoryKey = (c: Category) => `cat_${c}` as TextKey;
export const statusKey = (s: JobStatus) => `status_${s}` as TextKey;

// ---------- text ----------
type TProps = TextProps & { size?: number; bold?: boolean; semi?: boolean; quiet?: boolean; color?: string };
export function T({ size = 16, bold, semi, quiet, color, style, ...rest }: TProps) {
  return (
    <Text {...rest} style={[{
      fontFamily: bold ? FONT.bold : semi ? FONT.semibold : FONT.regular,
      fontSize: size, lineHeight: Math.round(size * 1.45), color: color ?? (quiet ? C.muted : C.ink),
    }, style]} />
  );
}
export const H1 = (p: TProps) => <T size={24} bold accessibilityRole="header" {...p} />;
export const H2 = (p: TProps) => <T size={18} semi accessibilityRole="header" {...p} />;
export const Hint = (p: TProps) => <T size={14} quiet {...p} />;
export const Link = ({ onPress, style, ...p }: TProps) =>
  <T semi color={C.greenBright} accessibilityRole="link" onPress={onPress} style={[{ paddingVertical: 4 }, style]} {...p} />;

// ---------- layout ----------
/** One scrolling page. Pulling down loads it again. */
export function Screen({ children, reload, scroll }: { children: ReactNode; reload?: () => Promise<unknown>; scroll?: Ref<ScrollViewInstance> }) {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [pulling, setPulling] = useState(false);
  async function pull() {
    setPulling(true);
    try { await reload!(); } finally { setPulling(false); }
  }
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1, backgroundColor: C.ground }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 32 + insets.bottom, gap: 16 }}
        refreshControl={reload && <RefreshControl refreshing={pulling} onRefresh={pull} colors={[C.greenBright]} tintColor={C.greenBright} />}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Panel({ children, attention, style }: { children: ReactNode; attention?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.panel, attention && s.attention, style]}>{children}</View>;
}
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.row, style]}>{children}</View>;

/** Entries under each other with a line between them. */
export function Item({ children, first }: { children: ReactNode; first?: boolean }) {
  return <View style={[s.item, first && { borderTopWidth: 0, paddingTop: 0 }]}>{children}</View>;
}

/** A label with its value, as in the details of a job. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 0 }}>
      <Hint>{label}</Hint>
      {typeof children === "string" ? <T>{children}</T> : children}
    </View>
  );
}

// ---------- messages ----------
export function Notice({ children, bad }: { children: ReactNode; bad?: boolean }) {
  return (
    <View style={[s.notice, bad && { backgroundColor: C.redPale }]} accessibilityLiveRegion="polite" accessibilityRole={bad ? "alert" : undefined}>
      {typeof children === "string" ? <T color={bad ? C.redInk : C.ink}>{children}</T> : children}
    </View>
  );
}
export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t, errorText } = useI18n();
  if (!error) return null;
  return (
    <Notice bad>
      <T color={C.redInk}>{errorText(error)}</T>
      {retry && <Btn small label={t("try_again")} onPress={retry} />}
    </Notice>
  );
}
export function Loading() {
  const { t } = useI18n();
  return <ActivityIndicator style={{ padding: 24 }} color={C.greenBright} accessibilityLabel={t("loading")} />;
}
export function Empty({ children }: { children: string }) {
  return <View style={s.empty}><T quiet style={{ textAlign: "center" }}>{children}</T></View>;
}

/** Shows loading and error states, then the content once data has arrived. */
export function Loaded<D>({ from, children }: {
  from: { data: D | undefined; error: unknown; reload: () => void }; children: (data: D) => ReactNode;
}) {
  return (
    <>
      <Problem error={from.error} retry={from.reload} />
      {from.data !== undefined ? children(from.data) : !from.error && <Loading />}
    </>
  );
}

// ---------- buttons ----------
interface BtnProps { label: string; onPress: () => void; primary?: boolean; small?: boolean; disabled?: boolean; busy?: boolean; name?: string; icon?: keyof typeof Ionicons.glyphMap }
export function Btn({ label, onPress, primary, small, disabled, busy, name, icon }: BtnProps) {
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name ?? (icon && label)} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      android_ripple={{ color: primary ? "#00000033" : "#ffffff22" }}
      style={[s.btn, small && s.btnSmall, primary && s.btnPrimary, off && { opacity: 0.5 }]}>
      {busy && <ActivityIndicator size="small" color={primary ? C.onAccent : C.greenBright} />}
      {icon && !busy && <Ionicons name={icon} size={18} color={primary ? C.onAccent : C.ink} />}
      <T semi size={small ? 15 : 16} color={primary ? C.onAccent : C.ink} style={{ textAlign: "center", flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

/** For steps that can't be undone: the first tap asks, the second acts. */
export function ConfirmButton({ label, text, note, no, children, onConfirm, primary, small }: {
  label: string; text?: string; note?: string; /** what the "no" button says */ no?: string; children?: ReactNode; primary?: boolean; small?: boolean; /** answering false keeps the question open, for example when an amount is missing */
  onConfirm: () => Promise<unknown>;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!asking) return <Btn label={text ?? label} name={label} primary={primary} small={small} onPress={() => setAsking(true)} />;
  return (
    <View style={s.confirm}>
      <T semi>{label}?</T>
      {note ? <T>{note}</T> : null}
      {children}
      <Row>
        <Btn primary small label={t("confirm")} busy={busy} onPress={() => run(async () => { if ((await onConfirm()) !== false) setAsking(false); })} />
        <Btn small label={no ?? t("cancel")} disabled={busy} onPress={() => setAsking(false)} />
      </Row>
      <Problem error={error} />
    </View>
  );
}

// ---------- forms ----------
export function Labelled({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <T semi>{label}</T>
      {children}
      {error ? <T size={14} color={C.red} accessibilityLiveRegion="polite">{error}</T> : hint ? <Hint>{hint}</Hint> : null}
    </View>
  );
}
export function Input({ bad, multiline, style, ...rest }: TextInputProps & { bad?: boolean }) {
  return (
    <TextInput multiline={multiline} placeholderTextColor={C.muted} keyboardAppearance="dark" selectionColor={C.greenBright} {...rest}
      style={[s.input, multiline && { minHeight: 96, textAlignVertical: "top" }, bad && { borderColor: C.red }, style]} />
  );
}
type FieldProps = Omit<TextInputProps, "value" | "onChange" | "onChangeText"> & {
  label: string; hint?: string; error?: string; value: string; onChange: (text: string) => void;
};
export function Field({ label, hint, error, onChange, ...rest }: FieldProps) {
  return <Labelled label={label} hint={hint} error={error}><Input accessibilityLabel={label} bad={!!error} onChangeText={onChange} {...rest} /></Labelled>;
}
/** A field that belongs to a form made with useForm. */
export function FormField<K extends string>({ form, name, ...rest }: Omit<FieldProps, "value" | "onChange" | "error"> & { form: Form<K>; name: K }) {
  return <Field value={form.values[name]} onChange={(v) => form.set(name, v)} error={form.errors[name]} {...rest} />;
}
export const EMAIL: TextInputProps = { keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false };
export function Submit<K extends string>({ form, label }: { form: Form<K>; label: string }) {
  const { t } = useI18n();
  return (
    <>
      <Problem error={form.error} />
      {form.invalid && <T size={14} color={C.red}>{t("check_fields")}</T>}
      <Btn primary label={label} busy={form.busy} onPress={form.send} />
    </>
  );
}

/** Pick one of a few options, laid out as chips. */
export function Chips<V extends string | number>({ options, value, onPick, label }: {
  options: { value: V; label: string }[]; value: V | undefined; onPick: (value: V) => void; label?: string;
}) {
  return (
    <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onPick(o.value)} style={[s.chip, on && s.chipOn]}>
            <T semi={on} color={on ? C.onAccent : C.ink}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
/** Filters above a list, in one line that scrolls sideways. */
export function Filters<V extends string>({ options, value, onPick }: { options: { value: V; label: string }[]; value: V; onPick: (value: V) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(o.value)} style={[s.filter, on && s.filterOn]}>
            <T semi={on} color={on ? C.onAccent : C.ink}>{o.label}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function CopyBox({ value, share }: { value: string; share?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  async function copy() {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={[s.input, { justifyContent: "center" }]}><T selectable>{value}</T></View>
      <Row>
        <Btn small label={t(copied ? "copied" : "copy")} onPress={() => { copy().catch(() => {}); }} />
        <Btn small label={t("share")} onPress={() => { Share.share({ message: share ?? value }).catch(() => {}); }} />
      </Row>
    </View>
  );
}

export function Pager({ page, hasNext, go }: { page: number; hasNext: boolean; go: (page: number) => void }) {
  const { t, num } = useI18n();
  if (page === 0 && !hasNext) return null;
  return (
    <Row style={{ justifyContent: "center" }}>
      <Btn small label={t("newer")} disabled={page === 0} onPress={() => go(page - 1)} />
      <T>{num(page + 1)}</T>
      <Btn small label={t("older")} disabled={!hasNext} onPress={() => go(page + 1)} />
    </Row>
  );
}

// ---------- jobs ----------
const TONE = { plain: [C.grey, C.ink], wait: [C.marigoldPale, C.marigoldInk], good: [C.greenPale, C.green], bad: [C.redPale, C.redInk] } as const;
export type Tone = keyof typeof TONE;
export const BID_TONE: Record<BidStatus, Tone> = { awaiting_approval: "wait", pending: "wait", accepted: "good", rejected: "plain", not_approved: "plain" };
const QUOTE_TONE: Record<QuoteStatus, Tone> = { draft: "plain", sent: "wait", approved: "good", rejected: "bad" };
export function Badge({ tone = "plain", children }: { tone?: Tone; children: string }) {
  const [backgroundColor, color] = TONE[tone];
  return <View style={[s.badge, { backgroundColor }]}><T size={14} semi color={color}>{children}</T></View>;
}
export function QuoteBadge({ status }: { status: QuoteStatus }) {
  const { t } = useI18n();
  return <Badge tone={QUOTE_TONE[status]}>{t(`quote_${status}`)}</Badge>;
}
export const Tag = ({ children }: { children: string }) => <View style={s.tag}><T size={14} semi color={C.green}>{children}</T></View>;
export const Price = (p: TProps) => <T size={20} bold {...p} />;

/** The five stops of a job. Compact in lists, labelled on the job page. */
export function Route({ status, labelled = false }: { status: JobStatus; labelled?: boolean }) {
  const { t } = useI18n();
  const at = STATUSES.indexOf(status);
  if (status === "cancelled") return labelled ? null : <Badge tone="bad">{t("status_cancelled")}</Badge>;
  if (!labelled) {
    return (
      <View style={{ gap: 5 }}>
        <Row style={{ gap: 3 }}>
          {STATUSES.map((x, i) => <View key={x} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i > at ? C.line : status === "new" ? C.marigold : C.greenBright }} />)}
        </Row>
        <T size={14} semi>{t(statusKey(status))}</T>
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={`${t("progress")}: ${t(statusKey(status))}`}>
      {STATUSES.map((x, i) => {
        const done = i < at || status === "completed", here = !done && i === at;
        return (
          <View key={x} style={{ flexDirection: "row", gap: 12, minHeight: i < STATUSES.length - 1 ? 36 : 22 }}>
            <View style={{ width: 18, alignItems: "center" }}>
              <View style={[s.stop, done && { backgroundColor: C.greenBright, borderColor: C.greenBright }, here && { backgroundColor: C.marigold, borderColor: C.greenBright }]} />
              {i < STATUSES.length - 1 && <View style={{ flex: 1, width: 4, backgroundColor: i < at ? C.greenBright : C.line }} />}
            </View>
            <T semi={here} quiet={!here && !done} style={{ marginTop: -2 }}>{t(statusKey(x))}</T>
          </View>
        );
      })}
    </View>
  );
}

export function useBidCount() {
  const { t, num } = useI18n();
  return (n: number) => (n === 0 ? t("no_bids_yet") : n === 1 ? t("bid_count_one") : t("bid_count", { n: num(n) }));
}

/** A name with a phone number and a button to call it. */
export function Person({ name, picture, phone, open }: { name: string; picture: number | null; phone?: string | null; /** opens the profile */ open?: () => void }) {
  return (
    <Row style={{ gap: 12, justifyContent: "space-between" }}>
      <Avatar name={name} picture={picture} />
      <View style={{ flex: 1 }}>{open ? <Link onPress={open}>{name}</Link> : <T>{name}</T>}{phone ? <Hint>{phone}</Hint> : null}</View>
      {phone ? <Call phone={phone} /> : null}
    </Row>
  );
}

export function Call({ phone }: { phone: string }) {
  const { t } = useI18n();
  return <Btn small icon="call" label={t("call")} onPress={() => { Linking.openURL(`tel:${phone}`).catch(() => {}); }} />;
}

/** Every form that asks for a phone number uses this one, with the rule PHONE. */
export const PHONE = { required: true, phone: true } as const;
export function PhoneField<K extends string>({ form, own = true }: { form: Form<K>; /** false when it is someone else's number */ own?: boolean }) {
  const { t } = useI18n();
  return <FormField form={form} name={"phone" as K} label={t("phone")} hint={t("phone_hint")} placeholder="017XXXXXXXX" keyboardType="phone-pad" maxLength={30} autoComplete={own ? "tel" : "off"} />;
}

export function Stars({ value, size = 18 }: { value: number; size?: number }) {
  const { t, num } = useI18n();
  return (
    <View accessible accessibilityLabel={t("rating_of", { n: num(value) })} style={{ flexDirection: "row" }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons key={n} size={size} color={C.star} name={value >= n - 0.25 ? "star" : value >= n - 0.75 ? "star-half" : "star-outline"} />
      ))}
    </View>
  );
}

/** Average rating and finished jobs. */
export function Record({ of }: { of: TrackRecord }) {
  const { t, num } = useI18n();
  return (
    <Row style={{ gap: 6 }}>
      {of.rating_average === null ? <Hint>{t("no_ratings")}</Hint>
        : <><Ionicons name="star" size={15} color={C.star} /><T size={15} semi>{num(of.rating_average)}</T><Hint>({num(of.rating_count)})</Hint></>}
      <Hint>· {t("completed_count", { n: num(of.completed_jobs) })}</Hint>
    </Row>
  );
}

export function JobRows({ jobs, side }: { jobs: Job[]; side?: (job: Job) => string }) {
  const { t, date, lang } = useI18n();
  const { user } = useAuth();
  const go = useGo();
  return (
    <View style={s.jobRows}>
      {jobs.map((job, i) => (
        <Pressable key={job.id} accessibilityRole="button" onPress={() => go.to("Job", { id: job.id })} android_ripple={{ color: "#ffffff22" }}
          style={[{ padding: 14, gap: 6 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
          <T semi>{job.title}</T>
          <Hint>{t(categoryKey(job.category))}{whereIs(job, lang) ? ` · ${whereIs(job, lang)}` : ""}</Hint>
          <Row style={{ justifyContent: "space-between" }}>
            <Hint>{side?.(job)}</Hint>
            <Hint>{date(job.scheduled_at ?? job.created_at)}</Hint>
          </Row>
          {job.open_payment?.status === "reported" && <Row><Badge tone="wait">{t(user!.role === "customer" ? "pay_reported" : "cash_to_confirm")}</Badge></Row>}
          <Route status={job.status} />
        </Pressable>
      ))}
    </View>
  );
}

/** Accepts Bangla digits and thousands separators as people type them. */
export function toNumber(text: string): number {
  const plain = text.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : NaN;
}
export const isPrice = (n: number) => n > 0 && n <= 99_999_999.99;

const s = StyleSheet.create({
  panel: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS, padding: 16, gap: 12 },
  attention: { borderTopWidth: 4, borderTopColor: C.marigold },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  item: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 8 },
  notice: { backgroundColor: C.greenPale, borderRadius: RADIUS, padding: 12, gap: 8 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: C.greyDark, borderRadius: RADIUS, paddingVertical: 40, paddingHorizontal: 20 },
  btn: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, overflow: "hidden" },
  btnSmall: { minHeight: 42, paddingHorizontal: 14, paddingVertical: 5, alignSelf: "flex-start" },
  btnPrimary: { backgroundColor: C.greenBright, borderColor: C.greenBright },
  confirm: { alignSelf: "stretch", backgroundColor: C.marigoldPale, borderWidth: 1, borderColor: C.marigold, borderRadius: RADIUS, padding: 12, gap: 10 },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS, backgroundColor: C.surface, paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONT.regular, fontSize: 16, color: C.ink } as TextStyle & ViewStyle,
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS, backgroundColor: C.surface },
  chipOn: { backgroundColor: C.greenBright, borderColor: C.greenBright },
  filter: { minHeight: 42, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: C.line, borderRadius: 99, backgroundColor: C.surface },
  filterOn: { backgroundColor: C.green, borderColor: C.green },
  badge: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 2, alignSelf: "flex-start" },
  tag: { borderRadius: 4, paddingHorizontal: 10, paddingVertical: 2, alignSelf: "flex-start", backgroundColor: C.greenPale },
  stop: { width: 18, height: 18, borderRadius: 9, borderWidth: 4, borderColor: C.greyDark, backgroundColor: C.ground },
  jobRows: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS, overflow: "hidden" },
});
