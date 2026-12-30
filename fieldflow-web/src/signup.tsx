import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ACCOUNTS, type Account } from "./accounts";
import { useI18n } from "./i18n";
import { Icon, type IconName } from "./icons";

export const ACCOUNT_ICONS: Record<Account, IconName> = { customer: "person", solo: "tool", team: "team", business: "case" };

/** "Sign up" opens a short list: who is signing up? */
export function SignUpMenu() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="signup" ref={box}>
      <button ref={button} type="button" className="nav-pill white" aria-expanded={open} aria-controls="signup-list" onClick={() => setOpen(!open)}>
        {t("sign_up")}<Icon name="down" size={14} />
      </button>
      {open && (
        <ul id="signup-list">
          {ACCOUNTS.map((a) => (
            <li key={a}><Link to={`/register?as=${a}`}><span><strong>{t(`as_${a}`)}</strong><small>{t(`as_${a}_t`)}</small></span><Icon name={ACCOUNT_ICONS[a]} size={26} /></Link></li>
          ))}
          <li className="code"><Link to="/join">{t("have_code")}</Link></li>
        </ul>
      )}
    </div>
  );
}
