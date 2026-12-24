// Paints the finished sheets inside a page: the shaders lay down the mountains
// and the water, and then everything small goes on with a fine brush.
import type { Land } from "./land";
import type { BERTH, Boats } from "./ship";
import type { Models } from "./models";
import type { Frame, Point, Theme } from "./world";

export type Job = {
  boats: Boats;
  berth: typeof BERTH;
  box: number[];
  close: number[];
  groves: number[][];
  land: Omit<Land, "ground" | "hue"> & { ground: string; hue: string };
  frames: Record<string, Frame>;
  themes: Record<string, Theme>;
  src: Record<"VERT" | "RELIEF" | "DRAG" | "VIEW" | "WASH" | "MODELS", string>;
};
type Uniforms = Record<string, number | number[]>;
type Tree = {
  x: number;
  y: number;
  z: number;
  s: number;
  r: number;
  gold: boolean;
};
type Seen = {
  HM: Float32Array;
  N: number;
  depth: Float32Array;
  w: number;
  h: number;
};

export async function paint({
  box,
  close,
  groves,
  land,
  frames,
  themes,
  boats,
  berth,
  src,
}: Job) {
  const moored: Record<string, HTMLImageElement> = {};
  for (const [name, url] of Object.entries(boats)) {
    moored[name] = new Image();
    moored[name].src = url;
    await moored[name].decode();
  }
  const glc = document.createElement("canvas");
  const gl = glc.getContext("webgl2", {
    antialias: false,
    preserveDrawingBuffer: true,
  })!;
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  const sh = (t: number, s: string) => {
    const o = gl.createShader(t)!;
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(o)!);
    return o;
  };
  const prog = (f: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, src.VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f));
    gl.bindAttribLocation(p, 0, "aP");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p)!);
    return p;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (w: number, h: number, i: number, lin: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, i, w, h);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, lin ? gl.LINEAR : gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const fbo = (...ts: WebGLTexture[]) => {
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    ts.forEach((t, i) =>
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + i,
        gl.TEXTURE_2D,
        t,
        0,
      ),
    );
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return f;
  };
  const run = (
    p: WebGLProgram,
    w: number,
    h: number,
    u: Uniforms,
    tx: WebGLTexture[] = [],
    names: string[] = [],
    whole?: number[],
  ) => {
    gl.useProgram(p);
    if (whole) u = { ...u, uWhole: whole };
    gl.viewport(0, 0, w, h);
    for (const [k, v] of Object.entries(u)) {
      const l = gl.getUniformLocation(p, k);
      if (typeof v === "number") gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v);
      else if (v.length === 3) gl.uniform3fv(l, v);
      else gl.uniform4fv(l, v);
    }
    tx.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(gl.getUniformLocation(p, names[i]), i);
    });
    gl.enable(gl.SCISSOR_TEST);
    const s = 512;
    for (let y = 0; y < h; y += s)
      for (let x = 0; x < w; x += s) {
        gl.scissor(x, y, s, s);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.flush();
      }
    gl.finish();
    gl.disable(gl.SCISSOR_TEST);
  };
  const N = 6144,
    hT = tex(N, N, gl.R32F, true),
    mT = tex(N, N, gl.RGBA16F, true),
    dT = tex(N, N, gl.RGBA8, true);
  const up = (b: string) => {
    const s = atob(b),
      u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const t = tex(land.NX, land.NZ, gl.RGBA32F, true);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      land.NX,
      land.NZ,
      gl.RGBA,
      gl.FLOAT,
      new Float32Array(u.buffer),
    );
    return t;
  };
  const L0 = up(land.ground),
    L1 = up(land.hue);
  const CW = 9216,
    CH = Math.round((CW * (close[3] - close[1])) / (close[2] - close[0])),
    hN = tex(CW, CH, gl.R32F, true),
    mN = tex(CW, CH, gl.RGBA16F, true),
    dN = tex(CW, CH, gl.RGBA8, true);
  const relief = prog(src.RELIEF),
    drag = prog(src.DRAG);
  fbo(hN, mN);
  run(relief, CW, CH, { uBox: close }, [L0, L1], ["uL0", "uL1"], box);
  fbo(dN);
  run(drag, CW, CH, { uBox: close, uFine: 2.3 }, [hN], ["uH"]);
  fbo(hT, mT);
  run(relief, N, N, { uBox: box }, [L0, L1], ["uL0", "uL1"], box);
  const HM = new Float32Array(N * N);
  gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.readPixels(0, 0, N, N, gl.RED, gl.FLOAT, HM);
  fbo(dT);
  run(drag, N, N, { uBox: box, uFine: 1 }, [hT], ["uH"]);
  const pm = prog(src.VIEW),
    ps = prog(src.WASH);
  const rgb = (h: string) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const out: Record<string, string> = {};
  for (const [name, F] of Object.entries(frames)) {
    const W = F.w,
      H = F.h,
      SS = 2,
      w = W * SS,
      h = H * SS;
    const view = [F.pitch, F.tan, F.w / F.h, F.yaw];
    const a = tex(w, h, gl.RGBA32F, false),
      b = tex(w, h, gl.RGBA32F, false);
    const f1 = fbo(a, b);
    run(
      pm,
      w,
      h,
      { uBox: box, uNear: close, uCam: F.cam, uView: view },
      [hT, hN],
      ["uH", "uHn"],
    );
    const depth = new Float32Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f1);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, depth);
    for (const [hour, T] of Object.entries(themes)) {
      if (F.bare && !T.night) continue;
      glc.width = w;
      glc.height = h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const u: Uniforms = {
        uBox: box,
        uNear: close,
        uLit: T.light,
        uCam: F.cam,
        uView: view,
        uRes: [w, h],
        uK: [T.inkLoad, T.goldLoad, T.haze, T.night ? 1 : 0],
        uK2: [T.foot, T.shore],
        uK3: [T.chroma, T.curve, T.glowFall],
        uGlow: F.glow,
        uOrb: [...F.orb, T.shine],
        cOrb: rgb(T.orb),
      };
      for (const [n, c] of Object.entries({
        cInk: T.ink,
        cMal: T.mal,
        cMalL: T.malL,
        cAz: T.az,
        cAzL: T.azL,
        cStone: T.stone,
        cStoneL: T.stoneL,
        cPale: T.pale,
        cGold: T.gold,
        cGoldHi: T.goldHi,
        cMist: T.mist,
        cSky0: T.sky0,
        cSky1: T.sky1,
        cSky2: T.sky2,
        cWat0: T.wat0,
        cWat1: T.wat1,
        cGlow: T.glow,
      }))
        u[n] = rgb(c as string);
      run(
        ps,
        w,
        h,
        u,
        [hT, mT, dT, hN, mN, dN, a, b],
        ["uH", "uM", "uD", "uHn", "uMn", "uDn", "u0", "u1"],
      );
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(glc, 0, 0, W, H);
      if (F.bare) {
        out[name] = c.toDataURL("image/png");
        continue;
      }
      const fine = document.createElement("canvas");
      fine.width = W;
      fine.height = H;
      const f = fine.getContext("2d")!;
      f.fillRect(0, 0, W, H);
      furnish(g, f, W, H, F, T, { HM, N, depth, w, h });
      out[`${name}-${hour}-fine`] = fine.toDataURL("image/png");
      out[`${name}-${hour}`] = c.toDataURL("image/png");
    }
  }
  return out;

  // Everything a painter adds last, with a small brush.
  function furnish(
    sheet: CanvasRenderingContext2D,
    // a map of where the small brush went, white on black
    fine: CanvasRenderingContext2D,
    W: number,
    H: number,
    F: Frame,
    T: Theme,
    m: Seen,
  ) {
    let g = sheet;
    let seed = 7;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const [x0, z0, x1, z1] = box;
    const hAt = (x: number, z: number) => {
      const i = Math.round(((x - x0) / (x1 - x0)) * m.N),
        j = Math.round(((z - z0) / (z1 - z0)) * m.N);
      return i < 0 || j < 0 || i >= m.N || j >= m.N ? -1 : m.HM[j * m.N + i];
    };
    const asp = F.w / F.h,
      cp = Math.cos(F.pitch),
      sp = Math.sin(F.pitch),
      cy = Math.cos(F.yaw),
      sy = Math.sin(F.yaw);
    const proj = (x: number, y: number, z: number) => {
      const vx = x - F.cam[0],
        vy = y - F.cam[1],
        vz = z - F.cam[2];
      const rx = cy * vx - sy * vz,
        rz = sy * vx + cy * vz;
      const d = vy * sp + rz * cp,
        u = vy * cp - rz * sp;
      return {
        x: ((rx / d / F.tan) * 0.5 + 0.5) * W,
        y: (0.5 - (u / d / (F.tan / asp)) * 0.5) * H,
        d,
        // how far the eye is from it, as VIEW measures the ground
        t: Math.hypot(vx, vy, vz),
        k: W / (2 * d * F.tan),
      };
    };
    const mix = (a: string, b: string, t: number) => {
      const p = (h: string) =>
        [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const A = p(a),
        B = p(b);
      return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(" ")})`;
    };
    // What the painter sees at a spot: how far off, and where on the ground.
    const ground = (x: number, y: number) => {
      const i = Math.round((x / W) * m.w),
        j = Math.round((1 - y / H) * m.h);
      return i < 0 || j < 0 || i >= m.w || j >= m.h ? -1 : (j * m.w + i) * 4;
    };
    const seen = (p: { x: number; y: number; t: number }) => {
      const k = ground(p.x, p.y);
      return k >= 0 && (m.depth[k] < 0 || m.depth[k] > p.t - 0.1);
    };
    // Lays a small sheet on the large one, behind any rock that stands nearer.
    const lay = (
      cv: HTMLCanvasElement,
      left: number,
      top: number,
      far: (x: number, y: number) => number,
    ) => {
      left = Math.round(left);
      top = Math.round(top);
      const q = cv.getContext("2d")!;
      const im = q.getImageData(0, 0, cv.width, cv.height);
      for (let y = 0; y < cv.height; y++)
        for (let x = 0; x < cv.width; x++) {
          const a = (y * cv.width + x) * 4 + 3;
          if (!im.data[a]) continue;
          const t = far(x, y);
          let open = 0;
          for (const [i, j] of [
            [0, 0],
            [0.5, 0],
            [0, 0.5],
            [0.5, 0.5],
          ]) {
            const k = ground(left + x + i, top + y + j);
            if (k < 0 || m.depth[k] < 0 || m.depth[k] > t - 0.05) open++;
          }
          im.data[a] *= open / 4;
        }
      q.putImageData(im, 0, 0);
      sheet.drawImage(cv, left, top);
      mark(cv, left, top);
    };
    const mark = (cv: HTMLCanvasElement, left: number, top: number) => {
      const q = cv.getContext("2d")!;
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalAlpha = 1;
      q.globalCompositeOperation = "source-in";
      q.fillStyle = "#fff";
      q.fillRect(0, 0, cv.width, cv.height);
      fine.drawImage(cv, left, top);
    };
    const make = (0, eval)("(" + src.MODELS + ")")(T) as Models;
    // Nothing takes root on a wall of rock, or in the court of the pavilion.
    const steep = (x: number, z: number) =>
      Math.hypot(
        hAt(x + 0.08, z) - hAt(x - 0.08, z),
        hAt(x, z + 0.08) - hAt(x, z - 0.08),
      ) / 0.16;
    const nearHall = (x: number, z: number) =>
      Math.hypot(x - land.pavilion[0], z - land.pavilion[2]);
    // --- pines and a few turning trees
    const trees: Tree[] = [];
    for (const [gx, gz, gr, gn, gs] of groves)
      for (let n = 0, k = 0; n < 400 && k < gn; n++) {
        const a = rnd() * 6.283,
          r = Math.sqrt(rnd()) * gr;
        const x = gx + Math.cos(a) * r,
          z = gz + Math.sin(a) * r * 0.8;
        const h = hAt(x, z);
        if (h < 0.3 || steep(x, z) > 1.35 || nearHall(x, z) < 0.98) continue;
        if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 0.13 * gs))
          continue;
        if (land.way.some((q: Point) => Math.hypot(x - q[0], z - q[2]) < 0.2))
          continue;
        k++;
        trees.push({
          x,
          y: h,
          z,
          s: gs * (0.72 + rnd() * 0.5) * (1 - (0.35 * r) / gr),
          r: rnd(),
          gold: rnd() < 0.08,
        });
      }
    // Then groves along the ridges, the tallest tree in the middle of each,
    // and bare rock between them.
    const clear = (x: number, z: number, s: number) =>
      hAt(x, z) > 0.75 &&
      steep(x, z) < 1.45 &&
      nearHall(x, z) > 1.15 &&
      !trees.some((t) => Math.hypot(t.x - x, t.z - z) < 0.2 * (s + t.s)) &&
      !land.way.some((q: Point) => Math.hypot(x - q[0], z - q[2]) < 0.24);
    const hearts: number[][] = [];
    for (let n = 0; n < 20000 && hearts.length < 30; n++) {
      const x = -15 + rnd() * 32,
        z = 9.4 + rnd() * 8,
        e = 0.3;
      const c =
        hAt(x, z) -
        (hAt(x - e, z) + hAt(x + e, z) + hAt(x, z - e) + hAt(x, z + e)) / 4;
      if (c < 0.07 || !clear(x, z, 0.5)) continue;
      if (hearts.some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.25)) continue;
      hearts.push([x, z]);
      const size = 0.4 + 0.2 * rnd(),
        count = 6 + Math.floor(rnd() * 6);
      trees.push({ x, y: hAt(x, z), z, s: size, r: rnd(), gold: false });
      for (let k = 0, i = 0; i < 60 && k < count; i++) {
        const a = rnd() * 6.283,
          far = 0.16 + 0.5 * rnd();
        const px = x + Math.cos(a) * far,
          pz = z + Math.sin(a) * far,
          s = size * (1.02 - 0.85 * far) * (0.75 + 0.35 * rnd());
        if (!clear(px, pz, s)) continue;
        k++;
        const gold = s > 0.27 && rnd() < 0.09;
        trees.push({ x: px, y: hAt(px, pz), z: pz, s, r: rnd(), gold });
      }
    }
    trees.sort((a, b) => b.z - a.z);
    const pavZ = land.pavilion[2];
    // where the path shows, so that no leaf lies across it
    const trail = land.way.map((q) => proj(...q)).filter(seen);
    const hall = proj(...land.pavilion);
    let stood = false;
    const dab = (x: number, y: number, rx: number, ry: number, a: number) => {
      g.beginPath();
      g.ellipse(x, y, rx, ry, a, 0, 7);
      g.fill();
    };
    for (const t of trees) {
      if (!stood && t.z < pavZ) {
        stand();
        stood = true;
      }
      const b = proj(t.x, t.y, t.z),
        top = proj(t.x, t.y + t.s * 0.5, t.z);
      if (!seen(b) || !seen(top)) continue;
      const S = t.s * b.k;
      const hz = Math.min(
        0.85,
        Math.max(0, 1 - Math.exp(-(b.d - 11.5) * 0.06)) +
          0.62 * Math.exp(-t.y * 1.5),
      );
      if (S < 2) continue;
      // none across the front of the pavilion, and none on the path
      if (
        t.z < pavZ &&
        Math.abs(b.x - hall.x) < hall.k * 0.95 &&
        b.y - S < hall.y
      )
        continue;
      if (
        trail.some(
          (q) =>
            Math.abs(q.x - b.x) < S * 0.4 &&
            q.y < b.y + 2 &&
            q.y > b.y - S * 0.9,
        )
      )
        continue;
      const tone = (c: string, far = 1) => mix(c, T.mist, hz * far);
      const wide = Math.ceil(S * 1.5),
        tall = Math.ceil(S * 1.35);
      // drawn four times over size, so that every needle is there
      const big = document.createElement("canvas");
      big.width = wide * 4;
      big.height = tall * 4;
      g = big.getContext("2d")!;
      g.translate(wide * 2, tall * 4 - S * 0.3);
      if (t.gold) maple(S * 4, tone(T.flame), tone(T.bloom, 0.9), tone(T.bark));
      else
        pine(
          S * 4,
          tone(T.leaf),
          tone(T.leafMid, 0.95),
          tone(T.leafHi, 0.9),
          tone(T.bark),
          tone(T.barkHi, 0.9),
        );
      g = sheet;
      const cv = document.createElement("canvas");
      cv.width = wide;
      cv.height = tall;
      const q = cv.getContext("2d")!;
      q.imageSmoothingQuality = "high";
      const half = document.createElement("canvas");
      half.width = wide * 2;
      half.height = tall * 2;
      const hq = half.getContext("2d")!;
      hq.imageSmoothingQuality = "high";
      hq.drawImage(big, 0, 0, half.width, half.height);
      q.drawImage(half, 0, 0, wide, tall);
      // the shade under it, then the tree
      g.fillStyle = tone(T.ink, 0.95);
      g.globalAlpha = 0.16;
      dab(b.x - S * 0.06, b.y, S * 0.3, S * 0.05, 0);
      dab(b.x - S * 0.03, b.y, S * 0.18, S * 0.035, 0);
      g.globalAlpha = 1;
      lay(cv, b.x - wide / 2, b.y - tall + S * 0.075, () => b.t);
    }
    if (!stood) stand();
    if (T.night) lamps();
    boat();

    // One pine of the coast: a trunk that bends as it climbs, limbs that reach
    // out level, and on each a flat cloud of needles, dark beneath and bright
    // where the light comes in from the right. Its foot is at the origin.
    function pine(
      S: number,
      dark: string,
      mid: string,
      light: string,
      bark: string,
      barkHi: string,
    ) {
      const way = rnd() < 0.5 ? -1 : 1,
        lean = way * (0.06 + 0.16 * rnd()),
        bend = 0.05 + 0.05 * rnd(),
        turn = rnd() * 6;
      const at = (t: number) => ({
        x: S * (lean * t + bend * (Math.sin(t * 4.6 + turn) - Math.sin(turn))),
        y: -S * 0.9 * t,
      });
      const trunk = (color: string, from: number, to: number) => {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i <= 16; i++) {
          const p = at(i / 16),
            w = S * 0.034 * (1.15 - i / 16) * (i ? 1 : 1.5);
          g.lineTo(p.x + w * from, p.y);
        }
        for (let i = 16; i >= 0; i--) {
          const p = at(i / 16),
            w = S * 0.034 * (1.15 - i / 16) * (i ? 1 : 1.5);
          g.lineTo(p.x + w * to, p.y);
        }
        g.fill();
      };
      const pads: { x: number; y: number; w: number; h: number }[] = [];
      const levels = 4 + Math.floor(rnd() * 2);
      g.lineCap = "round";
      for (let i = 0; i < levels; i++) {
        const t = 0.4 + (0.5 * i) / levels + 0.03 * rnd(),
          side = (i % 2 ? 1 : -1) * way,
          reach = S * (0.4 - 0.26 * (i / levels)) * (0.8 + 0.4 * rnd());
        for (const [k, len] of [
          [side, reach],
          [-side, reach * (0.45 + 0.2 * rnd())],
        ]) {
          const p = at(t + (k === side ? 0 : 0.05)),
            x = p.x + k * len,
            y = p.y - S * (0.01 + 0.05 * rnd());
          g.strokeStyle = bark;
          g.lineWidth = S * 0.016;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.quadraticCurveTo(p.x + k * len * 0.5, p.y + S * 0.025, x, y);
          g.stroke();
          pads.push({
            x: p.x + k * len * 0.78,
            y: y - S * 0.012,
            w: len * 0.62 + S * 0.05,
            h: S * (0.075 + 0.02 * rnd()),
          });
        }
      }
      trunk(bark, -1, 1);
      trunk(barkHi, 0.15, 0.85);
      const tip = at(1);
      pads.push({ x: tip.x, y: tip.y, w: S * 0.17, h: S * 0.1 });
      pads.sort((p, q) => q.y - p.y);
      for (const { x, y, w, h } of pads) {
        const n = Math.max(3, Math.round(w / (h * 0.55)));
        // the body of the cloud, flat below and scalloped above
        g.fillStyle = dark;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n) * 2 - 1,
            r = h * (0.62 + 0.38 * (1 - u * u));
          g.moveTo(x + u * w + r, y);
          g.ellipse(x + u * w, y, r, r * 0.95, 0, 0, Math.PI, true);
        }
        g.fill();
        // needles in fans: a dark fringe, then the green, then the light
        for (const [color, count, low, high, size, shift] of [
          [dark, 9, 0.55, 1.12, 0.34, 0],
          [mid, 12, 0.12, 0.9, 0.34, 0.05],
          [light, 5, 0.55, 1, 0.22, 0.22],
        ] as const) {
          g.strokeStyle = color;
          g.lineWidth = Math.max(1.5, h * 0.06);
          g.beginPath();
          for (let i = 0; i < n * count; i++) {
            const u = rnd() * 2 - 1,
              v = low + (high - low) * rnd(),
              top = h * (0.62 + 0.38 * (1 - u * u));
            const px = x + u * w + shift * h,
              py = y - v * top;
            for (const a of [-0.75, 0, 0.75]) {
              const d = -Math.PI / 2 + u * 0.5 + a + (rnd() - 0.5) * 0.3;
              g.moveTo(px, py);
              g.lineTo(
                px + Math.cos(d) * h * size,
                py + Math.sin(d) * h * size * 0.8,
              );
            }
          }
          g.stroke();
        }
      }
    }

    // One maple in its autumn color: a forked trunk under a round, open crown.
    function maple(S: number, dark: string, light: string, bark: string) {
      g.strokeStyle = bark;
      g.lineCap = "round";
      const tips: number[][] = [];
      const limb = (
        x: number,
        y: number,
        a: number,
        len: number,
        w: number,
      ) => {
        const nx = x + Math.cos(a) * len,
          ny = y + Math.sin(a) * len;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x, y - len * 0.5, nx, ny);
        g.stroke();
        if (w < S * 0.012) {
          tips.push([nx, ny]);
          return;
        }
        for (const k of [-1, 1])
          limb(
            nx,
            ny,
            a + k * (0.22 + 0.42 * rnd()) + (-Math.PI / 2 - a) * 0.12,
            len * (0.62 + 0.22 * rnd()),
            w * 0.62,
          );
      };
      limb(0, 0, -Math.PI / 2 + (rnd() - 0.5) * 0.3, S * 0.25, S * 0.045);
      for (const [color, n, dx, dy, a] of [
        [dark, 60, -0.01, 0.015, 0.9],
        [light, 26, 0.03, -0.035, 0.9],
      ] as const) {
        g.fillStyle = color;
        g.globalAlpha = a;
        for (const [x, y] of tips)
          for (let i = 0; i < n; i++) {
            const r = Math.sqrt(rnd()) * S * 0.12,
              t = rnd() * 6.283;
            dab(
              x + Math.cos(t) * r * 1.25 + dx * S,
              y + Math.sin(t) * r * 0.95 + dy * S,
              S * (0.012 + 0.012 * rnd()),
              S * (0.008 + 0.008 * rnd()),
              rnd() * 3,
            );
          }
      }
      g.globalAlpha = 1;
    }

    function stand() {
      const [hx, hy, hz] = land.pavilion,
        size = 0.7;
      const b = proj(hx, hy + size * 0.23, hz);
      const model = make.pavilion(b.k * size);
      const left = Math.round(b.x - model.ax),
        top = Math.round(b.y - model.ay);
      // the shade it throws on its own court, found spot by spot on the ground
      const R = Math.ceil(b.k * 1.7);
      const x0 = Math.round(b.x) - R,
        y0 = Math.round(b.y) - R;
      const im = sheet.getImageData(x0, y0, R * 2, R * 2),
        ink = [1, 3, 5].map((i) => parseInt(T.ink.slice(i, i + 2), 16));
      for (let y = 0; y < R * 2; y++)
        for (let x = 0; x < R * 2; x++) {
          const k = ground(x0 + x, y0 + y);
          if (k < 0 || m.depth[k] < 0) continue;
          const dx = m.depth[k + 1] - hx,
            dz = m.depth[k + 2] - hz;
          const foot = Math.hypot(dx, dz) / size,
            cast = Math.hypot(dx + 0.34, dz + 0.16) / size;
          const s =
            0.55 * Math.max(0, 1 - Math.max(0, foot - 0.75) / 0.5) +
            0.3 * Math.max(0, 1 - Math.max(0, cast - 0.8) / 0.6);
          for (let c = 0; c < 3; c++) {
            const at = (y * R * 2 + x) * 4 + c;
            im.data[at] += (ink[c] - im.data[at]) * Math.min(0.62, s);
          }
        }
      sheet.putImageData(im, x0, y0);
      lay(model.cv, left, top, (x, y) => b.t + model.far(x, y) * size);
    }

    function lamps() {
      land.way.forEach((v, i) => {
        if (i < 9 || i % 4 !== 1 || i > land.way.length - 4) return;
        const side = i % 8 === 1 ? 0.1 : -0.1,
          p = proj(v[0] + side, v[1] + 0.12, v[2]);
        if (!seen(p)) return;
        const r = p.k * 0.3;
        const l = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        l.addColorStop(0, "rgb(255 214 130 / .60)");
        l.addColorStop(0.25, "rgb(255 180 84 / .22)");
        l.addColorStop(1, "rgb(255 160 60 / 0)");
        g.globalCompositeOperation = "screen";
        g.fillStyle = l;
        g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        g.globalCompositeOperation = "source-over";
        g.fillStyle = "#1a1210";
        g.fillRect(p.x - 0.7, p.y, 1.4, p.k * 0.11);
        g.fillStyle = "#fff0c4";
        g.beginPath();
        g.ellipse(p.x, p.y, p.k * 0.016, p.k * 0.022, 0, 0, 7);
        g.fill();
      });
      const c = proj(
          land.pavilion[0],
          land.pavilion[1] + 0.5,
          land.pavilion[2],
        ),
        r = c.k * 1.5;
      const l = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      l.addColorStop(0, "rgb(255 190 96 / .34)");
      l.addColorStop(1, "rgb(255 160 60 / 0)");
      g.globalCompositeOperation = "screen";
      g.fillStyle = l;
      g.fillRect(c.x - r, c.y - r, 2 * r, 2 * r);
      g.globalCompositeOperation = "source-over";
    }

    function boat() {
      const at = F.boat,
        b = proj(at[0], 0, at[2]);
      const L = b.k * 1.6;
      const size = Math.round(L / berth.length);
      let cv = document.createElement("canvas");
      cv.width = cv.height = 1024;
      cv.getContext("2d")!.drawImage(moored[T.night ? "night" : "day"], 0, 0);
      while (cv.width > size) {
        const next = document.createElement("canvas");
        next.width = next.height = Math.max(size, cv.width >> 1);
        const q = next.getContext("2d")!;
        q.imageSmoothingQuality = "high";
        q.drawImage(cv, 0, 0, next.width, next.height);
        cv = next;
      }
      const ax = size * berth.x,
        ay = size * berth.y;
      g.drawImage(cv, b.x - ax, b.y - ay);
      mark(cv, b.x - ax, b.y - ay);
      // ripples that cross her foot and her reflection
      g.strokeStyle = mix(T.pale, T.wat1, 0.18);
      g.lineCap = "round";
      for (let i = 0; i < 18; i++) {
        const f = rnd();
        const y = b.y + L * (0.02 + f * f * 0.4),
          len = L * (0.12 + rnd() * 0.42) * (1 - f * 0.2),
          x = b.x + (rnd() + rnd() - 1) * L * 0.9;
        g.globalAlpha = 0.5 * (1 - f * 0.7);
        g.lineWidth = Math.max(0.6, L * 0.007 * (0.5 + rnd()));
        g.beginPath();
        g.moveTo(x - len / 2, y);
        g.quadraticCurveTo(x, y - L * 0.006, x + len / 2, y);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
}
