/**
 * Writes where the header ends to --hud-h, so a toast can hang just below it
 * whatever its height (components/ui/sonner.tsx). Pass it as the ref of the
 * header of the lobby, of a voyage or of the office.
 */
export function trackHudHeight(header: HTMLElement | null) {
  if (!header) return;
  const root = document.documentElement;
  const measure = () =>
    root.style.setProperty(
      "--hud-h",
      `${header.getBoundingClientRect().bottom}px`,
    );
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  measure();
  return () => {
    observer.disconnect();
    root.style.removeProperty("--hud-h");
  };
}
