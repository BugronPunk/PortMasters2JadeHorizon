import { cn } from "@/lib/utils";

// The view behind the sign in, loading and error screens, and at the head of
// the lobby: the harbor drawing from public/art (see scripts/drawings), which
// styles/screens.css places and swaps for its night version, and a junk that
// rides the swell on its own. Purely atmospheric, so assistive technology
// skips it.
export function HarborScene({ className }: { className?: string }) {
  return (
    <div className={cn("pm-scene", className)} aria-hidden>
      <div className="pm-scene-art" />
      <svg
        viewBox="0 0 120 124"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pm-scene-junk"
      >
        <g fill="var(--background)" strokeWidth="1.1">
          <path d="M86 92C89 74 89 58 84 42C97 46 106 64 107 88C100 92 93 93 86 92Z" />
          <path d="M42 94C45 64 44 36 38 9C63 15 82 46 82 88C69 95 55 97 42 94Z" />
          <path d="M14 92C17 76 17 62 13 48C25 51 34 66 35 88C28 92 21 93 14 92Z" />
        </g>
        <path
          strokeWidth=".7"
          d="M44 80Q62 85 82 78M44.6 66Q62 71 80 64M44 52Q60 57 75.5 50M42.7 38Q56 42 68 37M40.6 23Q50 26 57 23M87.7 80Q97 83 106 78M88 68Q96 71 103.5 67M86.7 55Q92 57 97 54M15.7 80Q25 83 34 78M16 69Q23 72 31 68M15 58Q20 60 25 57"
        />
        <path strokeWidth="1.1" d="M38 9V3M38 3Q45 1 50 4M84 42V37M13 48V43" />
        <path
          fill="currentColor"
          strokeWidth="1"
          d="M5 90C9 94 14 97 20 98C44 102 78 102 98 97C105 95 111 91 116 86C113 98 104 107 92 109C70 112 46 112 28 109C15 107 7 100 5 90Z"
        />
        <path
          strokeWidth=".8"
          opacity=".55"
          d="M18 114.5H104M32 118.5H88M44 122.5H74"
        />
      </svg>
    </div>
  );
}
