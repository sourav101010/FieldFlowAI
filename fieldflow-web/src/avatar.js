import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { api } from "./api";
/** A picture number never changes its picture, so each one is fetched once. */
const loaded = new Map();
function load(id) {
    let url = loaded.get(id);
    if (!url) {
        url = api.photo(`/pictures/${id}`).then((blob) => URL.createObjectURL(blob));
        url.catch(() => loaded.delete(id)); // try again next time
        loaded.set(id, url);
    }
    return url;
}
export const initials = (name) => {
    const words = name.trim().split(/\s+/);
    return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => [...w][0] ?? "").join("").toUpperCase();
};
/** Someone's profile picture, or their initials. Decoration: it always stands next to the name. */
export function Avatar({ name, picture, size = 40 }) {
    const [shown, setShown] = useState();
    useEffect(() => {
        if (!picture)
            return;
        let current = true;
        load(picture).then((url) => current && setShown({ id: picture, url }), () => { });
        return () => { current = false; };
    }, [picture]);
    return (_jsx("span", { className: "avatar", "aria-hidden": "true", style: { width: size, height: size, fontSize: size * 0.38 }, children: picture && shown?.id === picture ? _jsx("img", { src: shown.url, alt: "" }) : initials(name) }));
}
