/** Where the page has to stand so that this section is in the middle of the space under the menu bar.
 * A section taller than that space starts right under the bar, so its heading is never cut off. */
function place(section: HTMLElement): number {
  const bar = document.querySelector<HTMLElement>(".land-top")?.offsetHeight ?? 0;
  const style = getComputedStyle(section), above = parseFloat(style.paddingTop), below = parseFloat(style.paddingBottom);
  const top = section.getBoundingClientRect().top + scrollY + above;
  const room = innerHeight - bar, height = section.offsetHeight - above - below;
  return Math.max(0, Math.round(top - bar - Math.max(16, (room - height) / 2)));
}

let stop = () => {};

/** Scrolls to a section of the front page. Pictures and prices that arrive on the way can move it, so the place is checked again. */
export function showSection(id: string, smooth = true) {
  const section = document.getElementById(id);
  if (!section) return;
  stop();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = (behavior: ScrollBehavior) => scrollTo({ top: place(section), behavior });
  const check = () => { if (section.isConnected && Math.abs(scrollY - place(section)) > 3) go("instant"); };
  go(smooth && !calm ? "smooth" : "instant");
  const timers = [1000, 1800].map((ms) => setTimeout(check, ms));
  // As soon as the person scrolls themselves, leave the page alone.
  const own = ["wheel", "touchstart", "keydown", "pointerdown"];
  stop = () => { timers.forEach(clearTimeout); own.forEach((e) => removeEventListener(e, stop)); };
  own.forEach((e) => addEventListener(e, stop, { passive: true }));
}
