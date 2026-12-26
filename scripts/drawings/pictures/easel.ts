// The easel: everything here runs inside the browser page that paints.
//
// A solid model goes straight to its shader. A drawing from harborIcons.ts is
// first raised off the sheet, shape by shape: each one stands a little above
// whatever lies under it, rounded toward its edges, so the same light can
// fall on it. After that both pass through the same ink and the same brush.
import type { Shape } from "../harborIcons";
import type { Model } from "./models";

export type Pigment = [r: number, g: number, b: number, kind: number];
export type Supplies = {
  vert: string;
  relief: string;
  line: string;
  flow: string;
  hand: string;
  tones: Record<string, Pigment>;
  deep: Record<string, Pigment>;
  // The size of the finished picture.
  out: number;
};
export type Easel = {
  solid: (shader: string, words: Model["words"]) => string;
  drawing: (shapes: Shape[]) => string;
};

declare global {
  interface Window {
    easel: Easel;
  }
}

export function setUp(supplies: Supplies) {
  const { tones, deep, out } = supplies;
  const N = 1024; // the sheet
  const M = 512; // the grid a drawing is raised on
  const PEN = 13;
  const BRISTLE = 5;
  const STEP = M / 76; // one step of the 64 grid, with a margin around it

  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = N;
  const gl = sheet.getContext("webgl2", {
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
  })!;
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  gl.viewport(0, 0, N, N);

  const program = (fragment: string) => {
    const made = gl.createProgram();
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, supplies.vert],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      gl.attachShader(made, shader);
    }
    gl.bindAttribLocation(made, 0, "aP");
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(made) ?? "program");
    return made;
  };
  const texture = (format: number, filter: number) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, N, N);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const color = texture(gl.RGBA32F, gl.NEAREST);
  const shape = texture(gl.RGBA32F, gl.NEAREST);
  const inked = texture(gl.RGBA8, gl.LINEAR);
  const running = texture(gl.RGBA32F, gl.LINEAR);
  const heights = texture(gl.RGBA32F, gl.NEAREST);
  const pigments = texture(gl.RGBA32F, gl.NEAREST);
  const lettering = gl.createTexture();
  const relief = program(supplies.relief);
  const line = program(supplies.line);
  const flow = program(supplies.flow);
  const hand = program(supplies.hand);

  // One coat, in tiles, so that no single draw keeps the screen waiting.
  const coat = (
    used: WebGLProgram,
    targets: WebGLTexture[] | null,
    inputs: Record<string, WebGLTexture>,
    numbers: Record<string, number> = {},
  ) => {
    gl.useProgram(used);
    const frame = targets ? gl.createFramebuffer() : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (targets) {
      const slots = targets.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
      targets.forEach((target, i) =>
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          slots[i],
          gl.TEXTURE_2D,
          target,
          0,
        ),
      );
      gl.drawBuffers(slots);
    }
    Object.entries(inputs).forEach(([name, input], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, input);
      gl.uniform1i(gl.getUniformLocation(used, name), i);
    });
    gl.uniform2f(gl.getUniformLocation(used, "uRes"), N, N);
    for (const [name, value] of Object.entries(numbers))
      gl.uniform1f(gl.getUniformLocation(used, name), value);
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < N; y += 256)
      for (let x = 0; x < N; x += 256) {
        gl.scissor(x, y, 256, 256);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.flush();
      }
    gl.finish();
    if (frame) gl.deleteFramebuffer(frame);
  };

  // The ink, the brush, and a cut to one margin all round.
  const finish = () => {
    coat(line, [inked], { uS: color, uG: shape }, { uPen: PEN });
    coat(flow, [running], { uS: inked });
    coat(hand, null, { uS: inked, uF: running }, { uSize: BRISTLE });
    const copy = document.createElement("canvas");
    copy.width = copy.height = N;
    const pen = copy.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(sheet, 0, 0);
    const { data } = pen.getImageData(0, 0, N, N);
    let [left, top, right, bottom] = [N, N, -1, -1];
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++)
        if (data[(y * N + x) * 4 + 3] > 8) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
    if (Math.min(left, top, N - 1 - right, N - 1 - bottom) < 2)
      throw new Error("the picture runs off its sheet");
    const side = Math.max(right - left, bottom - top) / 0.95;
    let now = document.createElement("canvas");
    now.width = now.height = N;
    const cut = now.getContext("2d")!;
    cut.imageSmoothingQuality = "high";
    cut.drawImage(
      copy,
      (left + right - side) / 2,
      (top + bottom - side) / 2,
      side,
      side,
      0,
      0,
      N,
      N,
    );
    while (now.width > out) {
      const half = document.createElement("canvas");
      half.width = half.height = Math.max(out, now.width >> 1);
      const small = half.getContext("2d")!;
      small.imageSmoothingQuality = "high";
      small.drawImage(now, 0, 0, half.width, half.height);
      now = half;
    }
    return now.toDataURL("image/webp", 0.9);
  };

  // Solid models

  const solid: Easel["solid"] = (shader, words) => {
    const slate = document.createElement("canvas");
    slate.width = slate.height = 512;
    const pen = slate.getContext("2d")!;
    pen.fillRect(0, 0, 512, 512);
    pen.fillStyle = "#fff";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    for (const [word, x, y, size] of words ?? []) {
      pen.font = `${size}px "STKaiti","Kaiti SC","KaiTi","Songti SC",serif`;
      pen.fillText(word, x, y);
    }
    gl.bindTexture(gl.TEXTURE_2D, lettering);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, slate);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const model = program(shader);
    coat(model, [color, shape], { uT: lettering });
    gl.deleteProgram(model);
    return finish();
  };

  // Drawings

  const oval = (x: number, y: number, rx: number, ry: number) =>
    `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}` +
    `A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;
  const box = (x: number, y: number, w: number, h: number, round = 0) => {
    const r = Math.min(round, w / 2, h / 2);
    if (!r) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    const turn = `A${r} ${r} 0 0 1 `;
    return (
      `M${x + r} ${y}H${x + w - r}${turn}${x + w} ${y + r}` +
      `V${y + h - r}${turn}${x + w - r} ${y + h}` +
      `H${x + r}${turn}${x} ${y + h - r}V${y + r}${turn}${x + r} ${y}Z`
    );
  };
  const pathOf = (data: string) => {
    const short = /^([cero]) (.+)$/.exec(data);
    if (!short) return data;
    const [x, y, a, b, c, d] = short[2].split(" ").map(Number);
    if (short[1] === "c") return oval(x, y, a, a);
    if (short[1] === "e") return oval(x, y, a, b);
    if (short[1] === "r") return box(x, y, a, b, c);
    const hole = Math.max(0.1, c - d);
    return box(x, y, a, b, c) + box(x + d, y + d, a - 2 * d, b - 2 * d, hole);
  };

  const stencil = document.createElement("canvas");
  stencil.width = stencil.height = M;
  const knife = stencil.getContext("2d", { willReadFrequently: true })!;

  // How far every spot inside a mask lies from its edge, by the lower
  // envelope of parabolas, first down the columns and then along the rows.
  const depths = (mask: Uint8Array) => {
    const far = 1e9;
    const field = new Float32Array(M * M);
    const row = new Float32Array(M);
    const at = new Int32Array(M);
    const from = new Float32Array(M + 1);
    const sweep = (
      read: (i: number) => number,
      write: (i: number, value: number) => void,
    ) => {
      for (let i = 0; i < M; i++) row[i] = read(i);
      let last = 0;
      at[0] = 0;
      from[0] = -far;
      from[1] = far;
      for (let i = 1; i < M; i++) {
        let cross: number;
        do {
          const j = at[last];
          cross = (row[i] + i * i - (row[j] + j * j)) / (2 * i - 2 * j);
        } while (cross <= from[last] && --last > -1);
        last++;
        at[last] = i;
        from[last] = cross;
        from[last + 1] = far;
      }
      last = 0;
      for (let i = 0; i < M; i++) {
        while (from[last + 1] < i) last++;
        const j = at[last];
        write(i, (i - j) * (i - j) + row[j]);
      }
    };
    for (let i = 0; i < M * M; i++) field[i] = mask[i] > 127 ? 1e7 : 0;
    for (let x = 0; x < M; x++)
      sweep(
        (i) => field[i * M + x],
        (i, value) => (field[i * M + x] = value),
      );
    for (let y = 0; y < M; y++)
      sweep(
        (i) => field[y * M + i],
        (i, value) => (field[y * M + i] = value),
      );
    return field.map(Math.sqrt);
  };

  // Rows run up the sheet on the screen's side and down it on the light's.
  const turned = (i: number) => ((M - 1 - Math.floor(i / M)) * M + (i % M)) * 4;

  const raise = (shapes: Shape[]) => {
    const height = new Float32Array(M * M * 4); // height, there or not, part
    const paint = new Float32Array(M * M * 4);
    let ground = 0.02;
    let part = 1;

    const put = (shape: string, matrix: DOMMatrix) => {
      const parsed = /^([=|])?([\d.]*)([a-z])?([!.]*):(.*)$/.exec(shape);
      if (!parsed) throw new Error(`cannot read the shape ${shape}`);
      const [, kind, width, tone, marks, data] = parsed;
      const isLine = kind === "|";
      knife.setTransform(1, 0, 0, 1, 0, 0);
      knife.clearRect(0, 0, M, M);
      knife.setTransform(matrix);
      knife.lineCap = knife.lineJoin = "round";
      const path = new Path2D(pathOf(data));
      if (kind) {
        knife.lineWidth =
          Number(width || (isLine ? 3 : 6)) * (isLine ? 0.92 : 1);
        knife.stroke(path);
      } else knife.fill(path, "nonzero");
      const pixels = knife.getImageData(0, 0, M, M).data;
      const mask = new Uint8Array(M * M);
      for (let i = 0; i < M * M; i++) mask[i] = pixels[i * 4 + 3];

      const shaded = isLine || marks.includes("!");
      const flat = marks.includes(".");
      const pigment = !tone
        ? tones.i
        : shaded
          ? (deep[tone] ??
            tones[tone].map((value, i) => (i < 3 ? value * 0.74 : value)))
          : tones[tone];
      const inside = depths(mask);
      const cover = (each: (i: number, j: number) => void) => {
        for (let i = 0; i < M * M; i++)
          if (mask[i] > 127) {
            const j = turned(i);
            each(i, j);
            for (let n = 0; n < 4; n++) paint[j + n] = pigment[n];
          }
      };

      // A line is scored into the shape under it, or laid on it in color.
      if (isLine) {
        cover((i, j) => {
          const full = Math.min(1, inside[i] / (1.1 * STEP));
          height[j] += tone ? 0.006 * full : -0.004 * full;
          if (height[j + 1] < 0.5) {
            height[j] = ground;
            height[j + 1] = 1;
            height[j + 2] = part;
          }
        });
        part++;
        return;
      }

      const widest = inside.reduce((a, b) => Math.max(a, b), 0);
      const small = flat || widest < 2.2 * STEP;
      const round = Math.min(widest, (small ? 1.5 : 6.2) * STEP);
      let under = 0;
      for (let i = 0; i < M * M; i++)
        if (mask[i] > 127) under = Math.max(under, height[turned(i)]);
      const foot = small ? 0 : Math.min(under + 0.012, ground + 0.05);
      cover((i, j) => {
        const u = 1 - Math.min(inside[i] / round, 1);
        const swell = Math.sqrt(1 - u * u) * (round / M) * (small ? 0.5 : 0.82);
        const seat = small ? Math.max(height[j], ground * 0.5) + 0.004 : foot;
        height[j] = seat + swell;
        height[j + 1] = 1;
        if (!flat || !height[j + 2]) height[j + 2] = part;
      });
      ground = Math.max(ground, foot * 0.6);
      part++;
    };
    const walk = (shape: Shape, matrix: DOMMatrix): void => {
      if (typeof shape === "string") return put(shape, matrix);
      if ("flip" in shape)
        return walk(
          shape.flip,
          matrix.multiply(new DOMMatrix([-1, 0, 0, 1, 64, 0])),
        );
      const [x, y] = shape.about;
      walk(
        shape.shape,
        matrix.translate(x, y).rotate(shape.turn).translate(-x, -y),
      );
    };
    const start = new DOMMatrix([STEP, 0, 0, STEP, 6 * STEP, 6 * STEP]);
    for (const shape of shapes) walk(shape, start);

    // Take the steps of the grid out before light falls on them.
    let soft = height;
    for (let pass = 0; pass < 2; pass++) {
      const before = soft;
      soft = Float32Array.from(before);
      for (let y = 1; y < M - 1; y++)
        for (let x = 1; x < M - 1; x++) {
          const o = (y * M + x) * 4;
          if (before[o + 1] < 0.5) continue;
          let sum = 0;
          let count = 0;
          for (let v = -1; v <= 1; v++)
            for (let u = -1; u <= 1; u++) {
              const q = o + (v * M + u) * 4;
              if (
                before[q + 1] > 0.5 &&
                Math.abs(before[q] - before[o]) < 0.02
              ) {
                sum += before[q];
                count++;
              }
            }
          soft[o] = sum / count;
        }
    }
    return { height: soft, paint };
  };

  // Lays a grid on the sheet. Heights run smoothly from spot to spot, and
  // everything else belongs to the nearest one.
  const lay = (target: WebGLTexture, grid: Float32Array, smooth: boolean) => {
    const full = new Float32Array(N * N * 4);
    const scale = M / N;
    const clamp = (value: number) => Math.min(M - 1.001, Math.max(0, value));
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const gx = clamp((x + 0.5) * scale - 0.5);
        const gy = clamp((y + 0.5) * scale - 0.5);
        const o = (y * N + x) * 4;
        const near = (Math.round(gy) * M + Math.round(gx)) * 4;
        for (let n = 0; n < 4; n++) full[o + n] = grid[near + n];
        if (!smooth) continue;
        const [x0, y0] = [Math.floor(gx), Math.floor(gy)];
        const [fx, fy] = [gx - x0, gy - y0];
        const a = (y0 * M + x0) * 4;
        const b = a + M * 4;
        full[o] =
          (grid[a] * (1 - fx) + grid[a + 4] * fx) * (1 - fy) +
          (grid[b] * (1 - fx) + grid[b + 4] * fx) * fy;
      }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, full);
  };

  const drawing: Easel["drawing"] = (shapes) => {
    const raised = raise(shapes);
    lay(heights, raised.height, true);
    lay(pigments, raised.paint, false);
    coat(relief, [color, shape], { uH: heights, uA: pigments });
    return finish();
  };

  window.easel = { solid, drawing };
}
