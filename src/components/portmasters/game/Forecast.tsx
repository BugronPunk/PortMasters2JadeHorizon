import { cn } from "@/lib/utils";

// Which color a part of the purse is drawn in. What is owed is hatched, so
// the parts are told apart without their colors too.
type Fill = "gold" | "due" | "tribute" | "jade";

export type ForecastPart = {
  fill: Fill;
  amount: number;
  // A part without a label is drawn in the bar and named by the result.
  label?: string;
  // The figure beside the label, where it is not the part's own size.
  figure?: number;
};

/**
 * The captain's purse as it will stand once the marks are settled: a bar of
 * its parts, the parts in words, and what it comes to. A part of nothing is
 * left out.
 */
export function Forecast({
  parts,
  good,
  result,
  note,
}: {
  parts: ForecastPart[];
  // Whether it comes out in the captain's favor.
  good: boolean;
  result: React.ReactNode;
  // What the forecast cannot know.
  note?: React.ReactNode;
}) {
  const shown = parts.filter((p) => p.amount > 0);
  return (
    <div className="pm-forecast">
      <div className="pm-forecast-bar" aria-hidden>
        {shown.map((p) => (
          <span
            key={p.fill}
            data-fill={p.fill}
            style={{ flexGrow: p.amount }}
          />
        ))}
      </div>
      <p role="status">
        {shown.map(
          (p) =>
            p.label && (
              <span key={p.fill} className="pm-forecast-part">
                <span aria-hidden data-fill={p.fill} />
                <span>
                  <strong className="pm-num">{p.figure ?? p.amount}</strong>{" "}
                  {p.label}
                </span>
              </span>
            ),
        )}
        <strong
          className={cn(
            "pm-forecast-result pm-num",
            good ? "text-jade-ink" : "text-vermilion-ink",
          )}
        >
          {result}
        </strong>
        {note && <span className="pm-forecast-note">{note}</span>}
      </p>
    </div>
  );
}
