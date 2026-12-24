/**
 * Writes the header's height to --hud-h, so a toast can hang just below it
 * however many rows the header has (see components/ui/sonner.tsx). A plain
 * header, the lobby's and the office's, also reports the gap between its
 * name and its tools as --hud-mid-l, --hud-mid-w and --hud-mid-c (left edge,
 * width and center, in pixels from the left of the screen), so on a tablet
 * or a sideways phone a toast can sit inside that gap (styles/dialogs.css).
 * Pass it as the ref of the lobby's, the voyage's and the office's header.
 */
const MID = ["--hud-mid-l", "--hud-mid-w", "--hud-mid-c"];

export function trackHudHeight(header: HTMLElement | null) {
  if (!header) return;
  const root = document.documentElement;
  const measure = () => {
    root.style.setProperty("--hud-h", `${header.offsetHeight}px`);
    // The header floats clear of the screen edge, so its top edge is not the
    // safe-area line; a toast centered inside it starts from here.
    root.style.setProperty(
      "--hud-top",
      `${header.getBoundingClientRect().top}px`,
    );
    const id = header.classList.contains("pm-hud-plain")
      ? header.querySelector(".pm-hud-id")
      : null;
    const tools = id ? header.querySelector(".pm-hud-tools") : null;
    if (id && tools) {
      const left = id.getBoundingClientRect().right;
      const right = tools.getBoundingClientRect().left;
      const width = Math.max(0, right - left);
      root.style.setProperty("--hud-mid-l", `${left}px`);
      root.style.setProperty("--hud-mid-w", `${width}px`);
      root.style.setProperty("--hud-mid-c", `${left + width / 2}px`);
    } else {
      for (const name of MID) root.style.removeProperty(name);
    }
  };
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  // The tools change width when the language does, or a figure gains a
  // digit, without the header itself changing size.
  for (const part of header.querySelectorAll(".pm-hud-id, .pm-hud-tools")) {
    observer.observe(part);
  }
  measure();
  return () => {
    observer.disconnect();
    root.style.removeProperty("--hud-h");
    root.style.removeProperty("--hud-top");
    for (const name of MID) root.style.removeProperty(name);
  };
}
