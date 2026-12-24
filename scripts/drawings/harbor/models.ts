// The pavilion, built as a solid model and seen at an angle through a small
// depth buffer. This runs inside the page, so everything it needs is within the
// one function.
import type { Theme } from "./world";

export type Model = {
  cv: HTMLCanvasElement;
  ax: number;
  ay: number;
  // how far behind its middle each spot lies, in heights of the model
  far: (x: number, y: number) => number;
};
export type Models = {
  pavilion: (size: number) => Model;
};

export function models(T: Theme): Models {
  type V = [number, number, number];
  type C = [number, number, number];
  const night = T.night;
  const hex = (h: string): C =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as C;
  const hs = (x: number, y: number) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const mixc = (a: C, b: C, t: number): C => {
    t = Math.max(0, Math.min(1, t));
    return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as C;
  };
  class Raster {
    w: number;
    h: number;
    z: Float32Array;
    c: Float32Array;
    // from the right and a little behind, like the light on the mountains
    L: V = [0.75, 0.62, 0.22];
    constructor(
      public W: number,
      public H: number,
      public s: number,
      public ox: number,
      public oy: number,
      public yaw: number,
      public pit: number,
    ) {
      this.w = W;
      this.h = H;
      this.z = new Float32Array(W * H).fill(1e9);
      this.c = new Float32Array(W * H * 4);
    }
    p(v: V): V {
      const cy = Math.cos(this.yaw),
        sy = Math.sin(this.yaw),
        cp = Math.cos(this.pit),
        sp = Math.sin(this.pit);
      const x = cy * v[0] + sy * v[2],
        z = -sy * v[0] + cy * v[2];
      return [
        this.ox + x * this.s,
        this.oy - (v[1] * cp + z * sp) * this.s,
        z * cp - v[1] * sp,
      ];
    }
    put(x: number, y: number, z: number, c: C, a = 1) {
      const i = y * this.w + x;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h || z > this.z[i]) return;
      this.z[i] = z;
      const k = i * 4;
      for (let j = 0; j < 3; j++)
        this.c[k + j] = this.c[k + j] * (1 - a) + c[j] * a;
      this.c[k + 3] = Math.max(this.c[k + 3], a);
    }
    quad(q: V[], f: (u: number, v: number, l: number) => C | null) {
      const n0: V = [0, 0, 0];
      const e1 = [0, 1, 2].map((i) => q[1][i] - q[0][i] + q[2][i] - q[3][i]),
        e2 = [0, 1, 2].map((i) => q[3][i] - q[0][i] + q[2][i] - q[1][i]);
      n0[0] = e1[1] * e2[2] - e1[2] * e2[1];
      n0[1] = e1[2] * e2[0] - e1[0] * e2[2];
      n0[2] = e1[0] * e2[1] - e1[1] * e2[0];
      const m = Math.hypot(...n0) || 1;
      let l = (n0[0] * this.L[0] + n0[1] * this.L[1] + n0[2] * this.L[2]) / m;
      const view =
        this.p([n0[0] / m, n0[1] / m, n0[2] / m])[2] - this.p([0, 0, 0])[2];
      if (view > 0) l = -l;
      l = l * 0.5 + 0.5;
      const P = q.map((v) => this.p(v)),
        uv = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
      for (const t of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const [a, b, c] = t.map((i) => P[i]),
          [ua, ub, uc] = t.map((i) => uv[i]);
        const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(d) < 1e-6) continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
          x1 = Math.min(this.w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))),
          y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
          y1 = Math.min(this.h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const w1 =
                ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d,
              w2 =
                ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d,
              w0 = 1 - w1 - w2;
            if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
            const z = a[2] * w0 + b[2] * w1 + c[2] * w2;
            if (z > this.z[y * this.w + x]) continue;
            const col = f(
              ua[0] * w0 + ub[0] * w1 + uc[0] * w2,
              ua[1] * w0 + ub[1] * w1 + uc[1] * w2,
              l,
            );
            if (col) this.put(x, y, z, col);
          }
      }
    }
    line(a: V, b: V, r: number, c: C, bias = 0.012) {
      const A = this.p(a),
        B = this.p(b),
        R = r * this.s;
      const n = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) * 1.4) + 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          x = A[0] + (B[0] - A[0]) * t,
          y = A[1] + (B[1] - A[1]) * t,
          z = A[2] + (B[2] - A[2]) * t - bias;
        const e = Math.max(1, Math.ceil(R));
        for (let j = -e; j <= e; j++)
          for (let k = -e; k <= e; k++)
            if (Math.hypot(j, k) <= Math.max(R, 0.7))
              this.put(
                Math.round(x + k),
                Math.round(y + j),
                z,
                k < -R * 0.2
                  ? mixc(c, [255, 240, 205], 0.16)
                  : k > R * 0.35
                    ? mixc(c, [10, 20, 24], 0.34)
                    : c,
              );
      }
    }
    path(ps: V[], r: number, c: C, bias?: number) {
      for (let i = 1; i < ps.length; i++)
        this.line(ps[i - 1], ps[i], r, c, bias);
    }
    out(tw: number, th: number) {
      const cv = document.createElement("canvas");
      cv.width = this.w;
      cv.height = this.h;
      const g = cv.getContext("2d")!,
        im = g.createImageData(this.w, this.h);
      for (let i = 0; i < this.w * this.h; i++) {
        const a = this.c[i * 4 + 3];
        for (let j = 0; j < 3; j++) im.data[i * 4 + j] = this.c[i * 4 + j];
        im.data[i * 4 + 3] = a * 255;
      }
      g.putImageData(im, 0, 0);
      let cur: HTMLCanvasElement = cv;
      while (cur.width > tw * 1.99) {
        const n = document.createElement("canvas");
        n.width = Math.max(tw, cur.width >> 1);
        n.height = Math.max(th, cur.height >> 1);
        const q = n.getContext("2d")!;
        q.imageSmoothingQuality = "high";
        q.drawImage(cur, 0, 0, n.width, n.height);
        cur = n;
      }
      return cur;
    }
  }

  // ---------- the pavilion ----------
  function pavilion(px: number) {
    const SS = 4,
      W = Math.ceil(px * 2.7) * SS,
      H = Math.ceil(px * 2.35) * SS;
    const R = new Raster(W, H, px * SS, W / 2, H * 0.86, 0.62, 0.17);
    const P = night
      ? {
          tile: hex("#152c30"),
          tileHi: hex("#8d6a34"),
          edge: hex("#f3c365"),
          post: hex("#7a3a1c"),
          postHi: hex("#d58a3f"),
          wall: hex("#ffcf74"),
          lat: hex("#6b3514"),
          stone: hex("#3d4a4c"),
          stoneHi: hex("#a98f5e"),
          shade: hex("#0a1518"),
          rail: hex("#d79a45"),
        }
      : {
          tile: hex("#123f3d"),
          tileHi: hex("#5fa08c"),
          edge: hex("#c4923f"),
          post: hex("#5d2418"),
          postHi: hex("#a5523a"),
          wall: hex("#e9d7ae"),
          lat: hex("#6d3322"),
          stone: hex("#7f9692"),
          stoneHi: hex("#eceadb"),
          shade: hex("#1b2c2e"),
          rail: hex("#8c3f2b"),
        };
    const box = (
      a: number,
      b: number,
      y0: number,
      y1: number,
      f: (u: number, v: number, l: number, side: number) => C,
    ) => {
      const c: V[] = [
        [-a, 0, -b],
        [a, 0, -b],
        [a, 0, b],
        [-a, 0, b],
      ];
      for (let s = 0; s < 4; s++) {
        const p = c[s],
          q = c[(s + 1) % 4];
        R.quad(
          [
            [p[0], y1, p[2]],
            [q[0], y1, q[2]],
            [q[0], y0, q[2]],
            [p[0], y0, p[2]],
          ],
          (u, v, l) => f(u, v, l, s),
        );
      }
      R.quad(
        [
          [-a, y1, -b],
          [a, y1, -b],
          [a, y1, b],
          [-a, y1, b],
        ],
        (u, v, l) => f(u, -1, l, 4),
      );
    };
    const stone = (u: number, v: number, l: number) => {
      const k =
        v >= 0
          ? Math.abs(((v * 3) % 1) - 0.5) > 0.44 ||
            Math.abs(((u * 11 + Math.floor(v * 3) * 0.5) % 1) - 0.5) > 0.47
            ? 0.3
            : 0
          : 0;
      return mixc(
        mixc(P.stone, P.stoneHi, v < 0 ? 0.9 : l * 0.95 - v * 0.25),
        P.shade,
        k * 0.6,
      );
    };
    box(0.8, 0.66, -0.24, -0.1, stone);
    box(0.74, 0.6, -0.1, -0.03, stone);
    for (let i = 0; i < 5; i++) {
      const y = -0.03 - i * 0.045,
        z = -0.6 - i * 0.055;
      R.quad(
        [
          [-0.15, y, z],
          [0.15, y, z],
          [0.15, y, z - 0.055],
          [-0.15, y, z - 0.055],
        ],
        () => P.stoneHi,
      );
      R.quad(
        [
          [-0.15, y, z - 0.055],
          [0.15, y, z - 0.055],
          [0.15, y - 0.05, z - 0.055],
          [-0.15, y - 0.05, z - 0.055],
        ],
        () => mixc(P.stone, P.shade, 0.35),
      );
    }
    const rail = (a: number, b: number, y: number, h: number, gap: number) => {
      const c: V[] = [
        [-a, y, -b],
        [a, y, -b],
        [a, y, b],
        [-a, y, b],
      ];
      for (let s = 0; s < 4; s++) {
        const p = c[s],
          q = c[(s + 1) % 4],
          len = Math.hypot(q[0] - p[0], q[2] - p[2]),
          n = Math.round(len / 0.085);
        for (let i = 0; i <= n; i++) {
          const t = i / n,
            x = p[0] + (q[0] - p[0]) * t,
            z = p[2] + (q[2] - p[2]) * t;
          if (s === 0 && Math.abs(x) < gap) continue;
          R.line([x, y, z], [x, y + h, z], i % 3 ? 0.0038 : 0.0075, P.rail);
          if (i < n && !(s === 0 && Math.abs(x + 0.04) < gap + 0.04)) {
            const t2 = (i + 1) / n,
              x2 = p[0] + (q[0] - p[0]) * t2,
              z2 = p[2] + (q[2] - p[2]) * t2;
            for (const f of [1, 0.55])
              R.line(
                [x, y + h * f, z],
                [x2, y + h * f, z2],
                f === 1 ? 0.0062 : 0.0036,
                P.rail,
              );
          }
        }
      }
    };
    rail(0.72, 0.58, -0.03, 0.085, 0.17);
    const storey = (
      a: number,
      b: number,
      y0: number,
      y1: number,
      nx: number,
      nz: number,
    ) => {
      box(a, b, y0, y1, (u, v, l, s) => {
        if (s === 4) return P.shade;
        const n = s % 2 ? nz : nx,
          bay = u * n,
          f = bay % 1,
          i = Math.floor(bay);
        const door = s === 0 && i === (n - 1) / 2;
        const under = Math.max(0, 1 - v * 2.6);
        let c: C;
        if (v > 0.86) c = mixc(P.post, P.postHi, l * 0.7);
        else if (door)
          c =
            v < 0.18
              ? P.lat
              : night
                ? hex("#fff0bd")
                : mixc(P.shade, P.lat, 0.35 + 0.3 * Math.abs(f - 0.5));
        else {
          const gx = Math.abs(((f * 7) % 1) - 0.5),
            gy = Math.abs(((v * 9) % 1) - 0.5),
            frame =
              f < 0.09 ||
              f > 0.91 ||
              Math.abs(f - 0.5) < 0.03 ||
              Math.abs(v - 0.62) < 0.02;
          const lattice = v < 0.62 ? gx > 0.4 || gy > 0.4 : false;
          const glow = night
            ? mixc(P.wall, hex("#c2641f"), v * 0.8)
            : mixc(P.wall, hex("#b58a5c"), v * 0.7);
          c = frame
            ? P.lat
            : v > 0.62
              ? mixc(
                  P.post,
                  P.postHi,
                  0.35 + (f > 0.2 && f < 0.8 && v < 0.8 ? 0.3 : 0),
                )
              : lattice
                ? mixc(glow, P.lat, 0.72)
                : glow;
        }
        c = mixc(c, P.shade, under * (night ? 0.42 : 0.55));
        return mixc(c, P.shade, (1 - l) * (night ? 0.25 : 0.42));
      });
      for (let i = 0; i <= nx; i++)
        for (const z of [-b, b]) {
          const x = -a + (2 * a * i) / nx;
          R.line(
            [x, y0, z],
            [x, y1, z],
            0.0125,
            i % nx ? P.post : mixc(P.post, P.postHi, 0.3),
            0.02,
          );
        }
      for (let i = 1; i < nz; i++)
        for (const x of [-a, a]) {
          const z = -b + (2 * b * i) / nz;
          R.line([x, y0, z], [x, y1, z], 0.0125, P.post, 0.02);
        }
      // brackets under the eave
      for (let i = 0; i <= nx * 3; i++) {
        const x = -a + (2 * a * i) / (nx * 3);
        R.line(
          [x, y1 - 0.035, -b],
          [x, y1 + 0.012, -b - 0.07],
          0.009,
          i % 2 ? P.edge : P.tileHi,
          0.02,
        );
      }
      for (let i = 0; i <= nz * 3; i++) {
        const z = -b + (2 * b * i) / (nz * 3);
        R.line(
          [a, y1 - 0.035, z],
          [a + 0.07, y1 + 0.012, z],
          0.009,
          i % 2 ? P.edge : P.tileHi,
          0.02,
        );
        R.line(
          [-a, y1 - 0.035, z],
          [-a - 0.07, y1 + 0.012, z],
          0.009,
          i % 2 ? P.edge : P.tileHi,
          0.02,
        );
      }
    };
    // concave slopes, eaves that rise at the corner, and one rib for every row of tiles
    const roof = (
      y: number,
      a1: number,
      b1: number,
      a2: number,
      b2: number,
      rise: number,
      lift: number,
    ) => {
      const at = (s: number, u: number, v: number): V => {
        const hx = a1 + (a2 - a1) * v,
          hz = b1 + (b2 - b1) * v,
          k = Math.pow(Math.abs(u), 5) * v * v;
        const yy = y + rise * Math.pow(1 - v, 1.75) + lift * k,
          o = 1 + 0.075 * k;
        return s === 0
          ? [u * hx * o, yy, -hz * o]
          : s === 1
            ? [hx * o, yy, u * hz * o]
            : s === 2
              ? [-u * hx * o, yy, hz * o]
              : [-hx * o, yy, -u * hz * o];
      };
      const NU = 40,
        NV = 14;
      for (let s = 0; s < 4; s++) {
        const len = s % 2 ? b2 : a2;
        for (let i = 0; i < NU; i++)
          for (let j = 0; j < NV; j++) {
            const u0 = -1 + (2 * i) / NU,
              u1 = -1 + (2 * (i + 1)) / NU,
              v0 = j / NV,
              v1 = (j + 1) / NV;
            R.quad(
              [at(s, u0, v0), at(s, u1, v0), at(s, u1, v1), at(s, u0, v1)],
              (q, r, l) => {
                const u = u0 + (u1 - u0) * q,
                  v = v0 + (v1 - v0) * r;
                const half = (s % 2 ? b1 : a1) + (len - (s % 2 ? b1 : a1)) * v,
                  lat = u * half;
                const rib = Math.abs(((((lat / 0.036) % 1) + 1) % 1) - 0.5) * 2,
                  course = (v * 15) % 1 < 0.16 ? 0.16 : 0;
                const patina =
                  hs(
                    Math.floor(lat / 0.036) + 99,
                    Math.floor(v * 15) + s * 31,
                  ) * 0.22;
                const t =
                  0.06 +
                  0.62 * Math.pow(1 - rib, 1.5) * (0.35 + l * 0.8) +
                  l * 0.2 -
                  course +
                  patina -
                  0.1;
                return mixc(P.tile, P.tileHi, t);
              },
            );
          }
        for (let i = 0; i < NU; i++) {
          const u0 = -1 + (2 * i) / NU,
            u1 = -1 + (2 * (i + 1)) / NU,
            a = at(s, u0, 1),
            b = at(s, u1, 1);
          const dn = (p: V, d: number): V => [p[0], p[1] - d, p[2]];
          R.quad([a, b, dn(b, 0.022), dn(a, 0.022)], (q) =>
            Math.abs((((u0 + (u1 - u0) * q) * len) / 0.036) % 1) < 0.5
              ? P.edge
              : mixc(P.edge, P.shade, 0.45),
          );
          const ia = at(s, u0, 0.35),
            ib = at(s, u1, 0.35);
          R.quad(
            [
              dn(a, 0.022),
              dn(b, 0.022),
              [ib[0], y - 0.012, ib[2]],
              [ia[0], y - 0.012, ia[2]],
            ],
            (q, r) =>
              mixc(
                P.shade,
                P.lat,
                Math.abs((((u0 + (u1 - u0) * q) * len) / 0.03) % 1) < 0.45
                  ? 0.75 - r * 0.5
                  : 0.05,
              ),
          );
        }
      }
      for (const s of [0, 1, 2, 3]) {
        const ps: V[] = [];
        for (let j = 0; j <= 16; j++) {
          const p = at(s, 1, j / 16);
          ps.push([p[0], p[1] + 0.012, p[2]]);
        }
        R.path(ps, 0.013, P.edge, 0.03);
        const e = ps[ps.length - 1],
          d = ps[ps.length - 3];
        R.path(
          [
            e,
            [
              e[0] + (e[0] - d[0]) * 0.5,
              e[1] + 0.035,
              e[2] + (e[2] - d[2]) * 0.5,
            ],
            [
              e[0] + (e[0] - d[0]) * 0.62,
              e[1] + 0.07,
              e[2] + (e[2] - d[2]) * 0.62,
            ],
          ],
          0.008,
          P.edge,
          0.03,
        );
        R.line(
          [e[0], e[1] - 0.02, e[2]],
          [e[0], e[1] - 0.075, e[2]],
          0.0035,
          P.edge,
        );
        for (const k of [6, 9, 12])
          R.line(
            ps[k],
            [ps[k][0], ps[k][1] + 0.028, ps[k][2]],
            0.006,
            P.edge,
            0.03,
          );
      }
      if (b1 < 0.03) {
        R.line(
          [-a1 - 0.02, y + rise + 0.015, 0],
          [a1 + 0.02, y + rise + 0.015, 0],
          0.018,
          P.edge,
          0.05,
        );
        for (const s of [-1, 1])
          R.path(
            [
              [s * (a1 + 0.02), y + rise + 0.015, 0],
              [s * (a1 + 0.045), y + rise + 0.05, 0],
              [s * (a1 + 0.02), y + rise + 0.085, 0],
            ],
            0.011,
            P.edge,
            0.05,
          );
      }
    };
    storey(0.56, 0.43, -0.03, 0.31, 5, 3);
    roof(0.29, 0.44, 0.32, 0.82, 0.68, 0.17, 0.085);
    box(0.49, 0.37, 0.43, 0.47, (u, v, l) => mixc(P.post, P.postHi, l));
    rail(0.48, 0.36, 0.47, 0.065, 0);
    storey(0.4, 0.29, 0.47, 0.71, 5, 3);
    roof(0.69, 0.31, 0.205, 0.64, 0.52, 0.15, 0.08);
    box(0.355, 0.25, 0.81, 0.84, (u, v, l) => mixc(P.post, P.postHi, l));
    rail(0.345, 0.24, 0.84, 0.055, 0);
    storey(0.275, 0.185, 0.84, 1.03, 3, 3);
    roof(1.01, 0.2, 0.0, 0.52, 0.42, 0.3, 0.085);
    return {
      cv: R.out(W / SS, H / SS),
      ax: W / SS / 2,
      ay: (H / SS) * 0.86,
      far: (x, y) => {
        const z = R.z[(y * SS + 2) * W + x * SS + 2];
        return z > 1e8 ? 0 : z;
      },
    };
  }

  // ---------- the boat ----------
  return { pavilion };
}
