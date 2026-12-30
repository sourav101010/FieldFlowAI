import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { pageOf } from "../accounts";
import { api, type Notification } from "../api";
import { useAuth } from "../auth";
import { NEWS, useAction, useLoad } from "../hooks";
import { useI18n, type TextKey } from "../i18n";
import { Loaded, PageHead, Pager, Problem, useUnreadTitle } from "../ui";

const PAGE = 20;
const TOAST_MS = 12_000;
const CHECK_MS = 8_000;

/** The sentence for a notification, in the reader's language. */
function useSentence() {
  const { t, num, date } = useI18n();
  const { user } = useAuth();
  return (n: Notification) => {
    const aboutMyBid = user!.role === "technician" && (n.kind === "bid_accepted" || n.kind === "bid_declined");
    return t(`notif_${n.kind}${aboutMyBid ? "_mine" : ""}` as TextKey, {
      name: n.kind === "rated" ? num(Number(n.name)) : n.name ?? "",
      when: n.kind === "visit_set" && n.name ? date(n.name) : "",
      job: n.kind.startsWith("plan_") ? t(`plan_${n.job_title}` as TextKey) : n.job_title,
    });
  };
}

function linkOf(n: Notification): string | null {
  const page = pageOf(n);
  return page === "job" ? `/jobs/${n.job_id}` : page === "bid" ? `/open/${n.job_id}` : page === "requests" ? "/businesses" : page && `/${page}`;
}

interface Inbox { unread: number; toasts: Notification[]; hideToast: (id: number) => void; reload: () => Promise<void> }
const Ctx = createContext<Inbox>({ unread: 0, toasts: [], hideToast: () => {}, reload: async () => {} });

const canAlert = () => "Notification" in window; // missing on plain http addresses other than localhost

/** Looks for new notifications every few seconds, on every page, also while another tab is in front. */
export function WithNotifications({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const seen = useRef<number | null>(null);
  const latest = useRef(0);
  const navigate = useNavigate();
  const sentence = useRef(useSentence());
  sentence.current = useSentence();
  useUnreadTitle(unread);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    const data = await api.notifications({ limit: 20 }).catch(() => null); // no connection: the next check tries again
    if (!data || mine !== latest.current) return;
    setUnread(data.unread);
    // What was already there on arrival only shows as a number on the bell.
    const fresh = seen.current === null ? [] : data.items.filter((n) => n.id > seen.current! && !n.read);
    seen.current = Math.max(seen.current ?? 0, data.items[0]?.id ?? 0);
    if (!fresh.length) return;
    setToasts((old) => [...fresh, ...old].slice(0, 3));
    window.dispatchEvent(new Event(NEWS));
    if (document.visibilityState === "hidden" && canAlert() && window.Notification.permission === "granted") {
      for (const n of fresh.slice(0, 3)) {
        const alert = new window.Notification("FieldFlow", { body: sentence.current(n), tag: `fieldflow-${n.id}` });
        alert.onclick = () => { window.focus(); alert.close(); api.readNotification(n.id).then(reload, () => {}); navigate(linkOf(n) ?? "/notifications"); };
      }
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(reload, CHECK_MS);
    const whenVisible = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", whenVisible);
    window.addEventListener("online", reload);
    return () => {
      latest.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
      window.removeEventListener("online", reload);
    };
  }, [reload]);
  const hideToast = useCallback((id: number) => setToasts((old) => old.filter((n) => n.id !== id)), []);
  return <Ctx.Provider value={{ unread, toasts, hideToast, reload }}>{children}</Ctx.Provider>;
}

export function NotificationBell() {
  const { t, num } = useI18n();
  const { unread } = useContext(Ctx);
  return (
    <Link to="/notifications" className="bell" title={t("notifications")}
      aria-label={unread ? t("notifications_unread", { n: num(unread) }) : t("notifications")}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 8h-17C3.5 16 6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0" />
      </svg>
      {unread > 0 && <b>{unread > 99 ? `${num(99)}+` : num(unread)}</b>}
    </Link>
  );
}

/** Shown for a few seconds when something new arrives while the site is open. A bid to approve stays until it is closed. */
export function NotificationToast() {
  const { toasts } = useContext(Ctx);
  return <div className="toast-area" role="status">{toasts.map((n) => <Toast key={n.id} n={n} />)}</div>;
}

function Toast({ n }: { n: Notification }) {
  const { t } = useI18n();
  const { hideToast, reload } = useContext(Ctx);
  const sentence = useSentence();
  useEffect(() => {
    if (n.kind === "bid_needs_approval") return;
    const timer = setTimeout(() => hideToast(n.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [n.id]);
  return (
    <div className="toast">
      <Link to={linkOf(n) ?? "/notifications"} onClick={() => { hideToast(n.id); api.readNotification(n.id).then(reload, () => {}); }}>{sentence(n)}</Link>
      <button type="button" className="btn small" onClick={() => hideToast(n.id)}>{t("close")}</button>
    </div>
  );
}

/** Lets the computer itself show notifications while FieldFlow is behind another tab or window. */
function AlertSwitch() {
  const { t } = useI18n();
  const [permission, setPermission] = useState(() => canAlert() ? window.Notification.permission : "granted");
  if (permission === "granted") return null;
  if (permission === "denied") return <p className="notice lead">{t("alerts_blocked")}</p>;
  return (
    <div className="notice lead"><p>{t("alerts_help")}</p>
      <div className="row"><button type="button" className="btn small" onClick={() => window.Notification.requestPermission().then(setPermission)}>{t("alerts_on")}</button></div></div>
  );
}

export function Notifications() {
  const { t, date } = useI18n();
  const inbox = useContext(Ctx);
  const sentence = useSentence();
  const [page, setPage] = useState(0);
  const list = useLoad(() => api.notifications({ limit: PAGE + 1, offset: page * PAGE }), [page]);
  const { busy, error, run } = useAction();
  const refresh = () => Promise.all([list.reload(), inbox.reload()]);
  const open = (n: Notification) => { if (!n.read) api.readNotification(n.id).then(refresh, () => {}); };
  return (
    <>
      <PageHead title={t("notifications")}>
        {!!list.data?.unread && <button type="button" className="btn" disabled={busy}
          onClick={() => run(async () => { await api.readAllNotifications(); await refresh(); })}>{t("mark_all_read")}</button>}
      </PageHead>
      <AlertSwitch />
      <Problem error={error} />
      <Loaded from={list}>
        {({ items }) => (
          <>
            {items.length === 0 ? <p className="empty">{t("no_notifications")}</p> : (
              <ul className="notifications">
                {items.slice(0, PAGE).map((n) => {
                  const link = linkOf(n);
                  const inside = (
                    <>
                      <span>{sentence(n)}<small>{date(n.created_at)}</small></span>
                      {!n.read && <span className="badge q-sent">{t("unread")}</span>}
                    </>
                  );
                  return (
                    <li key={n.id} className={n.read ? "" : "unread"}>
                      {link ? <Link to={link} onClick={() => open(n)}>{inside}</Link>
                        : n.read ? <div>{inside}</div> : <button type="button" onClick={() => open(n)}>{inside}</button>}
                    </li>
                  );
                })}
              </ul>
            )}
            <Pager page={page} hasNext={items.length > PAGE} go={setPage} />
          </>
        )}
      </Loaded>
    </>
  );
}
