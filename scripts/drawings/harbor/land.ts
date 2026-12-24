// Raises the ridges, then lets rain carve them, so that spurs branch and
// valleys join the way they do in rock. Each step finds where the water of
// every spot runs, gathers it downstream, and cuts the bed by how much water
// passes (the stream power law, solved from the sea upward), while no slope
// may stand steeper than its rock can hold.
import { BOX, PAVILION, SEGMENTS, WAY, type Point } from "./world";

export type Land = {
  NX: number;
  NZ: number;
  // Height, place in the near fold, place in the wide fold, and water.
  ground: Float32Array;
  hue: Float32Array;
  pavilion: Point;
  way: Point[];
};

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vn = (x: number, y: number) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j;
  const u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return (
    (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
    (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
  );
};
const fbm = (x: number, y: number, o: number) => {
  let a = 0.5,
    s = 0,
    n = 0;
  for (let k = 0; k < o; k++) {
    s += a * vn(x, y);
    n += a;
    a /= 2;
    const t = 0.8 * x + 0.6 * y;
    y = -0.6 * x + 0.8 * y;
    x = t * 2.03 + 17.3;
    y = y * 2.03 + 9.1;
  }
  return s / n;
};
export function carve(): Land {
  const [x0, z0, x1, z1] = BOX,
    NX = Math.round((x1 - x0) * 11.3),
    NZ = Math.round((NX * (z1 - z0)) / (x1 - x0)),
    dx = (x1 - x0) / NX,
    N = NX * NZ;
  const up = new Float32Array(N),
    hue = new Float32Array(N),
    h = new Float32Array(N),
    slope = new Float32Array(N);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const x = x0 + i * dx,
        z = z0 + j * dx,
        k = j * NX + i;
      const qx =
          x +
          2.6 * (fbm(x * 0.24 + 3, z * 0.24, 4) - 0.5) +
          0.5 * (fbm(x * 1.1, z * 1.1 + 40, 3) - 0.5),
        qz =
          z +
          2.6 * (fbm(x * 0.24 + 77, z * 0.24, 4) - 0.5) +
          0.5 * (fbm(x * 1.1 + 30, z * 1.1, 3) - 0.5);
      let best = -1,
        ws = 0,
        hu = 0;
      for (const s of SEGMENTS) {
        const ax = s.b[0] - s.a[0],
          az = s.b[1] - s.a[1];
        let t = ((qx - s.a[0]) * ax + (qz - s.a[1]) * az) / (ax * ax + az * az);
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(qx - s.a[0] - ax * t, qz - s.a[1] - az * t),
          H = s.a[2] + (s.b[2] - s.a[2]) * t,
          R = s.a[3] + (s.b[3] - s.a[3]) * t;
        const u = 1 - d / R;
        const v =
          u > 0 ? H * Math.pow(u, 0.9) : -0.6 * Math.min(1, (d / R - 1) * 3);
        if (v > best) best = v;
        if (u > 0) {
          const w = u * u * H;
          ws += w;
          hu += w * s.hue;
        }
      }
      up[k] = best;
      hue[k] = ws ? hu / ws : 1;
      h[k] = best > 0 ? best * 0.4 + 0.25 * fbm(x * 1.7, z * 1.7, 5) : best;
      slope[k] = 0.75 + 2.3 * fbm(x * 0.7 + 9, z * 0.7, 5);
    }
  const rec = new Int32Array(N),
    dist = new Float32Array(N),
    area = new Float32Array(N),
    order = new Int32Array(N),
    first = new Int32Array(N + 1),
    kids = new Int32Array(N),
    stack = new Int32Array(N);
  const D = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1],
    [-1, -1, 1.4142],
    [1, -1, 1.4142],
    [-1, 1, 1.4142],
    [1, 1, 1.4142],
  ];
  const steps = 80;
  for (let it = 0; it < steps; it++) {
    for (let k = 0; k < N; k++) {
      rec[k] = k;
      if (up[k] <= 0) continue;
      const i = k % NX,
        j = (k / NX) | 0;
      if (!i || !j || i === NX - 1 || j === NZ - 1) continue;
      let s = 0;
      for (const [a, b, l] of D) {
        const o = k + a + b * NX,
          g = ((h[k] - h[o]) / l) * (0.72 + 0.56 * hash(k + it * 7919, o));
        if (g > s) {
          s = g;
          rec[k] = o;
          dist[k] = l * dx;
        }
      }
    }
    first.fill(0);
    for (let k = 0; k < N; k++) if (rec[k] !== k) first[rec[k] + 1]++;
    for (let k = 0; k < N; k++) first[k + 1] += first[k];
    const at = first.slice(0, N);
    for (let k = 0; k < N; k++) if (rec[k] !== k) kids[at[rec[k]]++] = k;
    let n = 0,
      sp = 0;
    for (let k = 0; k < N; k++)
      if (rec[k] === k) {
        stack[sp++] = k;
        while (sp) {
          const c = stack[--sp];
          order[n++] = c;
          for (let q = first[c]; q < first[c + 1]; q++) stack[sp++] = kids[q];
        }
      }
    area.fill(dx * dx);
    for (let q = n - 1; q >= 0; q--) {
      const k = order[q];
      if (rec[k] !== k) area[rec[k]] += area[k];
    }
    for (let q = 0; q < n; q++) {
      const k = order[q];
      if (up[k] <= 0) continue;
      let v = h[k] + up[k] * 0.045;
      const r = rec[k];
      if (r !== k) {
        const F = (0.06 * Math.pow(area[k], 0.46)) / dist[k];
        v = (v + F * h[r]) / (1 + F);
        v = Math.min(v, h[r] + slope[k] * dist[k]);
      }
      h[k] = v;
    }
    // creep softens single cells
    if (it % 4 === 3)
      for (let k = NX; k < N - NX; k++)
        if (up[k] > 0)
          h[k] +=
            0.12 * ((h[k - 1] + h[k + 1] + h[k - NX] + h[k + NX]) / 4 - h[k]);
  }
  // every ridge back to the height it was drawn at, by a very wide average
  const wide = (src: Float32Array, r: number) => {
    const t = new Float32Array(N),
      o = new Float32Array(N);
    for (let j = 0; j < NZ; j++) {
      let s = 0;
      for (let i = -r; i < NX; i++) {
        s += i + r < NX ? src[j * NX + i + r] : 0;
        if (i - r - 1 >= 0) s -= src[j * NX + i - r - 1];
        if (i >= 0) t[j * NX + i] = s / (2 * r + 1);
      }
    }
    for (let i = 0; i < NX; i++) {
      let s = 0;
      for (let j = -r; j < NZ; j++) {
        s += j + r < NZ ? t[(j + r) * NX + i] : 0;
        if (j - r - 1 >= 0) s -= t[(j - r - 1) * NX + i];
        if (j >= 0) o[j * NX + i] = s / (2 * r + 1);
      }
    }
    return o;
  };
  const pos = (a: Float32Array) => a.map((v) => Math.max(v, 0));
  const wa = wide(pos(h), 30),
    wb = wide(pos(up), 30);
  for (let k = 0; k < N; k++)
    if (up[k] > 0) h[k] *= Math.min(4, (wb[k] + 0.05) / (wa[k] + 0.05)) * 1.12;
    else h[k] = up[k] - 0.02;
  // height of each spot within its own fold, from foot to crest
  const ext = (r: number) => {
    const pass = (
      src: Float32Array,
      sg: number,
      str: number,
      len: number,
      cnt: number,
      ln: number,
    ) => {
      const o = new Float32Array(N),
        dq = new Int32Array(len);
      for (let c = 0; c < cnt; c++) {
        const b = c * ln;
        let a = 0,
          e = 0,
          p = 0;
        for (let i = 0; i < len; i++) {
          while (p < len && p <= i + r) {
            const v = src[b + p * str] * sg;
            while (e > a && src[b + dq[e - 1] * str] * sg <= v) e--;
            dq[e++] = p++;
          }
          while (dq[a] < i - r) a++;
          o[b + i * str] = src[b + dq[a] * str];
        }
      }
      return o;
    };
    const f = (sg: number) =>
      pass(pass(h, sg, 1, NX, NZ, NX), sg, NX, NZ, NX, 1);
    const hi = wide(f(1), r >> 1),
      lo = wide(f(-1), r >> 1);
    return h.map((v, k) =>
      Math.max(0, Math.min(1, (v - lo[k]) / Math.max(0.25, hi[k] - lo[k]))),
    );
  };
  const r1 = ext(9),
    r2 = ext(24);
  const out = new Float32Array(N * 4),
    aux = new Float32Array(N * 4);
  for (let k = 0; k < N; k++) {
    out[k * 4] = h[k];
    out[k * 4 + 1] = r1[k];
    out[k * 4 + 2] = r2[k];
    out[k * 4 + 3] = Math.log2(area[k] / (dx * dx) + 1) / 16;
    aux[k * 4] = hue[k];
  }
  const at = (x: number, z: number) =>
    h[Math.round((z - z0) / dx) * NX + Math.round((x - x0) / dx)];
  const py = at(PAVILION[0], PAVILION[2]) - 0.12;
  let way = WAY.map((p): Point => [p[0], at(p[0], p[2]), p[2]]);
  way[way.length - 1][1] = py;
  way[0][1] = 0.02;
  for (let n = 0; n < 40; n++)
    way = way.map((p, i): Point =>
      i && i < way.length - 1
        ? [p[0], (way[i - 1][1] + p[1] * 2 + way[i + 1][1]) / 4, p[2]]
        : p,
    );
  return {
    NX,
    NZ,
    ground: out,
    hue: aux,
    pavilion: [PAVILION[0], py, PAVILION[2]],
    way,
  };
}
