// The sound of the gramophone: a few lines of a burin that leave the mouth of its horn while a record plays, on the
// homepage and in the manuscript. A line has one colour, and fades as an engraved one does: it grows thinner and breaks.
// Whoever draws the gramophone says how it is seen: button.sight() gives a function that finds the place of a point of the
// model, [x, y, z] in centimetres, from the upper left corner of the button; or null while nothing should be drawn.
// How loud the music is comes from loudness.json and the time of the player (button.heard), not from the player's sound:
// listening in could silence it on an iPhone.
const MOUTH = { at: [12.38, 64.8, 7.85], out: [0.388, 0.31, 0.868], wide: 23.1 }; // Its middle, which way it faces, and its radius. Measured on the horn of the model.
const REACH = 2.35; // The lines end within so many radii.
const STEP = 8, SIGNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; // loudness.json: letters a second, from quiet to loud.

const TURN = 2 * Math.PI, { sin, cos, hypot, min, max, PI } = Math;
const between = (from, to, x) => { const t = max(0, min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const add = (a, ...more) => more.reduce((sum, [b, by]) => sum.map((x, i) => x + b[i] * by), a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((x) => x / hypot(...a));
const OUT = unit(MOUTH.out), SIDE = unit(cross([0, 1, 0], OUT)), UP = cross(OUT, SIDE), WIDE = MOUTH.wide;
// a: around the mouth, r: from its middle, d: in front of it.
const about = (a, r, d) => add(MOUTH.at, [OUT, d], [SIDE, cos(a) * r], [UP, sin(a) * r]);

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

  // ── How loud it is ──
  let notes = null;
  const fetched = () => (notes ||= fetch(new URL(`../audio/loudness.json${new URL(import.meta.url).search}`, import.meta.url)).then((answer) => answer.json()).then((all) => (notes = all)).catch(() => (notes = {})));
  let now = 0;
  // ago: so many seconds back, for what left the horn then.
  function loud(ago = 0) {
    const { name, time } = button.heard?.() || {}, letters = notes?.[name];
    if (!letters) return 0.5 + 0.28 * sin((now - ago) * 1.9) + 0.14 * sin((now - ago) * 0.83 + 1);
    const x = max(0, min(letters.length - 1.001, (time - ago) * STEP)), i = Math.floor(x), at = (k) => SIGNS.indexOf(letters[k]) / (SIGNS.length - 1);
    return at(i) + (at(i + 1) - at(i)) * (x - i);
  }

  // ── The lines ──
  let see = null, dot = 1, ring = null, lead = [1, 0];
  // How a line stands to the mouth as it is seen: 1 on its rim, less inside.
  function outside([x, y]) {
    const [m, [a, b], [c, d], whole] = ring, u = x - m[0], v = y - m[1];
    return hypot((u * d - v * c) / whole, (v * a - u * b) / whole);
  }
  // Towards where the horn faces, and a little upwards: 1 there, 0 behind.
  const ahead = ([x, y]) => {
    const u = x - ring[0][0], v = y - ring[0][1], l = hypot(u, v) || 1;
    return (1 + (u * lead[0] + v * lead[1]) / l) / 2;
  };
  // One stroke: points with the width it has there. It is left out where it has none.
  function cut(points) {
    let run = [];
    const end = () => {
      if (run.length > 2) {
        const edge = (by) => run.map(([x, y, w], i) => {
          const [a, b] = [run[max(0, i - 1)], run[min(run.length - 1, i + 1)]], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [x - ((b[1] - a[1]) / l) * w * by, y + ((b[0] - a[0]) / l) * w * by];
        });
        [...edge(0.5), ...edge(-0.5).reverse()].forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
        pen.closePath();
      }
      run = [];
    };
    for (const p of points) if (p[2] > 0.05) run.push(p); else end();
    end();
  }
  // Uneven from 0 to 1 along a line, and never twice the same.
  const uneven = (x, seed) => 0.5 + (sin(x * 3 + seed) + sin(x * 7 + seed * 2.3) + sin(x * 13 + seed * 4.1)) / 6;

  const looks = {
    // Rings that leave the horn one after another. A loud note sends a strong one, which goes on for longer.
    1: { state: [], draw(on) {
      const rings = this.state, last = rings.at(-1), since = last ? now - last.born : 9, rise = loud() - loud(0.35);
      if (on === 1 && (since > 1.35 || (since > 0.75 && rise > 0.12))) rings.push({ born: now, loud: loud(), seed: Math.random() * 99 });
      while (rings.length && now - rings[0].born > 4) rings.shift();
      for (const one of rings) {
        const p = (now - one.born) / 4, strong = 0.4 + 0.75 * one.loud, r = WIDE * (1.02 + 1.05 * p), d = 20 * p;
        const wide = dot * strong * between(0, 0.1, p) * (1 - p) ** 0.8 * on;
        for (const [more, by, short] of [[0, 1, 0], [1.1, 0.5, 0.22]]) cut(Array.from({ length: 121 }, (_, k) => {
          const a = (k / 120) * TURN, at = see(about(a, (r + more) * (1 + 0.008 * sin(3 * a + one.seed) + 0.005 * sin(5 * a - one.seed)), d));
          const gaps = between(p * 0.95 - 0.12 + short, p * 0.95 + 0.2 + short, uneven(a, one.seed + more));
          return [...at, wide * by * gaps * between(1.03, 1.22, outside(at)) * between(0.2 + short, 0.9, ahead(at))];
        }));
      }
    } },
    // A veil of thin threads, side by side like the lines of a stave, that leaves the rim and rises as the steam does.
    2: { draw(on) {
      const MANY = 9;
      for (let k = 0; k < MANY; k++) {
        const v = 1 - (k / (MANY - 1)) * 2, rim = (0.34 - 0.3 * v) * PI, long = 1 - 0.14 * v * v - 0.06 * sin(k * 2.7);
        cut(Array.from({ length: 91 }, (_, i) => {
          const s = i / 90, l = loud(s * 2.8), free = between(-0.1, 0.55, s);
          const wave = (0.8 + 5.2 * l) * s ** 0.7 * sin(TURN * (1.15 * s - 0.17 * now) + v * 0.5) + 0.9 * s * sin(TURN * (2.4 * s - 0.26 * now) + v * 1.1);
          // First each has its own place on the rim. Then they draw together, lean out and turn back over the horn.
          const spread = v * WIDE * (0.4 - 0.16 * s) * (1 + 0.4 * sin(TURN * (0.75 * s - 0.11 * now) + 1)), r = WIDE * (1 + 0.5 * s);
          const x = r * cos(rim) + (WIDE * (0.72 + 0.35 * sin(PI * s) - 0.62 * s * s) + spread - r * cos(rim)) * free + wave;
          const y = r * sin(rim) + (WIDE * (0.62 + 1.6 * s) - spread * 0.3 - r * sin(rim)) * free + wave * 0.12;
          const at = see(add(MOUTH.at, [OUT, 6 * s], [SIDE, x], [UP, y]));
          return [...at, dot * 0.7 * on * (0.55 + 0.55 * l) * between(0.99, 1.12, outside(at)) * between(1, 0.3, s / long) * (0.75 + 0.25 * sin(s * 7 + k * 1.9 - now * 0.7))];
        }));
      }
    } },
    // Short cuts around the mouth, long and short by turns, as an engraver shows light. They glimmer outwards with the music.
    3: { draw(on) {
      const MANY = 60;
      for (let k = 0; k < MANY; k++) {
        const a = (k / MANY) * TURN, own = 0.5 + 0.5 * sin(k * 78.233), parts = k % 2 ? [[1.13, 1.28]] : [[1.13, 1.38], [1.47, 1.63]];
        parts.forEach(([from, to], row) => {
          const l = loud(0.1 + row * 0.35 + own * 0.1), glimmer = between(0.12, 0.95, 0.12 + 0.75 * l - 0.12 * row + 0.34 * sin(now * 1.7 - row * 1.4 + k * 2.4));
          cut(Array.from({ length: 9 }, (_, i) => {
            const x = i / 8, r = WIDE * (from + (to - from) * x * (0.6 + 0.4 * glimmer) + 0.04 * own), at = see(about(a, r, (r - WIDE) * 0.42));
            return [...at, dot * 0.8 * on * glimmer * between(0, 0.25, x + 0.06) * between(1.06, 0.4, x) * between(1.02, 1.14, outside(at)) * between(0.08, 0.6, ahead(at))];
          }));
        });
      }
    } },
  };

  // ── Where it is drawn ── over the gramophone, as far as the lines go, but not beyond the window's edge
  let box = null, checked = 0, away = false;
  function measure() {
    const own = button.getBoundingClientRect(), m = see(MOUTH.at), r = hypot(...see(about(PI / 2, WIDE, 0)).map((x, i) => x - m[i])) * REACH;
    const left = Math.floor(m[0] - r), top = Math.floor(m[1] - r), wide = Math.ceil(min(2 * r, root.clientWidth - own.left - left)), high = Math.ceil(2 * r), sharp = min(devicePixelRatio || 1, 3);
    box = { left, top, sharp, from: own.left };
    canvas.style.cssText = `left: ${left}px; top: ${top}px; width: ${wide}px; height: ${high}px`;
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(high * sharp);
  }
  let place = null;
  function draw(on) {
    if (place !== button.parentElement) { place = button.parentElement; box = null; dye(); }
    if (!box) measure();
    const m = see(MOUTH.at), [e, f, g] = [about(0, WIDE, 0), about(PI / 2, WIDE, 0), about(0, 0, WIDE)].map((p) => see(p).map((x, i) => x - m[i]));
    ring = [m, e, f, e[0] * f[1] - e[1] * f[0]];
    lead = [g[0], g[1] - hypot(...f) * 0.45];
    const l = hypot(...lead);
    lead = lead.map((x) => x / l);
    dot = max(1.05, min(2, 0.6 + (hypot(...f) / WIDE) * 0.42)); // Pixels: the widest of a line.
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.setTransform(box.sharp, 0, 0, box.sharp, -box.left * box.sharp, -box.top * box.sharp);
    pen.fillStyle = ink;
    pen.beginPath();
    (looks[root.dataset.sound] || looks[1]).draw(on);
    pen.fill();
  }

  // ── When it is drawn ── while a record plays and it can be seen; when it stops, the last of it dies away
  let on = 0, frame = 0, waiting = 0, last = 0, ink = "";
  const playing = () => button.dataset.state === "playing" && !("changing" in button.dataset);
  function tick(time) {
    frame = 0;
    const passed = min(50, time - last) / 1000;
    last = time;
    if (playing()) on = min(1, on + passed / 0.5); else on = max(0, on - passed / 1.3);
    if (!on) return canvas.remove();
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
    now = 3;
    looks[1].state = [0.5, 1.4, 2.3].map((born, i) => ({ born, loud: 0.8, seed: 7 * i }));
    draw(1);
  }
  const dye = () => { ink = getComputedStyle(canvas).color; };
  new MutationObserver(() => { if (playing()) fetched(); wake(); }).observe(button, { attributes: true, attributeFilter: ["data-state", "data-changing", "style"] });
  new MutationObserver(() => { dye(); if (calm.matches) still(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("resize", () => { box = null; if (calm.matches) still(); });
  calm.addEventListener("change", () => { canvas.remove(); wake(); });
}
