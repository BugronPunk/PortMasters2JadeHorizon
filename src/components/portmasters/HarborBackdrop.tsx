"use client";

import { cn } from "@/lib/utils";

// Fixed positions rather than random ones: the decoration renders on the
// server before it hydrates, so a Math.random cloud field would disagree
// with itself between the HTML and the first client render.
const CLOUDS = [
  {
    left: "-8%",
    top: "9%",
    width: "34rem",
    height: "10rem",
    opacity: 0.55,
    delay: "0s",
  },
  {
    left: "58%",
    top: "4%",
    width: "28rem",
    height: "8rem",
    opacity: 0.4,
    delay: "8s",
  },
  {
    left: "80%",
    top: "24%",
    width: "22rem",
    height: "7rem",
    opacity: 0.32,
    delay: "4s",
  },
  {
    left: "26%",
    top: "38%",
    width: "26rem",
    height: "7rem",
    opacity: 0.24,
    delay: "12s",
  },
];

/**
 * The shared dawn coast behind every top level screen: a low warm sun,
 * pale clouds, and calm water painted as light and fine ruling. Purely
 * atmospheric, so it is hidden from assistive technology and never
 * intercepts a pointer.
 */
export function HarborBackdrop({
  variant = "full",
  className,
}: {
  variant?: "full" | "quiet";
  className?: string;
}) {
  const quiet = variant === "quiet";

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 z-0 overflow-hidden",
        quiet && "opacity-80",
        className,
      )}
    >
      <div
        className={cn(
          "pm-dawn-sun",
          quiet && "top-[-9rem] opacity-60 sm:opacity-75",
        )}
      />

      {CLOUDS.map((cloud, index) => (
        <span
          key={index}
          className="pm-cloud"
          style={{
            left: cloud.left,
            top: cloud.top,
            width: cloud.width,
            height: cloud.height,
            opacity: cloud.opacity,
            animationDelay: cloud.delay,
          }}
        />
      ))}

      <div className="pm-dawn-glow" />
      <div className="pm-sea" />
    </div>
  );
}
