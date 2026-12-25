"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

const shapeOf = (el: HTMLElement) =>
  `${el.clientWidth} ${el.clientHeight} ${el.scrollHeight}`;

/**
 * Keeps a log or a conversation at its newest line, but only while the reader
 * is already there. Someone reading back stays exactly where they are, and
 * `away` turns true so the caller can offer a way back down.
 *
 * It also holds the bottom through a change of size. A panel behind a tab
 * has no height at all and comes back at its top, and a phone keyboard takes
 * half of the panel away; both would otherwise leave the newest lines out of
 * view.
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
  // The size of the panel and of what is in it when it was last put at its
  // newest line.
  const shape = useRef("");
  // On the way down after `toBottom`, which takes a moment to arrive.
  const returning = useRef(false);
  const [away, setAway] = useState(false);

  useLayoutEffect(() => {
    stuck.current = true;
  }, [conversation]);

  const settle = useCallback(() => {
    const el = ref.current;
    if (!el || !stuck.current) return;
    el.scrollTop = el.scrollHeight;
    shape.current = shapeOf(el);
  }, []);

  // A layout effect rather than a passive one, so the new line is in place
  // before the browser paints.
  useLayoutEffect(() => {
    settle();
  }, [content, conversation, settle]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(settle);
    observer.observe(el);
    // The reader's own hand always wins over a return in progress.
    const takeOver = () => {
      returning.current = false;
    };
    const hands = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const name of hands)
      el.addEventListener(name, takeOver, { passive: true });
    return () => {
      observer.disconnect();
      for (const name of hands) el.removeEventListener(name, takeOver);
    };
  }, [settle]);

  const onScroll = useCallback(() => {
    const el = ref.current;
    // A hidden panel reports a height of zero, which says nothing about
    // where its reader left off.
    if (!el || el.clientHeight === 0) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 32;
    if (atBottom) returning.current = false;
    else if (returning.current) return;
    // A phone that is turned wraps every line anew and moves the scroll with
    // it. That is not the reader going back, so the newest line is kept.
    else if (stuck.current && shape.current !== shapeOf(el)) return settle();
    stuck.current = atBottom;
    setAway(!atBottom);
  }, [settle]);

  const toBottom = useCallback(() => {
    const el = ref.current;
    stuck.current = true;
    setAway(false);
    if (!el) return;
    returning.current = true;
    shape.current = shapeOf(el);
    const still =
      document.documentElement.dataset.motion === "still" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: still ? "auto" : "smooth" });
  }, []);

  return { ref, away, onScroll, toBottom };
}
