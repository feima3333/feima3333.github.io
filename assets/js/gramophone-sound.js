// The sound of the gramophone: plain arcs that leave the mouth of its horn one after another while a record plays, on the
// homepage and in the manuscript. Each goes out, and dies away by getting thinner, like the end of an engraved line.
// Whoever draws the gramophone says how it is seen: button.sight() gives a function that finds the place of a point of the
// model, [x, y, z] in centimetres, from the upper left corner of the button; or null while nothing should be drawn.
const MOUTH = { at: [16.14, 68.76, 11.03], out: [0.3229, 0.439, 0.8385], wide: 29.53 }; // Its middle, which way it faces, and its radius. Measured on the horn of the model.
// The coloured one on the ledge still has a smaller horn, and says so: button.sight().mouth. This goes when it gets the same.
export const SMALLER = { at: [12.38, 64.8, 7.85], out: [0.388, 0.31, 0.868], wide: 23.1 };
const EVERY = 0.9, LIFE = 2.7; // Seconds: from one to the next, and how long each is seen.

// Three to choose from. half: half of an arc, in radians. thick: at most, in radii of the mouth. ends: how much of it is pointed.
// round: flat circles before the mouth. The others are the rim itself, carried out of the horn (deep) and widened (wider), in its radii.
const LOOKS = {
  a: { half: 0.52, thick: 0.023, ends: 0.12, round: true, from: 0.06, reach: 0.78 },
  b: { half: 0.95, thick: 0.027, ends: 0.3, from: 0.09, deep: 0.8, wider: 0.32 },
  c: { half: 0.86, thick: 0.037, ends: 1, from: 0.02, deep: 0.92, wider: 0.3 },
};

const { sin, cos, hypot, min, max, atan2 } = Math;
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

  // ── Where they go ── out of the mouth as it is seen, on the side that it faces
  let see = null, box = null, place = null, checked = 0, away = false;
  function look() {
    const { at, out: ahead, wide: r } = see.mouth || MOUTH, out = unit(ahead), side = unit(cross([0, 1, 0], out)), up = cross(out, side);
    const from = (d, a, big) => see(at.map((x, i) => x + out[i] * d * r + (side[i] * cos(a) + up[i] * sin(a)) * big * r));
    const m = from(0, 0, 0), front = from(0.3, 0, 0), way = atan2(front[1] - m[1], front[0] - m[0]);
    const flat = (a) => { const [x, y] = from(0, a, 1); return [x - m[0], y - m[1]]; }, [s, u] = [flat(0), flat(Math.PI / 2)];
    const aim = atan2(u[0] * cos(way) + u[1] * sin(way), s[0] * cos(way) + s[1] * sin(way)); // Where on the rim that side is.
    const wide = max(hypot(...s), hypot(...u)), near = flat(aim)[0] * cos(way) + flat(aim)[1] * sin(way);
    return { m, way, aim, wide, near, from };
  }
  // The box goes around the mouth, as far as they do, but not beyond the window's edge.
  function measure({ m, wide }) {
    const own = button.getBoundingClientRect(), r = wide * 1.9 + 10;
    const left = Math.floor(m[0] - r), top = Math.floor(m[1] - r), high = Math.ceil(2 * r), room = root.clientWidth - own.left, sharp = min(devicePixelRatio || 1, 3);
    const across = Math.ceil(min(2 * r, room - left));
    box = { left, top, sharp, room, from: own.left, m };
    canvas.style.cssText = `left: ${left}px; top: ${top}px; width: ${across}px; height: ${high}px`;
    canvas.width = Math.round(across * sharp);
    canvas.height = Math.round(high * sharp);
  }
  const N = 24;
  // The middle of an arc that has gone s of its way.
  function line(one, { m, way, aim, wide, near, from }, s) {
    return Array.from({ length: 2 * N + 1 }, (_, k) => {
      const a = (k / N - 1) * one.half, r = near + (one.from + one.reach * s) * wide;
      return one.round ? [m[0] + cos(way + a) * r, m[1] + sin(way + a) * r] : from(one.from + one.deep * s, aim + a, 1 + one.wider * s);
    });
  }
  // left: how much of its thickness is left. What is taken off is taken off everywhere, so its ends draw in as it goes.
  function stroke(points, one, thick, left) {
    const edge = points.map(([x, y], k) => {
      const [a, b] = [points[max(0, k - 1)], points[min(2 * N, k + 1)]], long = hypot(b[0] - a[0], b[1] - a[1]) || 1, end = 1 - Math.abs(k / N - 1);
      const w = max(0, thick * (min(1, sin(min(1, end / one.ends) * Math.PI / 2) ** 0.7) - 1 + left)) / 2;
      return [x, y, ((a[1] - b[1]) / long) * w, ((b[0] - a[0]) / long) * w];
    });
    pen.beginPath();
    edge.forEach(([x, y, u, v]) => pen.lineTo(x + u, y + v));
    edge.reverse().forEach(([x, y, u, v]) => pen.lineTo(x - u, y - v));
    pen.fill();
  }
  function draw(on) {
    const seen = look(), one = LOOKS[root.dataset.wave] || LOOKS.c;
    if (place !== button.parentElement) { place = button.parentElement; box = null; dye(); }
    if (box && hypot(box.m[0] - seen.m[0], box.m[1] - seen.m[1]) > 6) box = null; // It has turned.
    if (!box) measure(seen);
    const thick = max(1.1, min(2.6, seen.wide * one.thick));
    // Where the window ends before, they go less far.
    const fits = (s) => max(...line(one, seen, s).map(([x]) => x)) < box.room - 2;
    let far = 1;
    if (!fits(1)) for (let k = 0, step = 0.5, s = 0; k < 7; k++, step /= 2) { if (fits(s + step)) s += step; far = s; }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(box.sharp, 0, 0, box.sharp, -box.left * box.sharp, -box.top * box.sharp);
    pen.fillStyle = ink;
    const leave = (s, left) => left > 0 && stroke(line(one, seen, s * (1.3 - 0.3 * s) * far), one, thick, left * on);
    if (calm.matches) return [0.1, 0.42, 0.74].forEach((s) => leave(s, 1 - s * 0.35));
    for (let k = Math.floor(now / EVERY); k >= 0 && now - k * EVERY < LIFE; k--) {
      const s = (now - k * EVERY) / LIFE;
      leave(s, between(0, 0.14, s) * (1 - between(0.3, 1, s)));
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
