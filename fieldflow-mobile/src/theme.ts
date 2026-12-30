// The same black look as the website. Marigold only marks things waiting on someone.
export const C = {
  /** The strongest accent: buttons, chosen filters, links. It is white, so what sits on it uses onAccent. */
  green: "#ffffff",
  greenBright: "#ffffff",
  onAccent: "#000000",
  greenPale: "#2b2b2b",
  marigold: "#f5b21a",
  marigoldPale: "#3a2d0b",
  marigoldInk: "#ffd98a",
  star: "#f5b21a",
  red: "#ff8a80",
  redPale: "#3b1614",
  redInk: "#ffb4ab",
  ink: "#ffffff",
  muted: "#afafaf",
  line: "#333333",
  border: "#5a5a5a",
  ground: "#000000",
  surface: "#161616",
  card: "#1c1c1c",
  grey: "#2b2b2b",
  greyDark: "#5a5a5a",
} as const;

export const FONT = {
  regular: "AnekBangla_400Regular",
  semibold: "AnekBangla_600SemiBold",
  bold: "AnekBangla_700Bold",
} as const;

export const RADIUS = 12;
