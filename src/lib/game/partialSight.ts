type CargoBand = {
  min: number;
  max: number | null;
  label: string;
  labelZh: string;
};

// The relay sends band minima. Every positive band must cover at least two counts.
export const CARGO_BANDS: readonly CargoBand[] = [
  { min: 0, max: 0, label: "0", labelZh: "0" },
  { min: 1, max: 2, label: "1 to 2", labelZh: "1至2" },
  { min: 3, max: 5, label: "3 to 5", labelZh: "3至5" },
  { min: 6, max: 9, label: "6 to 9", labelZh: "6至9" },
  { min: 10, max: 14, label: "10 to 14", labelZh: "10至14" },
  { min: 15, max: 24, label: "15 to 24", labelZh: "15至24" },
  { min: 25, max: 39, label: "25 to 39", labelZh: "25至39" },
  { min: 40, max: 59, label: "40 to 59", labelZh: "40至59" },
  { min: 60, max: null, label: "60+", labelZh: "60+" },
];

export function cargoBand(count: number): CargoBand {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  for (const band of CARGO_BANDS) {
    if (band.max === null || safe <= band.max) return band;
  }
  return CARGO_BANDS[CARGO_BANDS.length - 1];
}

export function cargoBandLabel(
  count: number,
  locale: "en" | "zh" = "en",
): string {
  const band = cargoBand(count);
  return locale === "zh" ? band.labelZh : band.label;
}

type CaptureSight = "none" | "partial" | "exact";

type CaptureSightInput = {
  isSelf: boolean;
  sameRoom: boolean;
  phase: string | number | null | undefined;
};

export function captureSightFor(input: CaptureSightInput): CaptureSight {
  if (input.isSelf) return "exact";
  if (!input.sameRoom) return "none";
  if (input.phase === "bankruptcy" || input.phase === "endgame") {
    return "exact";
  }
  return "partial";
}
