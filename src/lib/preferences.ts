// How this captain likes to look at the game: the size of its text, the
// palette its goods are drawn in, and whether anything may move. All of it
// stays in this browser. No other captain ever sees it, so there is no server
// round trip and nothing to trust.
//
// The choices are written on <html> as attributes and the stylesheets read
// them there, so a component only asks for one when it draws something with
// it.

export type TextSize = "normal" | "large" | "largest";

export const TEXT_SCALE: Record<TextSize, number> = {
  normal: 1,
  large: 1.12,
  largest: 1.25,
};

export type Preferences = {
  textSize: TextSize;
  // [MANIFEST 16: Colorblind Safe Palette]
  safePalette: boolean;
  still: boolean;
};

export const DEFAULTS: Preferences = {
  textSize: "normal",
  safePalette: false,
  still: false,
};

export const KEYS = {
  textSize: "portmasters_text_size",
  safePalette: "portmasters_colorblind_safe",
  still: "portmasters_still",
};

// The tallest screen, in em, that has no room for bars above and below the
// page: a phone held sideways, or a window as low as one.
export const SHORT_EM = 32.498;

export function readPreferences(): Preferences {
  try {
    const size = localStorage.getItem(KEYS.textSize);
    return {
      textSize: size === "large" || size === "largest" ? size : "normal",
      safePalette: localStorage.getItem(KEYS.safePalette) === "1",
      still: localStorage.getItem(KEYS.still) === "1",
    };
  } catch {
    // Private browsing or a disabled storage API: the defaults.
    return DEFAULTS;
  }
}

// Larger text leaves room for less of it, so a choice of size has to move the
// breakpoints along with the letters. A media query cannot know about that
// choice, which is why the low screen is an attribute as well.
export function writeOnPage({ textSize, safePalette, still }: Preferences) {
  const page = document.documentElement;
  const mark = (name: string, value: string | null) =>
    value === null
      ? page.removeAttribute(name)
      : page.setAttribute(name, value);
  mark("data-text", textSize === "normal" ? null : textSize);
  mark("data-palette", safePalette ? "safe" : null);
  mark("data-motion", still ? "still" : null);
  const low = `(max-height: ${SHORT_EM * TEXT_SCALE[textSize]}em)`;
  mark("data-short", window.matchMedia(low).matches ? "" : null);
}

// The same thing before the first paint, for the inline script in the
// document's body. It runs ahead of every module, so it is written out in
// full; scripts/tests/unit.preferences.ts holds it to the functions above.
export const BOOT_SCRIPT = `(function(){try{
var p=document.documentElement,s=localStorage,z=s.getItem("${KEYS.textSize}"),k=${JSON.stringify(TEXT_SCALE)};
if(z!=="large"&&z!=="largest")z="normal";
if(z!=="normal")p.setAttribute("data-text",z);
if(s.getItem("${KEYS.safePalette}")==="1")p.setAttribute("data-palette","safe");
if(s.getItem("${KEYS.still}")==="1")p.setAttribute("data-motion","still");
if(matchMedia("(max-height: "+${SHORT_EM}*k[z]+"em)").matches)p.setAttribute("data-short","");
}catch(e){}})()`;
