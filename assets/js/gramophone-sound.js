// The sound of the gramophone: three plain arcs in front of the mouth of its horn, each larger than the last, that light up
// one after another while a record plays, on the homepage and in the manuscript.
// Whoever draws the gramophone says how it is seen: button.sight() gives a function that finds the place of a point of the
// model, [x, y, z] in centimetres, from the upper left corner of the button; or null while nothing should be drawn.
const MOUTH = { at: [16.14, 68.76, 11.03], out: [0.3229, 0.439, 0.8385], wide: 29.53 }; // Its middle, which way it faces, and its radius. Measured on the horn of the model.
// The coloured one on the ledge still has a smaller horn, and says so: button.sight().mouth. This goes when it gets the same.
export const SMALLER = { at: [12.38, 64.8, 7.85], out: [0.388, 0.31, 0.868], wide: 23.1 };
const HALF = 0.68; // Half of an arc, in radians.
const APART = 0.36; // From one to the next, in radii of the mouth. Less where the window ends before.
const ROUND = 3, LATER = 0.3; // Seconds: from one wave to the next, and from arc to arc.

const { sin, cos, hypot, min, max, PI, atan2 } = Math;
const between = (from, to, x) => { const t = max(0, min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((x) => x / hypot(...a));

// Out of sight: off the screen, or under the player, which covers the gramophone on a phone.
export function unseen(box) {
  const over = document.querySelector(".player.is-shown")?.getBoundingClientRect();
  return box.bottom < 0 || box.top > innerHeight || (!!over && over.left <= box.left && over.right >= box.right && over.top <= box.top && over.bottom >= box.bottom);
}

export function sound(button) {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
  canvas.className = "gramophone__sound";
  canvas.setAttribute("aria-hidden", "true");

  // ── Where they stand ── as the mouth is seen: around its middle, on the side that it faces
  let see = null, box = null, place = null, checked = 0, away = false;
  function look() {
    const mouth = see.mouth || MOUTH, out = unit(mouth.out), side = unit(cross([0, 1, 0], out)), up = cross(out, side);
    const rim = (a) => mouth.at.map((x, i) => x + (side[i] * cos(a) + up[i] * sin(a)) * mouth.wide);
    const m = see(mouth.at), front = see(mouth.at.map((x, i) => x + out[i] * 9)), way = atan2(front[1] - m[1], front[0] - m[0]);
    let first = 0, wide = 0;
    for (let k = 0; k < 48; k++) {
      const [x, y] = see(rim((k / 24) * PI)).map((v, i) => v - m[i]), long = hypot(x, y);
      wide = max(wide, long);
      if (cos(atan2(y, x) - way) > cos(HALF)) first = max(first, long); // They keep clear of the rim.
    }
    return { m, way, wide, first: first + wide * 0.12 };
  }
  // The box reaches over the button, as far as they go, but not beyond the window's edge.
  function measure({ m, wide, first }) {
    const own = button.getBoundingClientRect(), r = first + wide * APART * 2 + 6;
    const left = Math.floor(m[0] - r), top = Math.floor(m[1] - r), high = Math.ceil(2 * r), room = root.clientWidth - own.left, sharp = min(devicePixelRatio || 1, 3);
    const across = Math.ceil(min(2 * r, room - left));
    box = { left, top, sharp, room, from: own.left };
    canvas.style.cssText = `left: ${left}px; top: ${top}px; width: ${across}px; height: ${high}px`;
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(high * sharp);
  }
  // An arc is thick in the middle and pointed at its ends.
  function arc([x, y], way, r, thick) {
    const edge = (by) => Array.from({ length: 33 }, (_, k) => { const a = (k / 16 - 1) * HALF, w = r + by * thick * cos((a / HALF) * PI / 2) ** 0.8; return [x + cos(way + a) * w, y + sin(way + a) * w]; });
    pen.beginPath();
    [...edge(0.5), ...edge(-0.5).reverse()].forEach(([u, v]) => pen.lineTo(u, v));
    pen.fill();
  }
  // Each lights up within a second, and is gone in another.
  const light = (t) => (t < 0 ? 0 : between(0, 0.35, (t % ROUND) / ROUND) - between(0.35, 0.72, (t % ROUND) / ROUND));
  function draw(on) {
    const seen = look();
    if (place !== button.parentElement) { place = button.parentElement; box = null; dye(); }
    if (!box) measure(seen);
    const { m, way, wide, first } = seen, thick = max(1.35, min(3.2, wide * 0.055));
    const right = max(cos(way - HALF), cos(way + HALF), HALF > Math.abs(way) ? 1 : -1); // How far to the right an arc goes, for its radius.
    const last = right > 0 ? (box.room - 1.5 - m[0]) / right - thick / 2 : Infinity, apart = max(2 * thick, min(wide * APART, (last - first) / 2));
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(box.sharp, 0, 0, box.sharp, -box.left * box.sharp, -box.top * box.sharp);
    pen.fillStyle = ink;
    for (let k = 0; k < 3; k++) {
      pen.globalAlpha = (calm.matches ? 0.75 : light(now - k * LATER)) * on;
      arc(m, way, first + k * apart, thick);
    }
  }

  // ── When it is drawn ── while a record plays and it can be seen; when it stops, the last of it dies away
  let on = 0, now = -0.4, frame = 0, waiting = 0, last = 0, ink = "";
  const playing = () => button.dataset.state === "playing" && !("changing" in button.dataset);
  function tick(time) {
    frame = 0;
    const passed = max(0, min(50, time - last)) / 1000; // A frame can bear a time from before it was asked for.
    last = time;
    if (playing()) on = min(1, on + passed / 0.5); else on = max(0, on - passed / 0.9);
    if (!on && !playing()) return void (canvas.remove(), now = -0.4);
    if (time - checked > 250) {
      checked = time;
      const own = button.getBoundingClientRect();
      away = unseen(own);
      if (box?.from !== own.left) box = null; // It has been carried.
    }
    see = away ? null : button.sight?.();
    if (!see) {
      if (place !== button.parentElement) canvas.remove(); // What is on it was seen elsewhere.
      return void (waiting = setTimeout(wake, 250));
    }
    if (!canvas.isConnected) {
      button.append(canvas);
      dye();
    }
    now += passed;
    draw(on);
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    clearTimeout(waiting);
    if (frame) return;
    if (calm.matches) return still();
    if (!on && !playing()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  // Without motion: they stand there while it plays.
  function still() {
    see = button.sight?.();
    if (!playing() || !see) return canvas.remove();
    button.append(canvas);
    dye();
    box = null;
    draw(1);
  }
  const dye = () => { ink = getComputedStyle(canvas).color; };
  new MutationObserver(wake).observe(button, { attributes: true, attributeFilter: ["data-state", "data-changing", "style"] });
  new MutationObserver(() => { dye(); if (calm.matches) still(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("resize", () => { box = null; if (calm.matches) still(); });
  calm.addEventListener("change", () => { canvas.remove(); wake(); });
}
