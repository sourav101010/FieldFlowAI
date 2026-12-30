import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, BASE, type Location } from "./api";
import { useI18n, type TextKey } from "./i18n";
import { Icon } from "./icons";
import { BACK } from "./BackendOff";
import { Problem } from "./ui";

type Point = { lat: number; lon: number };
type Pick = (address: string, place: Location) => void;

/** The map icon in an address field: finds the person by GPS and lets them move the pin. */
export function MapButton({ onPick }: { onPick: Pick }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="map-button" aria-haspopup="dialog" aria-label={t("map_choose")} title={t("map_choose")} onClick={() => setOpen(true)}><Icon name="pin" /></button>
      {open && createPortal(<MapDialog close={() => setOpen(false)} onPick={(a, p) => { setOpen(false); onPick(a, p); }} />, document.body)}
    </>
  );
}

function MapDialog({ close, onPick }: { close: () => void; onPick: Pick }) {
  const { t, lang } = useI18n();
  const box = useRef<HTMLDialogElement>(null);
  const map = useRef<HTMLIFrameElement>(null);
  const title = useId();
  const [point, setPoint] = useState<Point>();
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<TextKey | null>(null);
  const [found, setFound] = useState<{ at: Point; place: Location; street: boolean }>();
  const [address, setAddress] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  const [loads, setLoads] = useState(0);
  const last = useRef<Point>(undefined); // for a map that opens later than the GPS answers

  function show(p: Point) {
    last.current = p;
    setPoint(p);
    map.current?.contentWindow?.postMessage(p, "*");
  }
  function gps() {
    setGeoError(null);
    if (!navigator.geolocation) return setGeoError("geo_failed");
    setLocating(true);
    // Most computers have no GPS chip: when the exact way fails, ask again for the place found from Wi-Fi.
    const ask = (exact: boolean) => navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLocating(false); show({ lat: coords.latitude, lon: coords.longitude }); },
      (e) => {
        if (exact && e.code !== 1) return ask(false);
        setLocating(false);
        setGeoError(e.code === 1 ? "geo_denied" : "geo_failed");
      },
      { enableHighAccuracy: exact, timeout: exact ? 8_000 : 15_000, maximumAge: exact ? 60_000 : 600_000 });
    ask(true);
  }
  useEffect(() => {
    box.current?.showModal();
    gps();
    const hear = (e: MessageEvent) => {
      if (e.source !== map.current?.contentWindow) return;
      if (e.data?.ready) { if (last.current) map.current?.contentWindow?.postMessage(last.current, "*"); }
      else if (Number.isFinite(e.data?.lat) && Number.isFinite(e.data?.lon)) setPoint({ lat: e.data.lat, lon: e.data.lon });
    };
    const back = () => { setLoads((n) => n + 1); setAgain((n) => n + 1); }; // the backend is on again: load the map again
    addEventListener("message", hear);
    addEventListener(BACK, back);
    return () => { removeEventListener("message", hear); removeEventListener(BACK, back); };
  }, []);
  const lat = point?.lat.toFixed(5), lon = point?.lon.toFixed(5);
  useEffect(() => {
    if (!lat || !lon) return;
    let old = false;
    setError(null);
    const at = { lat: +lat, lon: +lon };
    // Waits until the map stands still: the address service allows one question a second.
    const timer = setTimeout(() => {
      api.here(at.lat, at.lon, lang).then(
        (h) => { if (!old) { setFound({ at, place: h.location, street: !!h.address }); setAddress(h.address ?? ""); } },
        (e) => { if (!old) { setFound(undefined); setError(e); } });
    }, 600);
    return () => { old = true; clearTimeout(timer); };
  }, [lat, lon, lang, again]);
  const current = found && lat && lon && found.at.lat === +lat && found.at.lon === +lon ? found : undefined;
  return (
    <dialog ref={box} className="location-box map-box" aria-labelledby={title} onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
      <header><h2 id={title}>{t("map_choose")}</h2><button type="button" className="round" aria-label={t("close")} onClick={close}>×</button></header>
      <iframe key={loads} ref={map} src={`${BASE}/map`} title={t("map_choose")} />
      <div className="map-line"><button type="button" className="btn small" disabled={locating} onClick={gps}><Icon name="pin" size={16} />{t(locating ? "locating" : "map_gps")}</button><small>{t("map_move")}</small></div>
      {geoError && <p className="problem" role="alert">{t(geoError)}</p>}
      <Problem error={error} retry={() => setAgain((n) => n + 1)} />
      {point && !error && (
        <form onSubmit={(e) => { e.preventDefault(); if (current) onPick(address.trim(), current.place); }}>
          <p role="status">{current ? <><Icon name="pin" size={16} /> <strong>{current.place[lang]}</strong></> : t("map_looking")}</p>
          <label><span>{t("map_address")}</span><input value={address} maxLength={255} autoComplete="off" disabled={!current} onChange={(e) => setAddress(e.target.value)} /></label>
          {current && !current.street && <small>{t("map_no_street")}</small>}
          <button className="btn act wide" disabled={!current}>{t("map_use")}</button>
        </form>
      )}
    </dialog>
  );
}
