import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, BASE } from "./api";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { BACK } from "./BackendOff";
import { Problem } from "./ui";
/** The map icon in an address field: finds the person by GPS and lets them move the pin. */
export function MapButton({ onPick }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "map-button", "aria-haspopup": "dialog", "aria-label": t("map_choose"), title: t("map_choose"), onClick: () => setOpen(true), children: _jsx(Icon, { name: "pin" }) }), open && createPortal(_jsx(MapDialog, { close: () => setOpen(false), onPick: (a, p) => { setOpen(false); onPick(a, p); } }), document.body)] }));
}
function MapDialog({ close, onPick }) {
    const { t, lang } = useI18n();
    const box = useRef(null);
    const map = useRef(null);
    const title = useId();
    const [point, setPoint] = useState();
    const [locating, setLocating] = useState(false);
    const [geoError, setGeoError] = useState(null);
    const [found, setFound] = useState();
    const [address, setAddress] = useState("");
    const [error, setError] = useState(null);
    const [again, setAgain] = useState(0);
    const [loads, setLoads] = useState(0);
    const last = useRef(undefined); // for a map that opens later than the GPS answers
    function show(p) {
        last.current = p;
        setPoint(p);
        map.current?.contentWindow?.postMessage(p, "*");
    }
    function gps() {
        setGeoError(null);
        if (!navigator.geolocation)
            return setGeoError("geo_failed");
        setLocating(true);
        // Most computers have no GPS chip: when the exact way fails, ask again for the place found from Wi-Fi.
        const ask = (exact) => navigator.geolocation.getCurrentPosition(({ coords }) => { setLocating(false); show({ lat: coords.latitude, lon: coords.longitude }); }, (e) => {
            if (exact && e.code !== 1)
                return ask(false);
            setLocating(false);
            setGeoError(e.code === 1 ? "geo_denied" : "geo_failed");
        }, { enableHighAccuracy: exact, timeout: exact ? 8_000 : 15_000, maximumAge: exact ? 60_000 : 600_000 });
        ask(true);
    }
    useEffect(() => {
        box.current?.showModal();
        gps();
        const hear = (e) => {
            if (e.source !== map.current?.contentWindow)
                return;
            if (e.data?.ready) {
                if (last.current)
                    map.current?.contentWindow?.postMessage(last.current, "*");
            }
            else if (Number.isFinite(e.data?.lat) && Number.isFinite(e.data?.lon))
                setPoint({ lat: e.data.lat, lon: e.data.lon });
        };
        const back = () => { setLoads((n) => n + 1); setAgain((n) => n + 1); }; // the backend is on again: load the map again
        addEventListener("message", hear);
        addEventListener(BACK, back);
        return () => { removeEventListener("message", hear); removeEventListener(BACK, back); };
    }, []);
    const lat = point?.lat.toFixed(5), lon = point?.lon.toFixed(5);
    useEffect(() => {
        if (!lat || !lon)
            return;
        let old = false;
        setError(null);
        const at = { lat: +lat, lon: +lon };
        // Waits until the map stands still: the address service allows one question a second.
        const timer = setTimeout(() => {
            api.here(at.lat, at.lon, lang).then((h) => { if (!old) {
                setFound({ at, place: h.location, street: !!h.address });
                setAddress(h.address ?? "");
            } }, (e) => { if (!old) {
                setFound(undefined);
                setError(e);
            } });
        }, 600);
        return () => { old = true; clearTimeout(timer); };
    }, [lat, lon, lang, again]);
    const current = found && lat && lon && found.at.lat === +lat && found.at.lon === +lon ? found : undefined;
    return (_jsxs("dialog", { ref: box, className: "location-box map-box", "aria-labelledby": title, onClose: close, onClick: (e) => { if (e.target === box.current)
            close(); }, children: [_jsxs("header", { children: [_jsx("h2", { id: title, children: t("map_choose") }), _jsx("button", { type: "button", className: "round", "aria-label": t("close"), onClick: close, children: "\u00D7" })] }), _jsx("iframe", { ref: map, src: `${BASE}/map`, title: t("map_choose") }, loads), _jsxs("div", { className: "map-line", children: [_jsxs("button", { type: "button", className: "btn small", disabled: locating, onClick: gps, children: [_jsx(Icon, { name: "pin", size: 16 }), t(locating ? "locating" : "map_gps")] }), _jsx("small", { children: t("map_move") })] }), geoError && _jsx("p", { className: "problem", role: "alert", children: t(geoError) }), _jsx(Problem, { error: error, retry: () => setAgain((n) => n + 1) }), point && !error && (_jsxs("form", { onSubmit: (e) => { e.preventDefault(); if (current)
                    onPick(address.trim(), current.place); }, children: [_jsx("p", { role: "status", children: current ? _jsxs(_Fragment, { children: [_jsx(Icon, { name: "pin", size: 16 }), " ", _jsx("strong", { children: current.place[lang] })] }) : t("map_looking") }), _jsxs("label", { children: [_jsx("span", { children: t("map_address") }), _jsx("input", { value: address, maxLength: 255, autoComplete: "off", disabled: !current, onChange: (e) => setAddress(e.target.value) })] }), current && !current.street && _jsx("small", { children: t("map_no_street") }), _jsx("button", { className: "btn act wide", disabled: !current, children: t("map_use") })] }))] }));
}
