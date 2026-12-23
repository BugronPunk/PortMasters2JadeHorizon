// The geometry behind the icon font: SVG path data in, clean outlines out.
//
// Everything here is a quadratic curve, the one kind a TrueType font can
// hold. A region is not cut out of another by editing its outline. Instead,
// every curve that could bound anything is laid over the others, and what
// lies between them is looked at to find which pieces really are a border.
// See `arrange`.

export type Point = [x: number, y: number];
export type Curve = [from: Point, control: Point, to: Point];
export type Matrix = [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

// The matrix that applies `inner` first and `outer` after it.
export function combine(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  const [g, h, i, j, k, l] = inner;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

const FLAT = 0.0008; // how far a flattened curve may stray
const SMOOTH = 0.03; // how far a quadratic may stray from its cubic
const ROUND = 0.002; // how far a line beside a curve may stray from it
const PROBE = 0.006; // how far to the side of an edge the question is asked
const VOTES = 60; // how many sides of a face are asked, at most
const WELD = 0.002; // corners closer than this are one corner
const TOUCH = 0.0005; // and an end this close to an edge rests on it

const mix = (p: Point, q: Point, t: number): Point => [
  p[0] + (q[0] - p[0]) * t,
  p[1] + (q[1] - p[1]) * t,
];
const gap = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);

function pointAt([p, c, q]: Curve, t: number): Point {
  return mix(mix(p, c, t), mix(c, q, t), t);
}

// The stretch of a curve between two of its points, backwards if t0 > t1.
export function stretch(curve: Curve, t0: number, t1: number): Curve {
  const [p, c, q] = curve;
  return [
    pointAt(curve, t0),
    mix(mix(p, c, t0), mix(c, q, t0), t1),
    pointAt(curve, t1),
  ];
}

const straight = (p: Point, q: Point): Curve => [p, mix(p, q, 0.5), q];

export function moved(curves: Curve[], [a, b, c, d, e, f]: Matrix): Curve[] {
  const go = ([x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
  return curves.map(([p, k, q]) => [go(p), go(k), go(q)]);
}

export const shifted = (curves: Curve[], x: number, y: number) =>
  moved(curves, [1, 0, 0, 1, x, y]);

// ---------- Reading paths ----------

function cubic(p: Point, a: Point, b: Point, q: Point): Curve[] {
  const wobble = Math.hypot(
    q[0] - 3 * b[0] + 3 * a[0] - p[0],
    q[1] - 3 * b[1] + 3 * a[1] - p[1],
  );
  const count = Math.max(
    1,
    Math.ceil(Math.cbrt((wobble * Math.sqrt(3)) / 36 / SMOOTH)),
  );
  const at = (t: number): Point => {
    const l = mix(mix(p, a, t), mix(a, b, t), t);
    return mix(l, mix(mix(a, b, t), mix(b, q, t), t), t);
  };
  const slope = (t: number): Point => {
    const u = mix([a[0] - p[0], a[1] - p[1]], [b[0] - a[0], b[1] - a[1]], t);
    const v = mix([b[0] - a[0], b[1] - a[1]], [q[0] - b[0], q[1] - b[1]], t);
    const m = mix(u, v, t);
    return [m[0] * 3, m[1] * 3];
  };
  return Array.from({ length: count }, (_, i) => {
    const [t0, t1] = [i / count, (i + 1) / count];
    const [from, to, s0, s1] = [at(t0), at(t1), slope(t0), slope(t1)];
    const h = (t1 - t0) / 4;
    return [
      from,
      [
        (from[0] + to[0]) / 2 + (s0[0] - s1[0]) * h,
        (from[1] + to[1]) / 2 + (s0[1] - s1[1]) * h,
      ],
      to,
    ];
  });
}

export type Path = { curves: Curve[]; closed: boolean }[];

// SVG path data, in the commands the drawings use.
export function parsePath(data: string): Path {
  const path: Path = [];
  let curves: Curve[] = [];
  let start: Point = [0, 0];
  let at: Point = [0, 0];
  let bend: Point | null = null;
  const line = (to: Point) => {
    if (gap(at, to) > 1e-9) curves.push(straight(at, to));
    at = to;
  };
  const finish = (closed: boolean) => {
    if (closed) line(start);
    if (curves.length) path.push({ curves, closed });
    curves = [];
  };
  for (const [, name, rest] of data.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const own = name === name.toLowerCase();
    const command = name.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, T: 2, Z: 0 }[command];
    if (size === undefined) throw new Error(`Unknown path command ${name}`);
    if (command === "Z") {
      finish(true);
      bend = null;
      continue;
    }
    if (v.length === 0 || v.length % size)
      throw new Error(`Wrong count of numbers after ${name} in ${data}`);
    for (let i = 0; i < v.length; i += size) {
      const [x, y] = own ? at : [0, 0];
      const p = (k: number): Point => [x + v[i + k], y + v[i + k + 1]];
      let next: Point | null = null;
      if (command === "M" && i === 0) {
        finish(false);
        start = at = p(0);
      } else if (command === "M" || command === "L") line(p(0));
      else if (command === "H") line([x + v[i], at[1]]);
      else if (command === "V") line([at[0], y + v[i]]);
      else if (command === "C") {
        curves.push(...cubic(at, p(0), p(2), p(4)));
        at = p(4);
      } else {
        next =
          command === "Q"
            ? p(0)
            : bend
              ? [2 * at[0] - bend[0], 2 * at[1] - bend[1]]
              : at;
        const to = p(command === "Q" ? 2 : 0);
        curves.push([at, next, to]);
        at = to;
      }
      bend = next;
    }
  }
  finish(false);
  return path;
}

// ---------- Flattening ----------

type Edge = {
  a: Point;
  b: Point;
  curve: number;
  t0: number;
  t1: number;
  key?: string; // names its two corners
  back?: Edge; // the same piece, walked the other way
};

function flatten(curves: Curve[]): Edge[] {
  return curves.flatMap((curve, index) => {
    const [p, c, q] = curve;
    const sag = Math.hypot(p[0] - 2 * c[0] + q[0], p[1] - 2 * c[1] + q[1]) / 4;
    const count = Math.max(1, Math.ceil(Math.sqrt(sag / FLAT)));
    let a = p;
    return Array.from({ length: count }, (_, i) => {
      const t1 = (i + 1) / count;
      const b = i === count - 1 ? q : pointAt(curve, t1);
      const edge = { a, b, curve: index, t0: i / count, t1 };
      a = b;
      return edge;
    });
  });
}

// ---------- Asking about a point ----------

const REACH = 8; // the widest half of a line, and a little more
const CELL = 2;

// A set of curves that answers two questions quickly: how often it winds
// around a point, and whether it passes within some distance of it.
export class Region {
  private near = new Map<number, Edge[]>();
  private rows = new Map<number, Edge[]>();
  private box = [Infinity, Infinity, -Infinity, -Infinity];

  constructor(
    curves: Curve[],
    private reach = REACH,
  ) {
    for (const edge of flatten(curves)) {
      const { a, b } = edge;
      const [x0, x1] = a[0] < b[0] ? [a[0], b[0]] : [b[0], a[0]];
      const [y0, y1] = a[1] < b[1] ? [a[1], b[1]] : [b[1], a[1]];
      this.box = [
        Math.min(this.box[0], x0),
        Math.min(this.box[1], y0),
        Math.max(this.box[2], x1),
        Math.max(this.box[3], y1),
      ];
      const cell = (v: number) => Math.floor(v / CELL);
      for (let r = cell(y0); r <= cell(y1); r++) push(this.rows, r, edge);
      for (let i = cell(x0 - reach); i <= cell(x1 + reach); i++)
        for (let j = cell(y0 - reach); j <= cell(y1 + reach); j++)
          push(this.near, i * 4096 + j, edge);
    }
  }

  holds([x, y]: Point): boolean {
    const [x0, y0, x1, y1] = this.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    let turns = 0;
    for (const { a, b } of this.rows.get(Math.floor(y / CELL)) ?? []) {
      if (a[1] <= y === b[1] <= y) continue;
      const cross = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
      if (cross > x) turns += a[1] < b[1] ? 1 : -1;
    }
    return turns !== 0;
  }

  within([x, y]: Point, distance: number): boolean {
    if (distance > this.reach) throw new Error("Line too wide for its region");
    const key = Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
    for (const { a, b } of this.near.get(key) ?? []) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const long = dx * dx + dy * dy;
      const t = long
        ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / long))
        : 0;
      const [ex, ey] = [a[0] + dx * t - x, a[1] + dy * t - y];
      if (ex * ex + ey * ey < distance * distance) return true;
    }
    return false;
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// ---------- Curves beside curves ----------

function heading([p, c, q]: Curve, end: boolean): Point {
  const [from, to] = end
    ? gap(c, q) > 1e-6
      ? [c, q]
      : [p, q]
    : gap(p, c) > 1e-6
      ? [p, c]
      : [p, q];
  const long = gap(from, to) || 1;
  return [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
}

const turnOf = (u: Point, v: Point) =>
  Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);

// One curve, set off to its left by a distance (to its right if negative).
function beside(curve: Curve, distance: number): Curve[] {
  const [u, v] = [heading(curve, false), heading(curve, true)];
  const angle = Math.abs(turnOf(u, v));
  const off = ([x, y]: Point, n: Point, by = distance): Point => [
    x + n[1] * by,
    y - n[0] * by,
  ];
  const [from, to] = [off(curve[0], u), off(curve[2], v)];
  if (angle < 1e-6) return [straight(from, to)];
  const share = 1 + u[0] * v[0] + u[1] * v[1];
  const whole: Curve = [
    from,
    off(curve[1], [u[0] + v[0], u[1] + v[1]], distance / share),
    to,
  ];
  // Where the true line runs at a few places, against the one drawn.
  const strays = (t: number) => {
    const at = stretch(curve, t, 1);
    const p = off(at[0], heading(at, false));
    let nearest = Infinity;
    for (let k = -4; k <= 4; k++) {
      const [a, , b] = stretch(whole, t + (k - 0.5) / 60, t + (k + 0.5) / 60);
      const long = gap(a, b) || 1;
      const along =
        ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) /
        long ** 2;
      nearest = Math.min(
        nearest,
        gap(p, mix(a, b, Math.min(1, Math.max(0, along)))),
      );
    }
    return nearest > ROUND;
  };
  if (
    (angle > 0.8 || [0.2, 0.4, 0.6, 0.8].some(strays)) &&
    gap(curve[0], curve[2]) > 0.02
  )
    return [
      ...beside(stretch(curve, 0, 0.5), distance),
      ...beside(stretch(curve, 0.5, 1), distance),
    ];
  return [whole];
}

// Part of a circle around a point: from where `out` leads, a turn onward.
function arc([x, y]: Point, out: Point, turn: number): Curve[] {
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 6)));
  const at = (i: number, size = 1): Point => {
    const a = (turn * i) / count;
    const [cos, sin] = [Math.cos(a) * size, Math.sin(a) * size];
    return [x + out[0] * cos - out[1] * sin, y + out[0] * sin + out[1] * cos];
  };
  const bulge = 1 / Math.cos(turn / count / 2);
  return Array.from({ length: count }, (_, i) => [
    at(i),
    at(i + 0.5, bulge),
    at(i + 1),
  ]);
}

// Every curve that could bound a round line drawn along a path, on the left
// for a positive distance, on the right for a negative one. Each piece starts
// exactly where the one before it ends, or crosses it.
export function sides(
  { curves, closed }: Path[number],
  distances: number[],
): Curve[] {
  return distances.flatMap((distance) => {
    const side = Math.sign(distance);
    const across = ([x, y]: Point): Point => [y * distance, -x * distance];
    const out = curves.flatMap((curve) => beside(curve, distance));
    curves.forEach((curve, i) => {
      const next = curves[i + 1] ?? (closed ? curves[0] : null);
      const u = heading(curve, true);
      // The end of an open line is rounded from both sides to its tip.
      const bend = next
        ? turnOf(u, heading(next, false))
        : (side * Math.PI) / 2;
      // A corner is only rounded on the side it turns away from, and a full
      // turn back on both.
      if (bend * side > 0 || Math.abs(bend) > 3.1)
        out.push(...arc(curve[2], across(u), Math.abs(bend) * side));
    });
    if (!closed) {
      const u = heading(curves[0], false);
      out.push(...arc(curves[0][0], across(u), (-side * Math.PI) / 2));
    }
    return out;
  });
}

// ---------- Laying curves over each other ----------

// Cuts edges wherever they meet.
function split(edges: Edge[]): Edge[] {
  const cells = new Map<number, number[]>();
  const cuts: number[][] = edges.map(() => []);
  const cell = (v: number) => Math.floor(v * 1.5);
  const E = TOUCH;
  edges.forEach(({ a, b }, i) => {
    const seen = new Set<number>();
    for (
      let x = cell(Math.min(a[0], b[0]) - E);
      x <= cell(Math.max(a[0], b[0]) + E);
      x++
    )
      for (
        let y = cell(Math.min(a[1], b[1]) - E);
        y <= cell(Math.max(a[1], b[1]) + E);
        y++
      ) {
        const key = x * 4096 + y;
        for (const j of cells.get(key) ?? []) {
          if (seen.has(j)) continue;
          seen.add(j);
          cross(edges[i], edges[j], cuts[i], cuts[j]);
        }
        push(cells, key, i);
      }
  });
  return edges.flatMap((edge, i) => {
    const at = [...new Set([0, ...cuts[i], 1])].sort((p, q) => p - q);
    return at.slice(1).map((s1, k) => {
      const s0 = at[k];
      const t = (s: number) => edge.t0 + (edge.t1 - edge.t0) * s;
      return {
        curve: edge.curve,
        a: s0 === 0 ? edge.a : mix(edge.a, edge.b, s0),
        b: s1 === 1 ? edge.b : mix(edge.a, edge.b, s1),
        t0: t(s0),
        t1: t(s1),
      };
    });
  });
}

function cross(p: Edge, q: Edge, onP: number[], onQ: number[]) {
  const [px, py] = [p.b[0] - p.a[0], p.b[1] - p.a[1]];
  const [qx, qy] = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
  const [dx, dy] = [q.a[0] - p.a[0], q.a[1] - p.a[1]];
  const area = px * qy - py * qx;
  const [pl, ql] = [Math.hypot(px, py), Math.hypot(qx, qy)];
  if (!pl || !ql) return;
  const note = (list: number[], s: number, long: number) => {
    if (s * long > TOUCH && (1 - s) * long > TOUCH) list.push(s);
  };
  if (Math.abs(area) > 1e-9 * pl * ql) {
    const s = (dx * qy - dy * qx) / area;
    const t = (dx * py - dy * px) / area;
    const [es, et] = [TOUCH / pl, TOUCH / ql];
    if (s > -es && s < 1 + es && t > -et && t < 1 + et) {
      note(onP, s, pl);
      note(onQ, t, ql);
    }
  }
  // An end that rests on the other edge, which is how edges that run along
  // each other come apart into matching pieces.
  const rest = (e: Point, o: Edge, x: number, y: number, long: number) => {
    const s = ((e[0] - o.a[0]) * x + (e[1] - o.a[1]) * y) / (long * long);
    const away = Math.abs((e[0] - o.a[0]) * y - (e[1] - o.a[1]) * x) / long;
    return away < TOUCH && s > 0 && s < 1 ? s : 0;
  };
  for (const e of [p.a, p.b]) note(onQ, rest(e, q, qx, qy, ql), ql);
  for (const e of [q.a, q.b]) note(onP, rest(e, p, px, py, pl), pl);
}

// Lays the curves over each other and returns the outline of every region
// that `ask` tells apart. `ask` names the regions a point belongs to. Each
// outline runs with its region on the same side all the way around.
//
// The crossed curves cut the page into faces. Each face is asked about once,
// and a piece of curve belongs to an outline when the faces on its two sides
// got different answers. Borders between faces always close, so no outline
// can be left open however finely two curves graze each other.
export function arrange<Name>(
  curves: Curve[],
  ask: (point: Point) => Name[],
): Map<Name, Curve[][]> {
  // Bringing corners together bends the edges between them a little, which
  // can make them cross anew, so this goes on until nothing does.
  const weld = welder();
  let edges = weld(flatten(curves));
  for (let turn = 0, again = true; again; turn++) {
    if (turn === 40) throw new Error("The curves never came to rest");
    const before = new Set(edges.map(({ key }) => key));
    edges = weld(split(edges));
    again =
      edges.length !== before.size || edges.some(({ key }) => !before.has(key));
  }
  const steps = bothWays(edges);
  const around = new Map<Point, Edge[]>();
  for (const step of steps) push(around, step.a, step);
  const following = new Map<Edge, Edge>();
  const angle = ({ a, b }: Edge) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (const leaving of around.values()) {
    leaving.sort((p, q) => angle(p) - angle(q));
    leaving.forEach((step, i) =>
      following.set(step.back!, leaving[(i + 1) % leaving.length]),
    );
  }
  const names = new Map<Edge, Name[]>();
  for (const first of steps) {
    if (names.has(first)) continue;
    const face: Edge[] = [];
    let step = first;
    do {
      face.push(step);
      step = following.get(step)!;
    } while (step !== first);
    // Asked from all around it. Where two curves graze, an answer may come
    // from past the border, so the longest stretch that agrees decides.
    const votes = new Map<string, { names: Name[]; long: number }>();
    const every = Math.ceil(face.length / VOTES);
    for (let i = 0; i < face.length; i += every) {
      const { a, b } = face[i];
      const long = gap(a, b);
      const [x, y] = mix(a, b, 0.5);
      const share = PROBE / long;
      const said = ask([x + (b[1] - a[1]) * share, y - (b[0] - a[0]) * share]);
      const vote = votes.get(said.join()) ?? { names: said, long: 0 };
      vote.long += long;
      votes.set(said.join(), vote);
    }
    const answer = [...votes.values()].reduce((p, q) =>
      q.long > p.long ? q : p,
    ).names;
    for (const side of face) names.set(side, answer);
  }
  const kept = new Map<Name, Edge[]>();
  for (const step of steps)
    for (const name of names.get(step)!)
      if (!names.get(step.back!)!.includes(name)) push(kept, name, step);
  return new Map(
    [...kept].map(([name, border]) => [name, close(border, curves)]),
  );
}

// Brings ends that all but meet to one corner, the same one every time it is
// asked. Pieces that then lie on top of each other become one.
function welder() {
  const corners = new Map<number, Point[]>();
  const numbers = new Map<Point, number>();
  const corner = (p: Point): Point => {
    if (numbers.has(p)) return p;
    const [x, y] = [Math.floor(p[0] / WELD), Math.floor(p[1] / WELD)];
    let nearest: Point | null = null;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const q of corners.get((x + i) * 65536 + y + j) ?? [])
          if (gap(p, q) < (nearest ? gap(p, nearest) : WELD)) nearest = q;
    if (nearest) return nearest;
    push(corners, x * 65536 + y, p);
    numbers.set(p, numbers.size);
    return p;
  };
  return (edges: Edge[]): Edge[] => {
    const pieces = new Map<string, Edge>();
    for (const edge of edges) {
      const [a, b] = [corner(edge.a), corner(edge.b)];
      if (a === b) continue;
      const [i, j] = [numbers.get(a)!, numbers.get(b)!];
      const key = i < j ? `${i} ${j}` : `${j} ${i}`;
      if (!pieces.has(key)) pieces.set(key, { ...edge, a, b, key });
    }
    return [...pieces.values()];
  };
}

// Every piece twice, once in each direction.
function bothWays(edges: Edge[]): Edge[] {
  return edges.flatMap((there) => {
    const { a, b, t0, t1 } = there;
    const back: Edge = { ...there, a: b, b: a, t0: t1, t1: t0, back: there };
    there.back = back;
    return [there, back];
  });
}

// Walks a border into closed loops. Any way around gives the same region, so
// the walk takes the first way out of each corner.
function close(border: Edge[], curves: Curve[]): Curve[][] {
  const out = new Map<Point, Edge[]>();
  for (const step of border) push(out, step.a, step);
  const loops: Curve[][] = [];
  for (const list of out.values())
    while (list.length) {
      const loop: Edge[] = [];
      for (let step = list.shift(); step; step = out.get(step.b)?.shift())
        loop.push(step);
      if (loop[0].a !== loop[loop.length - 1].b)
        throw new Error("An outline was left open");
      loops.push(rejoin(loop, curves));
    }
  return loops.filter((loop) => Math.abs(areaOf(loop)) > 0.03);
}

// Pieces that follow each other along one curve become one curve again.
function rejoin(loop: Edge[], curves: Curve[]): Curve[] {
  const joined: Curve[] = [];
  for (let i = 0; i < loop.length; i++) {
    const { a, curve, t0 } = loop[i];
    let { b, t1 } = loop[i];
    while (
      loop[i + 1]?.curve === curve &&
      Math.abs(loop[i + 1].t0 - t1) < 1e-9 &&
      Math.sign(loop[i + 1].t1 - t1) === Math.sign(t1 - t0)
    )
      ({ b, t1 } = loop[++i]);
    joined.push([a, stretch(curves[curve], t0, t1)[1], b]);
  }
  return joined;
}

export function areaOf(curves: Curve[]): number {
  let twice = 0;
  for (const [p, c, q] of curves) {
    twice += p[0] * q[1] - q[0] * p[1];
    // The sliver between a curve and its chord, two thirds of its triangle.
    twice +=
      (2 / 3) * ((c[0] - p[0]) * (q[1] - p[1]) - (q[0] - p[0]) * (c[1] - p[1]));
  }
  return twice / 2;
}
