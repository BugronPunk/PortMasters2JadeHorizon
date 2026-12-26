"use client";

import Image from "next/image";
import { useState } from "react";
import { isPictured, picturePath, type PictureWord } from "@/lib/game/pictures";
import { cn } from "@/lib/utils";

export function Picto({
  glyph,
  className,
  eager,
}: {
  glyph: string | PictureWord;
  className?: string;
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

export function Mark({ of }: { of: React.ReactNode }) {
  return typeof of === "string" ? <Picto glyph={of} /> : of;
}
