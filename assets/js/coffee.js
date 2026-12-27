// The cup of coffee in the manuscript: a picture (coffee.webp) and, over it, live steam.
// A small patch of air is worked out as it goes: warm air rises, curls and thins, and the canvas shows how
// much vapour is in it. No two seconds are alike and nothing repeats. The picture is tiny and the page stretches it,
// which is what makes the steam soft: there is no blur filter and no 3D.
const N = 64, M = 54, W = N * 2, H = M * 2; // The air in cells, and the finer grid the vapour is kept on.
const LIFT = 0.036, PUFF = 0.6, SHADE = 1.9; // How strongly it rises, how unevenly it comes, how dark its far side is.
// What to turn to change the steam. pace: 1 is the speed of real steam, and small steam that fast looks hurried.
// thick: how much of it is seen. stir: how much it curls. last: how much is left after a step, so how high it gets.
export const STEAM = { pace: 0.5, thick: 1.6, stir: 0.45, last: 0.9905 };
// The veil comes off the whole of the coffee: where across, how wide, how much.
const FOLDS = [[0.36, 0.06, 0.62], [0.45, 0.03, 0.95], [0.545, 0.05, 0.7], [0.63, 0.026, 0.95]];

const DT = 0.5; // The air always moves in steps of half a thirtieth of a second. Pace only says how often one is due.

// busy() says when something else on the page needs the screen to itself: the steam then waits as it is.
export function coffee(busy = () => false) {
  const cup = document.createElement("div");
  cup.className = "ms-coffee";
  cup.setAttribute("aria-hidden", "true");
  cup.innerHTML = '<img src="assets/img/manuscript/coffee.webp?v=74" width="480" height="384" draggable="false" alt=""><canvas></canvas>';
  const canvas = cup.querySelector("canvas"), pen = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  canvas.width = W;
  canvas.height = H;
  const make = (n) => new Float32Array(n), S = N * M;
  let u = make(S), v = make(S), u2 = make(S), v2 = make(S), d = make(W * H), d2 = make(W * H);
  const shown = make(W * H);
  const p = make(S), div = make(S), curl = make(S), image = pen.createImageData(W, H), px = image.data;
  let time = Math.random() * 1000, on = false, seen = false, frame = 0, last = 0, steps = 0, due = 0, blown = false;
  const seed = Array.from({ length: 12 }, () => Math.random() * 6.283);
  const slow = (i, rate) => Math.sin(time * rate + seed[i]) * 0.6 + Math.sin(time * rate * 2.37 + seed[i + 4]) * 0.4;

  function look(a, w, h, x, y) {
    if (x < 0 || y < 0 || x > w - 1.001 || y > h - 1.001) return 0;
    const i = x | 0, j = y | 0, f = x - i, g = y - j, q = j * w + i;
    return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + w] * (1 - f) + a[q + w + 1] * f) * g;
  }
  // A step has two halves, the air and then the vapour it carries. Row 0 is the coffee; rows go up.
  function blow() {
    const { stir } = STEAM, drag = 0.985 ** DT;
    time += DT / 30;
    steps++;
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
      const q = j * N + i;
      curl[q] = (v[q + 1] - v[q - 1] - u[q + N] + u[q - N]) / 2;
    }
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
      const q = j * N + i, warm = d[2 * j * W + 2 * i], high = j / M;
      // Small whirls are lost on so coarse a grid; this gives them back.
      const gx = Math.abs(curl[q + 1]) - Math.abs(curl[q - 1]), gy = Math.abs(curl[q + N]) - Math.abs(curl[q - N]), g = Math.hypot(gx, gy) + 1e-4;
      const e = 0.16 * stir * curl[q];
      const sway = 0.012 * stir * high * (slow(0, 0.5) + Math.sin(high * 9 - time * 1.1 + seed[9]) * 0.8);
      u[q] += DT * ((gy / g) * e + sway * (0.3 + warm));
      v[q] += DT * (LIFT * warm - (gx / g) * e + 0.004);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const q = j * N + i, x = i - DT * u[q], y = j - DT * v[q];
      u2[q] = look(u, N, M, x, y) * drag;
      v2[q] = look(v, N, M, x, y) * drag;
    }
    // Air can't pile up: push it until as much leaves each place as comes in.
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; div[q] = (u2[q + 1] - u2[q - 1] + v2[q + N] - v2[q - N]) / 2; }
    for (let n = 0; n < 14; n++) for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
      const q = j * N + i;
      p[q] += 1.6 * ((p[q - 1] + p[q + 1] + p[q - N] + p[q + N] - div[q]) / 4 - p[q]);
    }
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; u2[q] -= (p[q + 1] - p[q - 1]) / 2; v2[q] -= (p[q + N] - p[q - N]) / 2; }
    [u, u2, v, v2] = [u2, u, v2, v];
  }
  function carry() {
    const fade = STEAM.last ** DT;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i / 2, y = j / 2;
      d2[j * W + i] = look(d, W, H, i - 2 * DT * look(u, N, M, x, y), j - 2 * DT * look(v, N, M, x, y)) * fade;
    }
    [d, d2] = [d2, d];
    // More vapour leaves the coffee, a little here, a little there.
    FOLDS.forEach(([at, wide, much], n) => {
      const x = (at + 0.035 * slow(n, 0.31)) * W, w = wide * W * (1 + 0.25 * slow(n + 2, 0.43)), strong = much * Math.max(0.12, 1 - PUFF * (0.5 + 0.62 * slow(n + 1, 1.7)));
      for (let j = 0; j < 5; j++) for (let i = 0; i < W; i++) {
        const q = j * W + i, g = strong * Math.exp(-(((i - x) / w) ** 2));
        if (d[q] < g) d[q] += (g - d[q]) * 0.35 * DT;
      }
    });
  }
  // Slow steam is due less than one step a picture: what is shown then lies between the last two steps.
  function draw() {
    if (!calm.matches) for (let q = 0; q < W * H; q++) shown[q] = d2[q] + (d[q] - d2[q]) * due;
    else shown.set(d);
    for (let j = 0; j < H; j++) {
      const row = (H - 1 - j) * W, high = j / H, fade = Math.min(1, high / 0.12) * Math.min(1, (1 - high) / 0.35);
      for (let i = 0; i < W; i++) {
        const q = j * W + i, a = shown[q], side = i && i < W - 1 ? shown[q + 1] - shown[q - 1] : 0, o = (row + i) * 4;
        // Lit from the right: the far side of each fold is a breath darker than the paper.
        const dim = Math.max(0, Math.min(1, side * 2.6 * SHADE)), edge = Math.min(1, Math.min(i, W - 1 - i) / (W * 0.12));
        px[o] = 255 - 120 * dim; px[o + 1] = 252 - 142 * dim; px[o + 2] = 244 - 160 * dim;
        px[o + 3] = 225 * (1 - Math.exp(-1.9 * STEAM.thick * a * (1 + dim * (SHADE - 1)))) * fade * edge;
      }
    }
    pen.putImageData(image, 0, 0);
  }
  // Thirty pictures a second are enough for steam. With reduced motion it is worked out unseen and stands still.
  function tick(now) {
    frame = 0;
    if (!on || !seen) return;
    if (calm.matches) {
      for (let i = 0; i < 6; i++) { blow(); carry(); }
      if (steps < 340) frame = requestAnimationFrame(tick);
      else draw();
      return;
    }
    frame = requestAnimationFrame(tick);
    if (busy()) return;
    // The halves fall in two frames, so that neither takes long.
    if (blown) {
      blown = false;
      carry();
      draw();
      return;
    }
    if (now - last < 31) return;
    last = now;
    // The first of it comes up at half pace at least, or a slow setting would leave the cup bare for a while.
    due += (steps < 150 ? Math.max(STEAM.pace, 0.5) : STEAM.pace) / DT;
    for (; due >= 2; due--) { blow(); carry(); }
    if (due < 1) return draw();
    due--;
    blow();
    blown = true;
  }
  function start() {
    if (on && seen && !frame && !(calm.matches && steps >= 340)) frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; start(); }).observe(cup);
  calm.addEventListener("change", start);
  // It steams only while the manuscript lies open and still: the roll has the screen to itself.
  return { cup, steam(yes) { on = yes; start(); } };
}
