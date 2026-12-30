import { useEffect, useState } from "react";
import { api } from "./api";

/** A picture number never changes its picture, so each one is fetched once. */
const loaded = new Map<number, Promise<string>>();
function load(id: number) {
  let url = loaded.get(id);
  if (!url) {
    url = api.photo(`/pictures/${id}`).then((blob) => URL.createObjectURL(blob));
    url.catch(() => loaded.delete(id)); // try again next time
    loaded.set(id, url);
  }
  return url;
}

export const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => [...w][0] ?? "").join("").toUpperCase();
};

/** Someone's profile picture, or their initials. Decoration: it always stands next to the name. */
export function Avatar({ name, picture, size = 40 }: { name: string; picture: number | null | undefined; size?: number }) {
  const [shown, setShown] = useState<{ id: number; url: string }>();
  useEffect(() => {
    if (!picture) return;
    let current = true;
    load(picture).then((url) => current && setShown({ id: picture, url }), () => {});
    return () => { current = false; };
  }, [picture]);
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {picture && shown?.id === picture ? <img src={shown.url} alt="" /> : initials(name)}
    </span>
  );
}
