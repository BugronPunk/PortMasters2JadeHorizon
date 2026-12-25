"use client";

import Image from "next/image";
import { useState } from "react";
import { isPictured, picturePath, type PictureWord } from "@/lib/game/pictures";
import { cn } from "@/lib/utils";

// The painted picture of anything the game names: a good, a trade, a boon, a
// rule, a step of the voyage. It is as large as the text around it asks for,
// or fills `--picto`. Inside a sentence the character itself is written
// instead, in the harbor's own icon font, and that is also what shows here
// if a picture cannot be loaded.
export function Picto({
  glyph,
  className,
  eager,
}: {
  glyph: string | PictureWord;
  className?: string;
  // For the few pictures that are on screen from the first moment.
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === glyph || !isPictured(glyph))
    return (
      <span className={cn("pm-picto", className)} aria-hidden>
        {glyph}
      </span>
    );
  return (
    <Image
      unoptimized
      src={picturePath(glyph)}
      alt=""
      width={256}
      height={256}
      loading={eager ? "eager" : "lazy"}
      draggable={false}
      onError={() => setFailed(glyph)}
      className={cn("pm-picto", className)}
    />
  );
}

// The mark of a heading, a card or a line of news: a character becomes its
// painted picture, and a line drawing stays what it is.
export function Mark({ of }: { of: React.ReactNode }) {
  return typeof of === "string" ? <Picto glyph={of} /> : of;
}
