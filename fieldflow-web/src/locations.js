const KEY = "fieldflow.location";
export const DHAKA = { id: "d47", en: "Dhaka", bn: "ঢাকা" };
/** The place this person chose last, on this device. */
export const savedLocation = {
    get() {
        try {
            const l = JSON.parse(localStorage.getItem(KEY) ?? "null");
            return l && typeof l.id === "string" && typeof l.en === "string" && typeof l.bn === "string" ? l : null;
        }
        catch {
            return null;
        }
    },
    set(l) { localStorage.setItem(KEY, JSON.stringify(l)); },
};
/** Street address and place together, as one line. */
export const whereIs = (job, lang) => [job.address, job.location?.[lang]].filter(Boolean).join(", ");
