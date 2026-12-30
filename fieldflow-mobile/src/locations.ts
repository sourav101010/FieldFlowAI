import type { Lang, Location } from "./api";
import { storage } from "./storage";

const KEY = "fieldflow.location";
export const DHAKA: Location = { id: "d47", en: "Dhaka", bn: "ঢাকা" };

/** The place this person chose last, on this device. */
export const savedLocation = {
  get(): Location | null {
    try {
      const l = JSON.parse(storage.get(KEY) ?? "null");
      return l && typeof l.id === "string" && typeof l.en === "string" && typeof l.bn === "string" ? l : null;
    } catch { return null; }
  },
  set(l: Location) { storage.set(KEY, JSON.stringify(l)); },
};

/** Street address and place together, as one line. */
export const whereIs = (job: { address: string | null; location: Location | null }, lang: Lang) =>
  [job.address, job.location?.[lang]].filter(Boolean).join(", ");

/** What someone wrote on the first screen before having an account. The request form starts with it, once. */
export interface Draft { title: string; address: string; category?: string }
const DRAFT = "fieldflow.draft";
export const savedDraft = {
  get(): Draft {
    try {
      const d = JSON.parse(storage.get(DRAFT) ?? "null");
      return { title: String(d?.title ?? ""), address: String(d?.address ?? ""), category: String(d?.category ?? "") };
    } catch { return { title: "", address: "" }; }
  },
  set(d: Draft) { storage.set(DRAFT, JSON.stringify(d)); },
  clear() { storage.remove(DRAFT); },
  /** True from the tap on a kind of work or "Post this job" until the customer is in: the form then opens by itself. */
  waiting: false,
};
