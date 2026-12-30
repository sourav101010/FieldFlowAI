/** Small drawings for the service cards. */
const box = { viewBox: "0 0 96 96", width: 96, height: 96, "aria-hidden": true } as const;
export const ART = {
  electrical: (
    <svg {...box}><path d="M48 10c-16 0-27 12-27 26 0 10 5 16 10 22 3 4 5 7 5 12h24c0-5 2-8 5-12 5-6 10-12 10-22 0-14-11-26-27-26Z" fill="#ffd34d" /><path d="M36 28c2-6 7-10 13-11" stroke="#fff6d0" strokeWidth="5" strokeLinecap="round" fill="none" /><path d="m51 30-11 16h9l-3 14 13-19h-9l1-11Z" fill="#7a4b00" /><rect x="36" y="72" width="24" height="6" rx="3" fill="#c9ccd1" /><rect x="38" y="80" width="20" height="6" rx="3" fill="#9aa0a8" /></svg>
  ),
  plumbing: (
    <svg {...box}><rect x="6" y="38" width="16" height="30" rx="4" fill="#9aa0a8" /><path d="M20 44h30c14 0 24 9 24 22v4H56v-3c0-4-3-6-7-6H20V44Z" fill="#d5d9df" /><path d="M20 44h30c14 0 24 9 24 22H70c0-10-8-17-20-17H20v-5Z" fill="#f4f6f8" /><rect x="36" y="26" width="8" height="18" fill="#b6bbc3" /><rect x="22" y="18" width="36" height="10" rx="5" fill="#e34a3f" /><path d="M65 76c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11Z" fill="#4aa8ff" /></svg>
  ),
  ac: (
    <svg {...box}><rect x="6" y="20" width="84" height="34" rx="8" fill="#eef1f5" /><rect x="6" y="20" width="84" height="12" rx="6" fill="#fff" /><rect x="14" y="43" width="68" height="6" rx="3" fill="#8d95a1" /><circle cx="78" cy="28" r="3" fill="#2fbf71" /><path d="M26 62c-5 6 5 10 0 18M48 62c-5 6 5 10 0 18M70 62c-5 6 5 10 0 18" stroke="#5cb8ff" strokeWidth="5" strokeLinecap="round" fill="none" /></svg>
  ),
  gas: (
    <svg {...box}><path d="M48 8c4 14 20 20 20 38a20 20 0 0 1-40 0c0-8 5-12 8-19 3 4 4 6 5 9 5-8 8-16 7-28Z" fill="#ff7a2f" /><path d="M48 34c2 8 9 11 9 18a9 9 0 0 1-18 0c0-6 7-9 9-18Z" fill="#ffd34d" /><rect x="16" y="72" width="64" height="8" rx="4" fill="#c9ccd1" /><path d="M26 80v8M70 80v8" stroke="#9aa0a8" strokeWidth="6" strokeLinecap="round" /></svg>
  ),
  appliance: (
    <svg {...box}><rect x="24" y="8" width="48" height="78" rx="7" fill="#dfe4ea" /><rect x="24" y="8" width="24" height="78" rx="7" fill="#f4f6f8" /><path d="M24 36h48" stroke="#9aa0a8" strokeWidth="3" /><path d="M32 18v10M32 44v18" stroke="#6b7280" strokeWidth="5" strokeLinecap="round" /><rect x="52" y="17" width="12" height="9" rx="2" fill="#2f6fed" /><path d="M30 88h8M58 88h8" stroke="#6b7280" strokeWidth="5" strokeLinecap="round" /></svg>
  ),
  painting: (
    <svg {...box}><rect x="10" y="12" width="60" height="24" rx="6" fill="#2f6fed" /><rect x="10" y="12" width="60" height="9" rx="4" fill="#6d9cff" /><path d="M70 24h14v20H48v12" stroke="#c9ccd1" strokeWidth="6" fill="none" strokeLinejoin="round" /><rect x="42" y="54" width="12" height="32" rx="5" fill="#e34a3f" /></svg>
  ),
};
