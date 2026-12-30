// Where the FastAPI backend runs. A phone can't use "localhost", because that would be the phone itself.
import Constants from "expo-constants";
import { storage } from "./storage";

const KEY = "fieldflow.server";
const PORT = 8000;

/** In Expo Go the app itself is downloaded from the computer, so the backend is at the same address. */
function automatic(): string {
  const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "";
  return /^(\d{1,3}\.){3}\d{1,3}$|^localhost$/.test(host) ? `http://${host}:${PORT}` : "";
}

/** Accepts what people type, such as 192.168.0.12, and makes a full address of it. Empty when it can't be one. */
export function toAddress(text: string): string {
  const plain = text.trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  const m = /^(https?:\/\/)?([a-z0-9.-]+)(:\d{1,5})?(?:\/.*)?$/i.exec(plain);
  if (!m) return "";
  const scheme = (m[1] ?? "http://").toLowerCase();
  return scheme + m[2].toLowerCase() + (m[3] ?? (scheme === "http://" ? `:${PORT}` : ""));
}

let current = storage.get(KEY) || automatic();

export const server = {
  get: () => current,
  automatic,
  /** An empty address goes back to finding the computer automatically. */
  set(address: string) {
    if (address && address !== automatic()) storage.set(KEY, address);
    else storage.remove(KEY);
    current = address || automatic();
  },
};
