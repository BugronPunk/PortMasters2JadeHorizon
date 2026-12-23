"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Keeps a log or a conversation at its newest line, but only while the reader
 * is already there. Someone reading back stays exactly where they are, and
 * `away` turns true so the caller can offer a way back down.
 *
 * It also holds the bottom through a change of size. A panel behind a tab
 * has no height at all and comes back at its top, and a phone keyboard takes
 * half of the panel away; both used to leave the newest lines out of view.
 */
export function useStickToBottom<T extends HTMLElement>(
  // Changes whenever a line is added.
  content: unknown,
  // Changes when the panel shows a different conversation, which always
  // starts at its newest line.
  conversation: unknown = null,
) {
  const ref = useRef<T>(null);
  const stuck = useRef(true);
  const [away, setAway] = useState(false);

  useLayoutEffect(() => {
    stuck.current = true;
  }, [conversation]);

  // A layout effect rather than a passive one, so the new line is in place
  // before the browser paints.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [content, conversation]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (stuck.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const el = ref.current;
    // A hidden panel reports a height of zero, which says nothing about
    // where its reader left off.
    if (!el || el.clientHeight === 0) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 32;
    stuck.current = atBottom;
    setAway(!atBottom);
  }, []);

  const toBottom = useCallback(() => {
    const el = ref.current;
    stuck.current = true;
    setAway(false);
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: still ? "auto" : "smooth" });
  }, []);

  return { ref, away, onScroll, toBottom };
}
