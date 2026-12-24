// The last pass, and the same for every sheet, the mark included. Whatever was
// drawn before, rock, roof, tree or sail, is gone over with one brush: FLOW
// finds which way the shapes run, and HAND lays short strokes along them, tones
// the colors together and lets the silk show through.
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uS; uniform vec2 uRes; in vec2 vUv; out vec4 oC;
float h1(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 32768); q = 1103515245U * ((q >> 1U) ^ q.yx); return float(1103515245U * (q.x ^ (q.y >> 3U))) / float(0xffffffffU); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), u.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p, int o){ float a = .5, s = 0., n = 0.; mat2 m = mat2(.8, .6, -.6, .8); for (int i = 0; i < o; i++) { s += a * vn(p); n += a; a *= .5; p = m * p * 2.03 + 17.3; } return s / n; }
`;
export const FLOW = `${HEAD}
vec3 at(vec2 o){ return texture(uS, vUv + o / uRes).rgb; }
void main(){ vec3 s = vec3(0.); float n = 0.;
  for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) { vec2 o = vec2(i, j); float w = exp(-dot(o, o) / 9.);
    vec3 a = at(o + vec2(-1, -1)), b = at(o + vec2(1, -1)), c = at(o + vec2(-1, 1)), d = at(o + vec2(1, 1));
    vec3 x = (b + d + 2. * at(o + vec2(1, 0)) - a - c - 2. * at(o + vec2(-1, 0))) / 4., y = (c + d + 2. * at(o + vec2(0, 1)) - a - b - 2. * at(o + vec2(0, -1))) / 4.;
    s += w * vec3(dot(x, x), dot(x, y), dot(y, y)); n += w; }
  oC = vec4(s / n, 1.); }`;
export const HAND = `${HEAD}
uniform sampler2D uF, uD; uniform float uSize, uSilk; uniform vec3 uInk, uGlow;
// After the anisotropic Kuwahara filter: eight petals around every spot,
// stretched along the flow, and the calmest of them gives the color.
vec3 stroke(){ vec3 t = texture(uF, vUv).xyz; float q = sqrt(max((t.x - t.z) * (t.x - t.z) + 4. * t.y * t.y, 0.)), l1 = .5 * (t.x + t.z + q), l2 = .5 * (t.x + t.z - q);
  vec2 v = vec2(l1 - t.x, -t.y); v = length(v) > 1e-7 ? normalize(v) : vec2(0., 1.); float phi = -atan(v.y, v.x), A = l1 + l2 > 1e-7 ? (l1 - l2) / (l1 + l2) : 0.;
  float a = uSize * clamp(1. + A, .1, 2.), b = uSize * clamp(1. / (1. + A), .1, 2.), c = cos(phi), s = sin(phi);
  mat2 SR = mat2(.5 / a, 0., 0., .5 / b) * mat2(c, -s, s, c); int mx = int(sqrt(a * a * c * c + b * b * s * s)), my = int(sqrt(a * a * s * s + b * b * c * c));
  float zeta = 2. / uSize, sz = sin(.58), eta = (zeta + cos(.58)) / (sz * sz); vec4 m[8]; vec3 e[8]; for (int k = 0; k < 8; k++) { m[k] = vec4(0.); e[k] = vec3(0.); }
  for (int j = -my; j <= my; j++) for (int i = -mx; i <= mx; i++) { vec2 p = SR * vec2(i, j); if (dot(p, p) > .25) continue; vec3 col = texture(uS, vUv + vec2(i, j) / uRes).rgb; float w[8], z, sum = 0., x = zeta - eta * p.x * p.x, y = zeta - eta * p.y * p.y;
    z = max(0., p.y + x); w[0] = z * z; z = max(0., -p.x + y); w[2] = z * z; z = max(0., -p.y + x); w[4] = z * z; z = max(0., p.x + y); w[6] = z * z;
    p = .70711 * vec2(p.x - p.y, p.x + p.y); x = zeta - eta * p.x * p.x; y = zeta - eta * p.y * p.y;
    z = max(0., p.y + x); w[1] = z * z; z = max(0., -p.x + y); w[3] = z * z; z = max(0., -p.y + x); w[5] = z * z; z = max(0., p.x + y); w[7] = z * z;
    for (int k = 0; k < 8; k++) sum += w[k]; float g = exp(-3.125 * dot(p, p)) / max(sum, 1e-6); for (int k = 0; k < 8; k++) { float u = w[k] * g; m[k] += vec4(col * u, u); e[k] += col * col * u; } }
  vec4 o = vec4(0.); for (int k = 0; k < 8; k++) { if (m[k].w < 1e-6) continue; vec3 mean = m[k].rgb / m[k].w, var = abs(e[k] / m[k].w - mean * mean); float w = 1. / (1. + pow(6000. * (var.r + var.g + var.b), 4.)); o += vec4(mean * w, w); }
  return o.w > 0. ? o.rgb / o.w : texture(uS, vUv).rgb; }
void main(){ // small things keep most of the drawing they came with
  vec3 c = mix(stroke(), texture(uS, vUv).rgb, texture(uD, vUv).r * .85); vec2 a = vUv * vec2(uRes.x / uRes.y, 1.), s = vUv * uRes;
  // one set of pigments: every shadow leans to the ink, every light to the sun
  float l = dot(c, vec3(.3, .59, .11)); c = mix(c, mix(uInk, uGlow, l), .13 * (1. - abs(2. * l - 1.) * .5));
  // the wash settles in the weave, more where the color is deep
  float settle = fbm(a * 9. + .6 * fbm(a * 5., 4), 5) - .5, grain = fbm(s * .42, 3) - .5, weave = (sin(s.x * 1.9 + 2. * vn(s * .05)) + sin(s.y * 2.1 + 2. * vn(s * .05 + 7.))) * .25, deep = mix(1., .55, l);
  c *= 1. + (settle * .11 + grain * .085 * deep + weave * .012) * uSilk; oC = vec4(clamp(c, 0., 1.), 1.); }`;

export type Sheet = {
  url: string;
  size: number;
  silk: number;
  // where the small brush was at work, white on black
  fine?: string;
  tone: string[];
  quality: number | null;
};

// Runs inside the page, like the painting.
export async function finish({
  sheets,
  vert,
  flow,
  hand,
}: {
  sheets: Record<string, Sheet>;
  vert: string;
  flow: string;
  hand: string;
}) {
  const c = document.createElement("canvas");
  const g = c.getContext("webgl2", { preserveDrawingBuffer: true })!;
  g.getExtension("EXT_color_buffer_float");
  g.getExtension("OES_texture_float_linear");
  const program = (text: string) => {
    const p = g.createProgram()!;
    for (const [kind, code] of [
      [g.VERTEX_SHADER, vert],
      [g.FRAGMENT_SHADER, text],
    ] as const) {
      const o = g.createShader(kind)!;
      g.shaderSource(o, code);
      g.compileShader(o);
      if (!g.getShaderParameter(o, g.COMPILE_STATUS))
        throw new Error(g.getShaderInfoLog(o)!);
      g.attachShader(p, o);
    }
    g.bindAttribLocation(p, 0, "aP");
    g.linkProgram(p);
    return p;
  };
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(
    g.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    g.STATIC_DRAW,
  );
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const texture = () => {
    const t = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, t);
    for (const [k, v] of [
      [g.TEXTURE_MIN_FILTER, g.LINEAR],
      [g.TEXTURE_MAG_FILTER, g.LINEAR],
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
    ])
      g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  };
  const first = program(flow),
    second = program(hand);
  const rgb = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const out: Record<string, string> = {};
  for (const [name, { url, fine, size, silk, tone, quality }] of Object.entries(
    sheets,
  )) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const W = (c.width = image.width),
      H = (c.height = image.height);
    const sheet = texture();
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
    const small = texture();
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, W, H);
    if (fine) {
      const map = new Image();
      map.src = fine;
      await map.decode();
      g.texSubImage2D(
        g.TEXTURE_2D,
        0,
        0,
        0,
        W,
        H,
        g.RGBA,
        g.UNSIGNED_BYTE,
        map,
      );
    }
    const run = texture();
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, H);
    const frame = g.createFramebuffer();
    g.viewport(0, 0, W, H);
    for (const p of [first, second]) {
      const last = p === second;
      g.useProgram(p);
      g.bindFramebuffer(g.FRAMEBUFFER, last ? null : frame);
      if (!last)
        g.framebufferTexture2D(
          g.FRAMEBUFFER,
          g.COLOR_ATTACHMENT0,
          g.TEXTURE_2D,
          run,
          0,
        );
      const at = (n: string) => g.getUniformLocation(p, n);
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, sheet);
      g.uniform1i(at("uS"), 0);
      g.uniform2f(at("uRes"), W, H);
      if (last) {
        g.activeTexture(g.TEXTURE1);
        g.bindTexture(g.TEXTURE_2D, run);
        g.uniform1i(at("uF"), 1);
        g.activeTexture(g.TEXTURE2);
        g.bindTexture(g.TEXTURE_2D, small);
        g.uniform1i(at("uD"), 2);
        g.uniform1f(at("uSize"), size);
        g.uniform1f(at("uSilk"), silk);
        g.uniform3fv(at("uInk"), rgb(tone[0]));
        g.uniform3fv(at("uGlow"), rgb(tone[1]));
      }
      g.enable(g.SCISSOR_TEST);
      for (let y = 0; y < H; y += 512)
        for (let x = 0; x < W; x += 512) {
          g.scissor(x, y, 512, 512);
          g.drawArrays(g.TRIANGLES, 0, 3);
          g.flush();
        }
      g.disable(g.SCISSOR_TEST);
      g.finish();
      g.activeTexture(g.TEXTURE0);
    }
    const flat = document.createElement("canvas");
    flat.width = W;
    flat.height = H;
    flat.getContext("2d")!.drawImage(c, 0, 0);
    out[name] =
      quality === null
        ? flat.toDataURL("image/png")
        : flat.toDataURL("image/webp", quality);
  }
  return out;
}
