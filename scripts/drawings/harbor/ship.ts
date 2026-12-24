// The ship, and the mark of the game made from her. SHIP models an ocean trader
// of the Fujian coast as a solid: a deep hull of dark timber with a limed
// bottom, a high stern, a jade brow over a painted eye, and three stiff sails
// of cloth and battens. She is lit alone for the harbor painting, by day and by
// night, or before a jade moon as the mark of the game.
export const SHIP = `#version 300 es
precision highp float; precision highp int;
// 0 is the boat alone, for the painting; 1 is the whole mark.
uniform float uN, uMark, uNight; uniform vec2 uOff; uniform sampler2D uSea; in vec2 vUv; out vec4 oC;
uint uh(uvec2 q){ q = 1103515245U * ((q >> 1U) ^ q.yx); return 1103515245U * (q.x ^ (q.y >> 3U)); }
float h1(vec2 p){ return float(uh(uvec2(ivec2(floor(p)) + 32768))) / float(0xffffffffU); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), u.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p, int o){ float a = .5, s = 0., n = 0.; mat2 m = mat2(.8, .6, -.6, .8); for (int i = 0; i < o; i++) { s += a * vn(p); n += a; a *= .5; p = m * p * 2.03 + 17.3; } return s / n; }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
float rbox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }

// --- the ship. x runs from stern to bow, y up from the waterline, z toward the viewer.
const float BOW = 2.05, STERN = -2.05, PI = 3.14159;
float fore(float x){ return clamp((x + .10) / 2.15, 0., 1.1); }
float aft(float x){ return clamp((-x - .10) / 1.95, 0., 1.1); }
float sheer(float x){ return .34 + .44 * pow(fore(x), 2.3) + .50 * pow(aft(x), 2.2); }
float keel(float x){ return -.34 + .56 * pow(fore(x), 3.) + .46 * pow(aft(x), 3.2); }
float beam(float x){ return .54 * (1. - .66 * pow(fore(x), 2.4) - .36 * pow(aft(x), 2.6)); }
float flare(float t){ return .10 + .90 * pow(clamp(t, 0., 1.), .52); }
// both ends lean out over the water, the bow far more
float rake(vec3 p){ float dy = max(sheer(p.x) - p.y, 0.); return p.x + dy * (p.x > 0. ? .95 * smoothstep(.3, 2., p.x) : -.45 * smoothstep(.4, 2., -p.x)); }
float side(vec3 q){ float s = sheer(q.x), k = keel(q.x); return beam(q.x) * flare((q.y - k) / (s - k)); }
// a deep hull, open above the deck, with a raised rail all round
float hull(vec3 p){ vec3 q = vec3(rake(p), p.yz); float s = sheer(q.x), w = side(q), ends = max(q.x - BOW, STERN - q.x); float o = max(max(abs(q.z) - w, q.y - s), max(keel(q.x) - q.y, ends)); float i = max(max(abs(q.z) - w + .035, s - .12 - q.y), ends + .07); return max(o, -i) * .5; }

// --- the sails: a stiff fan of cloth between battens. Each has its mast, foot,
// height at the mast, breadth, share before the mast, count of panels and swing.
struct Rig { vec3 at; float high, wide, lead, n, turn, lean; };
Rig rig(int i){ if (i == 0) return Rig(vec3(.16, .98, 0.), 2.62, 1.52, .19, 8., -.34, .02); if (i == 1) return Rig(vec3(1.34, 1.02, 0.), 1.46, .98, .20, 6., -.40, .13); return Rig(vec3(-1.50, 1.34, 0.), 1.10, .74, .18, 5., -.30, -.06); }
float rise(float v){ return .03 + .60 * pow(v, 1.7); }
float reach(Rig r, float v){ return r.wide * (1. + .20 * sin(PI * pow(v, .85)) - .34 * v * v * v); }
vec3 turned(vec3 p, Rig r){ p -= r.at; p.x -= p.y * r.lean; float c = cos(r.turn), s = sin(r.turn); p.xz = mat2(c, -s, s, c) * p.xz; return p; }
// u runs aft from the luff, v up from the foot, w is the breadth there
vec3 cloth(vec3 q, Rig r){ float v = q.y / r.high, w = r.wide, u = 0.; for (int k = 0; k < 4; k++) { float c = clamp(v, 0., 1.); w = reach(r, c); u = (w * r.lead - q.x) / w; v = (q.y - clamp(u, -.05, 1.1) * w * rise(c)) / r.high; } return vec3(u, v, w); }
float belly(vec3 k, Rig r){ float u = clamp(k.x, 0., 1.), v = clamp(k.y, 0., 1.), f = abs(sin(PI * v * r.n)); return .05 + k.z * (.115 * sin(PI * pow(u, .72)) * (.65 + .5 * sin(PI * v)) + .05 * u * u) + .030 * f * sin(PI * u); }
vec3 leech(Rig r, float v, float u){ float w = reach(r, v); vec3 q = vec3(w * (r.lead - u), v * r.high + u * w * rise(v), 0.); q.z = belly(vec3(u, v, w), r); float c = cos(r.turn), s = sin(r.turn); q.xz = mat2(c, s, -s, c) * q.xz; q.x += q.y * r.lean; return q + r.at; }
// lines from the batten ends down to the deck, found once for the whole picture
vec3 LA[11], LB[11];
void lines(){ int n = 0; for (int i = 0; i < 3; i++) { Rig r = rig(i); int m = i == 0 ? 5 : 3; vec3 to = i == 0 ? vec3(-1.30, sheer(-1.30) + .32, .10) : i == 1 ? vec3(.10, .62, .12) : vec3(-2.02, .98, .06); for (int k = 0; k < m; k++) { LA[n] = leech(r, float(k) / r.n, 1.02); LB[n] = to; n++; } } }

vec2 mn(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec3 lean(vec3 p){ float c = cos(.055), n = sin(.055); p.yz = mat2(c, n, -n, c) * p.yz; return p; }
vec3 unlean(vec3 p){ float c = cos(.055), n = sin(.055); p.yz = mat2(c, -n, n, c) * p.yz; return p; }
vec2 sails(vec3 p){ vec2 d = vec2(1e3, 0.); for (int i = 0; i < 3; i++) { Rig r = rig(i); vec3 q = turned(p, r); float room = length(q - vec3(-r.wide * .3, r.high * .6, .1)) - r.high * .78 - .2; if (room > .25) { d = mn(d, vec2(room, 0.)); continue; }
    vec3 k = cloth(q, r); float z = q.z - belly(k, r), f = abs(sin(PI * clamp(k.y, 0., 1.) * r.n)); float inset = .030 * f; float e = max(max(-k.x * k.z + inset * .4, (k.x - 1.) * k.z + inset), max(-k.y, k.y - 1.) * r.high);
    d = mn(d, vec2(max(e, abs(z) - .007) * .62, 10. + float(i)));
    float row = clamp(floor(k.y * r.n + .5), 0., r.n), gap = (k.y - row / r.n) * r.high, thick = (row < .5 || row > r.n - .5) ? .026 : .0125; d = mn(d, vec2(max(length(vec2(gap, z - thick * .6)) - thick, max(-k.x, k.x - 1.015) * k.z - .02) * .62, 3.2)); }
  return d; }
vec2 map(vec3 p){ p = lean(p); vec2 d = vec2(hull(p), 1.); vec3 q = vec3(rake(p), p.yz); float s = sheer(q.x), w = side(q), ends = max(q.x - BOW - .015, STERN - .015 - q.x), az = abs(p.z);
  // rubbing strakes along the side, and the cap of the rail
  d = mn(d, vec2(max(length(vec2(az - w, q.y - s)) - .024, ends) * .55, 2.6)); d = mn(d, vec2(max(length(vec2(az - w, q.y - s + .135)) - .019, ends) * .55, 2.)); d = mn(d, vec2(max(length(vec2(az - w, q.y - s + .235)) - .015, ends) * .55, 2.5));
  // the house on the high stern: posts, latticed windows, a hipped roof that lifts at its corners
  vec3 h = p - vec3(-1.62, sheer(-1.62) + .035, 0.); h.y -= -h.x * .10; d = mn(d, vec2(rbox(h, vec3(.33, .15, .27), .01) * .9, 4.)); float up = .11 * pow(clamp(length(h.xz / vec2(.44, .38)) - .55, 0., 1.), 2.); vec3 rf = h - vec3(0., .185 + up, 0.); float sl = .10 * (1. - max(abs(rf.x) / .45, abs(rf.z) / .39)); d = mn(d, vec2(max(max(rf.y - sl, -rf.y - .015), max(abs(rf.x) - .45, abs(rf.z) - .39)) * .7, 8.)); d = mn(d, vec2(max(abs(max(abs(rf.x) - .45, abs(rf.z) - .39)) - .012, abs(rf.y + .004) - .014) * .7, 2.));
  // the mat shelter amidships, a hatch, and the windlass on the foredeck
  vec3 m = p - vec3(-.52, .27, 0.); d = mn(d, vec2(max(abs(length(vec2(m.y * .95, m.z)) - .33) - .014, max(abs(m.x) - .40, -m.y)) * .8, 8.5)); d = mn(d, vec2(rbox(p - vec3(.62, sheer(.62) - .09, 0.), vec3(.17, .05, .16), .015), 2.5)); vec3 g = p - vec3(1.62, sheer(1.62) - .02, 0.); d = mn(d, vec2(max(length(g.xy) - .035, abs(g.z) - .20), 3.));
  // masts, rudder, and a gilt ball at each masthead
  d = mn(d, vec2(cap(p, vec3(.10, .1, 0.), vec3(.275, 4.86, 0.), .046 - .0055 * p.y), 3.)); d = mn(d, vec2(cap(p, vec3(1.22, .2, 0.), vec3(1.70, 3.36, 0.), .036 - .005 * p.y), 3.)); d = mn(d, vec2(cap(p, vec3(-1.47, .6, 0.), vec3(-1.62, 2.98, 0.), .032 - .005 * p.y), 3.));
  d = mn(d, vec2(min(length(p - vec3(.275, 4.89, 0.)) - .040, min(length(p - vec3(1.70, 3.38, 0.)) - .032, length(p - vec3(-1.62, 3.0, 0.)) - .030)), 2.));
  vec3 rd = p - vec3(-2.03, .18, 0.); rd.x += rd.y * .28; d = mn(d, vec2(max(rbox(rd, vec3(.17, .50, .022), .01), -1e3) * .8, 2.5));
  // the great lantern over the stern
  vec3 l = p - vec3(-2.03, 1.36, 0.); d = mn(d, vec2(max(length(l.xz) - .055 + .012 * abs(l.y) * 9., abs(l.y) - .075) * .8, 9.)); d = mn(d, vec2(cap(p, vec3(-2.0, .84, 0.), vec3(-2.03, 1.27, 0.), .010), 3.)); d = mn(d, vec2(max(length(l.xz) - .070 + (l.y - .08) * .9, abs(l.y - .10) - .025) * .7, 2.));
  d = mn(d, sails(p)); for (int i = 0; i < 11; i++) d = mn(d, vec2(cap(p, LA[i], LB[i], .0048), 6.));
  d = mn(d, vec2(cap(p, vec3(1.69, 3.18, 0.), vec3(2.02, .80, 0.), .0055), 6.)); d = mn(d, vec2(cap(p, vec3(.26, 4.5, 0.), vec3(1.50, 1.9, 0.), .0055), 6.));
  // long pennants from the mastheads
  vec3 f = p - vec3(.265, 4.72, 0.); float o = -f.x; d = mn(d, vec2(max(max(abs(f.y - .05 * sin(o * 6. + .4) * o * 1.6 + .03 * o) - .070 * (1. - o / 1.02), abs(f.z - .07 * sin(o * 7.) * o) - .006), max(-o, o - 1.)) * .5, 7.)); f = p - vec3(1.69, 3.26, 0.); o = -f.x; d = mn(d, vec2(max(max(abs(f.y - .05 * sin(o * 8. + 1.) * o * 1.6) - .050 * (1. - o / .64), abs(f.z - .05 * sin(o * 9.) * o) - .005), max(-o, o - .62)) * .5, 7.));
  return d; }
vec3 nrm(vec3 p){ vec2 e = vec2(.0014, -.0014); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
float shadow(vec3 o, vec3 l){ float r = 1., t = .03; for (int i = 0; i < 64; i++) { float d = map(o + l * t).x; r = min(r, 13. * d / t); t += clamp(d, .012, .16); if (r < .01 || t > 4.5) break; } return clamp(r, 0., 1.); }
float ao(vec3 p, vec3 n){ float a = 0., w = 1.; for (int i = 1; i < 6; i++) { float h = .05 * float(i); a += (h - map(p + n * h).x) * w; w *= .72; } return clamp(1. - 1.5 * a, 0., 1.); }
// The sun or the moon stands behind her and shines through the cloth. A softer
// light from the open sky fills the side we see.
const vec3 BACK = normalize(vec3(-.50, .46, -.62)), FILL = normalize(vec3(.72, .62, .42));
float dark(){ return max(uNight, uMark); }
vec3 around(vec3 r){ float h = r.y + .035 * (fbm(r.xz * 5., 3) - .5); vec3 up = mix(mix(vec3(.80, .88, .84), vec3(.42, .64, .68), smoothstep(0., .8, h)), mix(vec3(.16, .40, .43), vec3(.016, .070, .130), smoothstep(0., .7, h)), dark()); vec3 hills = mix(vec3(.16, .38, .38), vec3(.012, .085, .105), dark()); vec3 low = mix(vec3(.34, .56, .54), vec3(.010, .070, .090), dark()); float hl = .10 + .10 * vn(vec2(atan(r.x, r.z) * 4., 1.)); vec3 c = mix(hills, up, smoothstep(hl, hl + .02, h)); c = mix(low * (.7 + .9 * fbm(vec2(atan(r.x, r.z) * 9., h * 60.), 3)), c, smoothstep(-.01, .01, h)); return c + mix(vec3(1., .86, .60), vec3(1., .80, .48), dark()) * pow(max(dot(r, BACK), 0.), 60.) * 2.; }
vec3 timber(vec2 p, vec3 a, vec3 b){ return mix(a, b, fbm(p * vec2(4., 46.), 4)); }
vec3 shade(vec3 P, vec3 rd, float m){ vec3 n = nrm(P); if (dot(n, rd) > 0.) n = -n; vec3 p = lean(P); float o = ao(P, n), fr = pow(1. - max(dot(n, -rd), 0.), 5.), D = dark();
  vec3 sunC = mix(vec3(1.34, 1.04, .70), vec3(1.26, .92, .54), D), fillC = mix(vec3(1.05, 1.03, .94), vec3(.46, .62, .70), D), sky = mix(vec3(.42, .56, .58), vec3(.050, .140, .190), D), alb = vec3(.8), em = vec3(0.); float sp = .12, gl = 26., env = 0.;
  vec3 oil = vec3(.046, .019, .010), oilHi = vec3(.165, .068, .030), gilt = vec3(.72, .43, .115), lac = vec3(.31, .026, .014), jade = vec3(.008, .165, .135);
  if (m < 1.5) { vec3 q = vec3(rake(p), p.yz); float s = sheer(q.x), y = q.y; bool deck = lean(P + n).y - p.y > .75; float plank = abs(fract((y - keel(q.x)) / (s - keel(q.x)) * 13.) - .5) * 2.; alb = timber(vec2(q.x, y), oil, oilHi) * mix(.55, 1., smoothstep(1., .90, plank));
    // lacquer below the rail, dark timber, and the white lime that keeps worms from the bottom
    alb = mix(alb, lac * (.85 + .3 * fbm(vec2(q.x * 5., y * 40.), 3)), smoothstep(s - .137, s - .133, y)); alb = mix(alb, vec3(.80, .78, .68) * (.80 + .28 * fbm(q.xy * vec2(3., 14.), 4)), smoothstep(.006, -.006, y - .045 - .10 * pow(fore(q.x), 3.)));
    // a jade brow over a painted eye
    vec2 e = vec2(q.x - 1.52, y - (s - .325)); float brow = smoothstep(.010, .0, abs(e.y - .085 - .16 * e.x) - .040 * smoothstep(-.42, .1, e.x) * smoothstep(.62, .3, e.x)); alb = mix(alb, jade, brow); float eye = length(e * vec2(1., 1.25)); alb = mix(alb, gilt, smoothstep(.092, .086, eye)); alb = mix(alb, vec3(.92, .90, .82), smoothstep(.078, .072, eye)); alb = mix(alb, vec3(.012), smoothstep(.042, .036, length((e - vec2(.018, -.006)) * vec2(1., 1.2)))); sp = .45; gl = 50.; env = .35;
    if (deck) { float pl = abs(fract(p.z * 15.) - .5) * 2.; alb = timber(p.xz + floor(p.z * 15.), vec3(.30, .165, .075), vec3(.60, .38, .19)) * mix(.4, 1., smoothstep(1., .88, pl)); sp = .1; env = 0.; } }
  else if (m < 2.2) { alb = gilt; sp = .8; gl = 36.; env = .30; }
  else if (m < 2.7) { alb = timber(p.xy, oil * 1.7, oilHi * 1.7); sp = .5; gl = 44.; env = .2; }
  else if (m < 3.1) { alb = timber(p.yx * vec2(1., .7), vec3(.26, .11, .045), vec3(.52, .27, .11)); sp = .5; gl = 40.; env = .2; }
  else if (m < 3.5) { alb = mix(vec3(.40, .21, .080), vec3(.60, .36, .15), fbm(p.xy * 9., 3)); sp = .3; }
  else if (m < 4.5) { vec3 h = p - vec3(-1.62, sheer(-1.62) + .035, 0.); h.y += h.x * .10; bool x = abs(lean(P + n).x - p.x) > .7; float a = x ? h.z / .27 : h.x / .33, b = h.y / .15; vec2 c = vec2(fract((a * .5 + .5) * 4.), b * .5 + .5); float frame = max(step(abs(c.x - .5), .40) * step(.20, c.y) * step(c.y, .90), 0.), lat = max(step(.36, abs(fract(c.x * 5.) - .5)), step(.38, abs(fract(c.y * 5.) - .5))); alb = mix(lac * .9, mix(vec3(.74, .60, .36), lac * .5, lat), frame); em = vec3(1.7, .82, .26) * D * frame * (1. - lat) * .9; }
  else if (m < 6.5) { alb = vec3(.50, .40, .27); }
  else if (m < 7.5) { alb = vec3(.60, .060, .028); em = alb * sunC * .30; }
  else if (m < 8.2) { vec3 h = p - vec3(-1.62, 0., 0.); float t = abs(fract((abs(h.x) / .45 > abs(h.z) / .39 ? h.z : h.x) * 15.) - .5) * 2.; alb = mix(jade * .5, jade * 1.6, smoothstep(.15, .9, t)); n = normalize(vec3(n.x, 1.2, n.z)); sp = .25; env = 0.; }
  else if (m < 8.7) { vec2 c = vec2(p.x * 26., atan(p.z, p.y - .27) * 13.); alb = mix(vec3(.38, .25, .11), vec3(.72, .55, .29), .5 + .5 * sin(c.x * 3.14) * sin(c.y * 3.14)); }
  else if (m < 9.5) { alb = vec3(.80, .22, .07); em = mix(vec3(.32, .10, .03), vec3(2.6, 1.15, .34), D); }
  if (m > 9.7) { Rig r = rig(int(m - 9.9)); vec3 k = cloth(turned(p, r), r); float row = fract(k.y * r.n), seam = abs(fract(k.x * k.z / .235 + .04 * k.y) - .5) * 2., weave = fbm(vec2(k.x * k.z * 60., k.y * r.high * 14.), 3);
    // woven cloth the color of old silk, warmer toward the foot, patched panel by panel
    alb = mix(vec3(.72, .44, .19), vec3(.95, .76, .47), smoothstep(-.1, .75, k.y)) * (.95 + .09 * h1(vec2(floor(k.y * r.n), m))) * (.93 + .13 * weave); float line = smoothstep(.955, .985, seam); alb *= 1. - .20 * line; float near_ = min(row, 1. - row) * r.high / r.n; alb *= 1. - .22 * smoothstep(.05, .012, near_);
    float cr = sin(k.x * k.z * 40. + 3. * sin(k.y * 9.)) * exp(-near_ * 24.); n = normalize(n + unlean(vec3(cr * .10, 0., 0.)) + vec3(0., .16 * (fbm(vec2(k.x * 5., k.y * r.n * .9), 3) - .5), 0.));
    float edge = smoothstep(.04, .02, min(min(k.x, 1. - k.x) * k.z, 1.)), thick = 1. - .35 * line - .35 * edge, lit = max(dot(n, FILL), 0.) * shadow(P + n * .02, FILL), far_ = shadow(P - n * .04 + BACK * .03, BACK), through = pow(max(dot(-n, BACK), 0.), .8) * far_ * max(thick, .2);
    vec3 c = alb * (fillC * lit * .74 + sky * (.60 + .40 * n.y) * o + sunC * vec3(1.05, .80, .50) * through * mix(.95, 1.10, D)); return c + sky * fr * .15; }
  float sh = shadow(P + n * .014, FILL), sb = shadow(P + n * .014, BACK), df = max(dot(n, FILL), 0.) * sh, db = max(dot(n, BACK), 0.) * sb; vec3 c = alb * (fillC * df * 1.05 + sunC * db * 1.5 + sky * (.60 + .45 * n.y) * o); vec3 rf = reflect(rd, n); c = mix(c, around(rf), env * (.05 + .90 * fr) * mix(.4, 1., o)); c += (fillC * pow(max(dot(n, normalize(FILL - rd)), 0.), gl) * sh * .5 + sunC * pow(max(dot(n, normalize(BACK - rd)), 0.), gl) * sb * 1.3) * sp; return c + em; }

// the water she parts: a curl at the stem, lace along the side, a wake astern
float foam(vec2 z){ float side = abs(z.y - .03) - beam(z.x + .30 * smoothstep(1., 2., z.x)) * .86; float along = clamp((1.75 - z.x) / 3.6, 0., 1.3); float lace = fbm(z * vec2(3.4, uMark > .5 ? 1.3 : 6.5) + .8 * fbm(z * 3., 3), 3); float close = smoothstep(.055 + .16 * along, .0, abs(side - .02 - .05 * along)) * smoothstep(1.84, 1.62, z.x) * smoothstep(-3.6, -1.6, z.x); float arm = smoothstep(.085, .0, abs(abs(z.y) - .06 - (1.72 - z.x) * .235)) * smoothstep(1.72, 1.45, z.x) * smoothstep(-2.6, .2, z.x); return clamp(close * smoothstep(.40, .62, lace + .22 * smoothstep(.9, 1.7, z.x)) + (1. - uMark) * arm * .75 * smoothstep(.46, .64, lace), 0., 1.); }
vec3 grade(vec3 c){ c *= 1.06; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(.4545 * 1.10)); return c; }
void main(){ lines(); vec2 px = (vUv * uN + uOff) / uN, u = px * 2. - 1.; vec3 ro = uMark > .5 ? vec3(7.4, 1.35, 10.6) : vec3(5.0, 5.2, 11.6), ta = vec3(.10, uMark > .5 ? 2.06 : 1.72, .35); vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(0, 1, 0))), q = cross(r, f); vec2 v = u - (uMark > .5 ? vec2(-.035, -.03) : vec2(0., -.02)); vec3 rd = normalize(f + (v.x * r + v.y * q) * (uMark > .5 ? .232 : .300));
  float t = 8., m = 0.; bool hit = false; for (int i = 0; i < 520; i++) { vec2 d = map(ro + rd * t); if (d.x < .00020 * t) { m = d.y; hit = true; break; } t += d.x * .80; if (t > 18.) break; }
  vec3 p = ro + rd * t; float wl = .010 * sin(p.x * 7. + p.z * 3.) + .006 * sin(p.x * 17. + 1.) + .11 * exp(-pow((p.x - 1.60) / .16, 2.)) * exp(-p.z * p.z * 9.), tw = (wl - ro.y) / rd.y; vec3 pw = ro + rd * tw; bool up = hit && (p.y > wl || rd.y >= 0.);
  vec3 white = mix(vec3(.92, .96, .93), vec3(.42, .66, .68), dark());
  // alone she is cut out, and brings only what the water shows of her
  if (uMark < .5) { if (up) { oC = vec4(grade(shade(p, rd, m)), 1.); return; } if (rd.y >= 0.) { oC = vec4(0.); return; }
    vec2 z = pw.xz; float n = fbm(z * vec2(1.3, 5.) + .5 * fbm(z * 2., 3), 4) - .5; vec3 r2 = normalize(vec3(rd.x + n * .09, -rd.y + n * .15, rd.z)); float tt = .02, m2 = 0.; bool h2 = false; for (int i = 0; i < 130; i++) { vec2 d = map(pw + r2 * tt); if (d.x < .004) { h2 = true; m2 = d.y; break; } tt += d.x; if (tt > 9.) break; }
    float beside = smoothstep(.42, .0, length(max(abs(z) - vec2(1.45, .16), 0.))), a = beside * .34; vec3 k = mix(vec3(.05, .20, .21), vec3(.010, .050, .075), dark());
    if (h2) { float b = .70 * exp(-tt * .75) * smoothstep(-.16, .08, n + .10 - .05 * tt); k = mix(k, shade(pw + r2 * tt, r2, m2) * mix(vec3(.72, .86, .84), vec3(.42, .62, .66), dark()), b / max(b + a * (1. - b), .001)); a = b + a * (1. - b); }
    float w = foam(z) * .85; k = grade(mix(k, white * 1.2, w)); a = w + a * (1. - w); oC = vec4(k * a, a); return; }
  vec3 c = texture(uSea, px).rgb; c = c * c; float down = smoothstep(-.18, -.34, u.y);
  vec2 om = (px - vec2(.40, .62)) / .27; float mr = length(om), disc = smoothstep(1.01, .985, mr) * smoothstep(.36, .46, c.r); float lum = dot(c, vec3(.25, .60, .15)); vec3 ground = mix(vec3(lum), c, .90) * vec3(.50, .92, 1.04); ground *= mix(.56, .36, smoothstep(.0, -.5, u.y)); ground *= mix(1., .55, smoothstep(.2, 1.1, abs(u.x)));
  float glow = exp(-max(mr - .9, 0.) * 2.6); ground += vec3(.20, .62, .52) * glow * .10 * (1. - down); vec3 moon = mix(vec3(.50, .80, .66), vec3(.075, .36, .33), smoothstep(-.1, 1.30, length(om - vec2(-.30, .36)))) * (.80 + .30 * c.g); c = mix(ground, moon, disc); float road = exp(-pow((px.x - .40) / .11, 2.)) * down; c += vec3(.62, .72, .46) * road * smoothstep(.10, .30, lum) * .75;
  if (up) c = shade(p, rd, m);
  else if (rd.y < 0.) { vec2 z = pw.xz; float n = fbm(z * vec2(1.5, 3.) + .5 * fbm(z * 2., 3), 4) - .5; vec3 r2 = normalize(vec3(rd.x + n * .045, -rd.y + n * .045, rd.z)); float tt = .02, m2 = 0.; bool h2 = false; for (int i = 0; i < 130; i++) { vec2 d = map(pw + r2 * tt); if (d.x < .004) { h2 = true; m2 = d.y; break; } tt += d.x; if (tt > 9.) break; }
    float near_ = smoothstep(.55, .0, length(max(abs(z) - vec2(1.5, .2), 0.))); c = mix(c, c * .35, near_ * .7);
    if (h2) c = mix(c, shade(pw + r2 * tt, r2, m2) * vec3(.34, .56, .60), .62 * smoothstep(5., .1, tt) * (.55 + .45 * smoothstep(-.12, .10, n))); c = mix(c, white, foam(z) * .9); }
  c = grade(c); c *= 1. - .30 * smoothstep(.80, 1.50, length(u)); oC = vec4(clamp(c, 0., 1.), 1.); }`;

export type Boats = Partial<Record<"mark" | "day" | "night", string>>;

// Where she sits in her own picture: her middle at the waterline, and how much
// of the width she takes from stern to bow.
export const BERTH = { x: 0.511, y: 0.722, length: 0.505 };

// Runs inside the page, like the painting.
export async function launch({
  ship,
  vert,
  sea,
}: {
  ship: string;
  vert: string;
  sea?: string;
}) {
  const N = 1024,
    A = 3;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("webgl2", {
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
  })!;
  const p = g.createProgram()!;
  for (const [kind, text] of [
    [g.VERTEX_SHADER, vert],
    [g.FRAGMENT_SHADER, ship],
  ] as const) {
    const o = g.createShader(kind)!;
    g.shaderSource(o, text);
    g.compileShader(o);
    if (!g.getShaderParameter(o, g.COMPILE_STATUS))
      throw new Error(g.getShaderInfoLog(o)!);
    g.attachShader(p, o);
  }
  g.bindAttribLocation(p, 0, "aP");
  g.linkProgram(p);
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(
    g.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    g.STATIC_DRAW,
  );
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const set = (name: string, v: number) =>
    g.uniform1f(g.getUniformLocation(p, name), v);
  set("uN", N);
  // The mark stands before a finished sheet; alone, she needs none.
  if (sea) {
    const sheet = new Image();
    sheet.src = sea;
    await sheet.decode();
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, sheet);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
  }

  // Nine looks at every spot, a little apart, so that the rigging stays clean.
  const picture = (whole: number, night: number) => {
    set("uMark", whole);
    set("uNight", night);
    const sum = new Float32Array(N * N * 4),
      px = new Uint8Array(N * N * 4);
    for (let look = 0; look < A * A; look++) {
      g.uniform2f(
        g.getUniformLocation(p, "uOff"),
        ((look % A) + 0.5) / A - 0.5,
        (Math.floor(look / A) + 0.5) / A - 0.5,
      );
      g.enable(g.SCISSOR_TEST);
      for (let y = 0; y < N; y += 128)
        for (let x = 0; x < N; x += 128) {
          g.scissor(x, y, 128, 128);
          g.drawArrays(g.TRIANGLES, 0, 3);
          g.flush();
        }
      g.readPixels(0, 0, N, N, g.RGBA, g.UNSIGNED_BYTE, px);
      for (let k = 0; k < px.length; k++) sum[k] += px[k];
    }
    const flat = document.createElement("canvas");
    flat.width = flat.height = N;
    const f = flat.getContext("2d")!;
    const im = f.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const from = ((N - 1 - y) * N + x) * 4,
          to = (y * N + x) * 4,
          seen = sum[from + 3] / 255;
        for (let k = 0; k < 3; k++)
          im.data[to + k] = seen ? sum[from + k] / seen : 0;
        im.data[to + 3] = sum[from + 3] / (A * A);
      }
    f.putImageData(im, 0, 0);
    return flat.toDataURL("image/png");
  };
  return sea
    ? { mark: picture(1, 1) }
    : { day: picture(0, 0), night: picture(0, 1) };
}

// Cuts the finished mark to a soft square with a hairline of light. A small one
// is cut closer, so that the sails still fill it in a header or a browser tab.
// Also runs inside the page.
export async function cut({
  sheet,
  size,
  view,
}: {
  sheet: string;
  size: number;
  // The part of the sheet to show: left, top and side, as shares of it.
  view: number[];
}) {
  const picture = new Image();
  picture.src = sheet;
  await picture.decode();
  const N = picture.width;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const k = c.getContext("2d")!;
  const outline = (inset: number) => {
    const r = N / 2 - inset;
    k.beginPath();
    for (let a = 0; a < 720; a++) {
      const co = Math.cos((a * Math.PI) / 360),
        si = Math.sin((a * Math.PI) / 360);
      const at = (v: number) =>
        N / 2 + r * Math.sign(v) * Math.pow(Math.abs(v), 2 / 5);
      k.lineTo(at(co), at(si));
    }
    k.closePath();
  };
  outline(2);
  k.save();
  k.clip();
  const [left, top, side] = view.map((v) => v * N);
  k.drawImage(picture, left, top, side, side, 0, 0, N, N);
  k.restore();
  const rim = k.createLinearGradient(0, 0, 0, N);
  rim.addColorStop(0, "rgb(255 255 255 / .42)");
  rim.addColorStop(0.5, "rgb(255 255 255 / .10)");
  rim.addColorStop(1, "rgb(255 255 255 / .22)");
  k.lineWidth = 7;
  k.strokeStyle = rim;
  outline(6);
  k.stroke();

  let now = c;
  while (now.width > size) {
    const next = document.createElement("canvas");
    next.width = next.height = Math.max(size, now.width >> 1);
    const n = next.getContext("2d")!;
    n.imageSmoothingQuality = "high";
    n.drawImage(now, 0, 0, next.width, next.height);
    now = next;
  }
  return [now.toDataURL("image/webp", 0.92), now.toDataURL("image/png")];
}
