import type { Lang, Location } from "./api";

const KEY = "fieldflow.location";
export const DHAKA: Location = { id: "d47", en: "Dhaka", bn: "ঢাকা" };

/** The place this person chose last, on this device. */
export const savedLocation = {
  get(): Location | null {
    try {
      const l = JSON.parse(localStorage.getItem(KEY) ?? "null");
      return l && typeof l.id === "string" && typeof l.en === "string" && typeof l.bn === "string" ? l : null;
    } catch { return null; }
  },
  set(l: Location) { localStorage.setItem(KEY, JSON.stringify(l)); },
};

/** Street address and place together, as one line. */
export const whereIs = (job: { address: string | null; location: Location | null }, lang: Lang) =>
  [job.address, job.location?.[lang]].filter(Boolean).join(", ");
