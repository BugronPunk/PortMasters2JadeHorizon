"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  seaCamera,
  type Camera,
  type PaintingName,
  type Rect,
  type SeaPlace,
} from "@/lib/seaView";

// Something pointed out on the painting, at a point given in shares of its
// width and height, with its words to one side of it.
export type SeaNote = {
  at: readonly [number, number];
  side: "left" | "right";
  title: string;
  text: string;
};

// How far a note's words stand from its point, and the room they take, in rem
// (.pm-sea-note in styles/steps.css).
const REACH = 3.1;
const NOTE = { width: 15, height: 4.4 };

const PAINTINGS: readonly PaintingName[] = ["wide", "tall", "ship"];

/**
 * The harbor behind a whole voyage. It fills the screen under every panel and
 * moves as the round does: each step looks at its own piece of the painting,
 * by its own light (data-sky on the frame, styles/frame.css).
 *
 * It measures the panels in front of it, marked data-sea-block, when the step
 * or the screen changes and not while a panel grows or shrinks, so the
 * painting never drifts under a captain who is only reading. A new step comes
 * in once the last one has faded, so it waits for that before it looks.
 */
export function SeaView({
  place,
  step,
  shape,
  notes = [],
}: {
  place: SeaPlace;
  // The step on the stage (stepKey in steps.ts).
  step: string;
  // The layout of the frame, which moves the panels when it changes.
  shape: string;
  notes?: readonly SeaNote[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Where each painting was last looked at. One is fetched the first time a
  // step needs it and kept from then on, so going from one to the other is a
  // fade and not a flash.
  const [views, setViews] = useState<Partial<Record<PaintingName, Camera>>>({});
  const [on, setOn] = useState<PaintingName | null>(null);
  // The panels in the way of a note, and how large a rem is.
  const [front, setFront] = useState<{ blocks: Rect[]; rem: number }>();

  useLayoutEffect(() => {
    const frame = ref.current?.parentElement;
    if (!frame) return;
    const scroller = frame.querySelector(".pm-stage-scroll");
    const look = () => {
      const { width, height } = frame.getBoundingClientRect();
      if (!width || !height) return;
      const slot = scroller?.querySelector(":scope > [data-step]");
      if (slot && slot.getAttribute("data-step") !== step) return;
      // It is still rising to its place as it comes in.
      const rise = slot
        ? new DOMMatrix(getComputedStyle(slot).transform).m42
        : 0;
      const floor = frame
        .querySelector("[data-sea-stage]")
        ?.getBoundingClientRect();
      const blocks = [...frame.querySelectorAll("[data-sea-block]")]
        .flatMap((panel) => {
          const kind = panel.getAttribute("data-sea-block");
          const box = panel.getBoundingClientRect();
          const { left, right } = box;
          const up = slot?.contains(panel) ? rise : 0;
          const top = box.top - up;
          const bottom = box.bottom - up;
          const here = { left, top, right, bottom, open: kind === "open" };
          // A sheet that grows with what is chosen keeps its column free.
          return kind === "column" && floor && width >= height
            ? [here, { ...here, bottom: floor.bottom, open: true }]
            : [here];
        })
        .filter((box) => box.right > box.left);
      const next = seaCamera(
        place,
        width,
        height,
        blocks,
        floor && floor.width > 0 ? floor : null,
      );
      setViews((old) => ({ ...old, [next.painting]: next }));
      setOn(next.painting);
      setFront({
        blocks: [{ left: 0, top: 0, right: 0, bottom: 0 }, ...blocks],
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      });
    };
    look();
    const resized = new ResizeObserver(look);
    resized.observe(frame);
    // The stage keeps its size through a step. It gives way only when a line
    // comes or goes above it, as the fleet's own does.
    const stage = frame.querySelector("[data-sea-stage]");
    if (stage) resized.observe(stage);
    const arrived = new MutationObserver(look);
    if (scroller) arrived.observe(scroller, { childList: true });
    // Words set in another face take another room.
    let here = true;
    void document.fonts.ready.then(() => here && look());
    return () => {
      here = false;
      resized.disconnect();
      arrived.disconnect();
    };
  }, [place, step, shape]);

  // The first view stands still. Only a change of step is worth a movement.
  const [moves, setMoves] = useState(false);
  useEffect(() => {
    if (!on || moves) return;
    const timer = setTimeout(() => setMoves(true), 300);
    return () => clearTimeout(timer);
  }, [on, moves]);

  return (
    <div
      ref={ref}
      className="pm-sea"
      data-moves={moves || undefined}
      aria-hidden
    >
      {PAINTINGS.map((name) => {
        const view = views[name];
        if (!view) return null;
        return (
          <div
            key={name}
            className="pm-sea-painting"
            data-on={on === name || undefined}
          >
            <div
              data-painting={name}
              style={{
                width: view.width,
                height: view.height,
                transform: `translate3d(${-view.x}px, ${-view.y}px, 0) scale(${view.zoom})`,
              }}
            >
              <span className="pm-sea-day" />
              <span className="pm-sea-night" />
            </div>
          </div>
        );
      })}
      <span className="pm-sea-light" />
      {on &&
        front &&
        notes.map((note) => {
          const place = placeNote(note, views[on]!, front);
          return (
            place && (
              <p
                key={note.title}
                className="pm-sea-note"
                data-side={note.side}
                style={place}
              >
                <strong>{note.title}</strong>
                <span>{note.text}</span>
              </p>
            )
          );
        })}
    </div>
  );
}

// Where the words of a note stand, or nothing where a panel is in their way.
function placeNote(
  { at, side }: SeaNote,
  view: Camera,
  { blocks, rem }: { blocks: Rect[]; rem: number },
): React.CSSProperties | null {
  const x = at[0] * view.width * view.zoom - view.x;
  const y = at[1] * view.height * view.zoom - view.y;
  const near = side === "right" ? x + REACH * rem : x - REACH * rem;
  const box = {
    left: side === "right" ? x : near - NOTE.width * rem,
    right: side === "right" ? near + NOTE.width * rem : x,
    top: y - (NOTE.height / 2) * rem,
    bottom: y + (NOTE.height / 2) * rem,
  };
  const covered = blocks.some(
    (block) =>
      box.left < block.right &&
      box.right > block.left &&
      box.top < block.bottom &&
      box.bottom > block.top,
  );
  if (covered || box.left < 0) return null;
  return {
    left: near,
    top: y,
    transform: `translate(${side === "right" ? "0" : "-100%"}, -50%)`,
  };
}
