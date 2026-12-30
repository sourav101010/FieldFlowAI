import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, type Location } from "./api";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { Problem } from "./ui";

/** Shows the chosen place with "Change" next to it, which opens a search through all of Bangladesh. */
export function LocationPicker({ value, onPick, onClear, empty }: {
  value: Location | null; onPick: (l: Location) => void;
  /** adds a line to the list for "no particular place" */
  onClear?: () => void;
  /** what to show while nothing is chosen */
  empty: string;
}) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="location" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="pin" size={16} /><span>{value?.[lang] ?? empty}</span><u>{t("change_location")}</u>
      </button>
      {open && createPortal(<Search value={value} empty={empty} close={() => setOpen(false)}
        onPick={(l) => { setOpen(false); onPick(l); }} onClear={onClear && (() => { setOpen(false); onClear(); })} />, document.body)}
    </>
  );
}

function Search({ value, empty, close, onPick, onClear }: {
  value: Location | null; empty: string; close: () => void; onPick: (l: Location) => void; onClear?: () => void;
}) {
  const { t, lang } = useI18n();
  const box = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; list: Location[] }>();
  const [error, setError] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  const q = text.trim();
  useEffect(() => { box.current?.showModal(); }, []);
  useEffect(() => {
    let old = false;
    const timer = setTimeout(() => {
      api.locations(q).then((list) => { if (!old) { setFound({ q, list }); setError(null); } }, (e) => { if (!old) setError(e); });
    }, q ? 150 : 0);
    return () => { old = true; clearTimeout(timer); };
  }, [q, again]);
  return (
    <dialog ref={box} className="location-box" aria-labelledby={title} onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
      <header><h2 id={title}>{t("choose_location")}</h2><button type="button" className="round" aria-label={t("close")} onClick={close}>×</button></header>
      <label className="location-search"><Icon name="pin" />
        <input autoFocus type="search" maxLength={80} autoComplete="off" value={text} placeholder={t("location_search")} aria-label={t("location_search")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (q && found?.q === q && found.list[0]) onPick(found.list[0]); } }} /></label>
      <Problem error={error} retry={() => setAgain((n) => n + 1)} />
      {found && (
        <ul>
          {!found.q && onClear && <li><button type="button" aria-current={!value} onClick={onClear}><Icon name="globe" /><strong>{empty}</strong></button></li>}
          {!found.q && <li className="head">{t("location_districts")}</li>}
          {found.list.map((l) => {
            const [name, ...rest] = l[lang].split(", ");
            return <li key={l.id}><button type="button" aria-current={l.id === value?.id} onClick={() => onPick(l)}><Icon name="pin" /><span><strong>{name}</strong><small>{rest.join(", ")}</small></span></button></li>;
          })}
        </ul>
      )}
      <p role="status">{found && found.list.length === 0 ? t("location_empty") : ""}</p>
    </dialog>
  );
}
