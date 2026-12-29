// The sound of the gramophone: while a record plays, low waves go out through the paper from the mouth of its horn, on the
// homepage and in the manuscript. There is no ink in them. A wave is seen as a pressed letterhead is, by a light side and
// a dark side, and it is as deep as the record was loud when it left (assets/audio/loudness.json).
// Whoever draws the gramophone says how it is seen: button.sight() gives a function that finds the place of a point of the
// model, [x, y, z] in centimetres, from the upper left corner of the button; or null while nothing should be drawn.
// button.words(), where there is one, gives the boxes of the lines of text near it: the waves are gone before they get there.
const MOUTH = { at: [16.14, 68.76, 11.03], out: [0.3229, 0.439, 0.8385], wide: 29.53 }; // Its middle, which way it faces, and its radius. Measured on the horn of the model.

// In radii of the mouth: how far they go in a second, from one to the next, and how far in all. And how deep they are.
const PACE = 0.286, APART = 0.464, REACH = 1.45, DEEP = 1.105;
const DEPTH = (loud) => 0.85 + 0.8 * loud; // Between its quiet and its loud parts, 0 to 1.2. On the whole a record is at LOUD.
const LOUD = 0.38;
const PARTS = 512; // The way out is worked out in so many steps.
const FINE = 72; // And drawn with at most so many points to a radius: they are soft.
const CLEAR = [3, 30]; // Pixels from a line of text, where nothing is left of them and where they are whole.
const FACING = 0.63, SPREAD = 0.78; // Up and to the right, in radians, and how soon they are lost to the sides.
// The light comes from the upper right, as it does for the shadows of both pages. Red, green, blue, and how strong at most.
const PAPER = { light: [255, 253, 246, 191], dark: [60, 38, 4, 59] };
const CHARCOAL = { light: [255, 238, 208, 64], dark: [0, 0, 0, 150] };

const { sin, cos, hypot, min, max, floor, ceil, sqrt, PI } = Math;
const clear = (x) => max(0, min(1, x));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((x) => x / hypot(...a));

// How much is left of them on the way, and how much by the angle from where the horn faces, for its cosine from -1 to 1.
const LEFT = Float32Array.from({ length: PARTS + 1 }, (_, k) => clear((k / PARTS) * REACH / 0.12) * (1 - k / PARTS) ** 1.2);
const FACE = Float32Array.from({ length: 257 }, (_, k) => max(0, cos(Math.acos(k / 128 - 1) * SPREAD)) ** 1.6);

// Out of sight: hidden, off the screen, or under the player, which covers the gramophone on a phone.
export function unseen(box) {
  const over = document.querySelector(".player.is-shown")?.getBoundingClientRect();
  return !box.width || box.bottom < 0 || box.top > innerHeight || (!!over && over.left <= box.left && over.right >= box.right && over.top <= box.top && over.bottom >= box.bottom);
}

export function sound(button) {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
  canvas.className = "gramophone__sound";
  canvas.setAttribute("aria-hidden", "true");

  // ── The paper ── For every point of it that they reach: which part of the way it is on, and how much it turns to the light.
  let box = null, seen = null, image = null, points = null, parts = null, turns = null, count = 0, lines = [];
  function look(see) {
    const { at, out: ahead, wide: r } = MOUTH, out = unit(ahead), side = unit(cross([0, 1, 0], out)), up = cross(out, side);
    const m = see(at), from = (way) => { const [x, y] = see(at.map((p, i) => p + way[i] * r)); return [x - m[0], y - m[1]]; };
    return [m, from(side), from(up), from(out)].flat();
  }
  // The rim, carried out of the horn and widened: by far more than it was, and half as far ahead.
  const rim = ([mx, my, sx, sy, ux, uy, gx, gy], far, a) => [mx + gx * far / 2 + (sx * cos(a) + ux * sin(a)) * (1 + far), my + gy * far / 2 + (sy * cos(a) + uy * sin(a)) * (1 + far)];
  function measure() {
    const own = button.getBoundingClientRect(), all = [], room = root.clientWidth - own.left; // It ends with the window.
    for (let k = 0; k < 48; k++) for (const far of [0, REACH]) {
      const [x, y] = rim(seen, far, k / 24 * PI), c = ((x - seen[0]) * cos(FACING) - (y - seen[1]) * sin(FACING)) / hypot(x - seen[0], y - seen[1]);
      if (FACE[floor((c + 1) * 128)] > 0.02) all.push([x, y]);
    }
    const high = hypot(seen[4], seen[5]), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), pad = high * 0.12;
    const sharp = min(devicePixelRatio || 1, 2, FINE / high), left = floor(min(...xs) - pad), top = floor(min(...ys) - pad);
    const w = floor((min(max(...xs) + pad, room) - left) * sharp), h = ceil((min(max(...ys) + pad, seen[1] + high * 1.35) - top) * sharp);
    box = { left, top, sharp, from: own.left, at: seen, pad: pad * 0.8 };
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = `left: ${left}px; top: ${top}px; width: ${w / sharp}px; height: ${h / sharp}px`;
    image = pen.createImageData(w, h);
    points = new Uint32Array(w * h);
    parts = new Uint16Array(w * h);
    turns = new Float32Array(w * h);
    lines = (button.words?.() || []).map((one) => [one.left - own.left, one.top - own.top, one.right - own.left, one.bottom - own.top])
      .filter(([l, t, r, b]) => r > left - CLEAR[1] && b > top - CLEAR[1] && l < left + w / sharp + CLEAR[1] && t < top + h / sharp + CLEAR[1]);
  }
  // How much these lines leave of them at a point: from 0 to 1.
  function free(lines, x, y) {
    let near = CLEAR[1];
    for (const [l, t, r, b] of lines) near = min(near, hypot(max(l - x, 0, x - r), max(t - y, 0, y - b)));
    const k = clear((near - CLEAR[0]) / (CLEAR[1] - CLEAR[0]));
    return k * k * (3 - 2 * k);
  }
  function survey() {
    if (!box || [0, 1].some((i) => Math.abs(seen[i] - box.at[i]) > box.pad / 2) || [2, 3, 4, 5, 6, 7].some((i) => Math.abs(seen[i] - box.at[i]) > box.pad / 4)) measure();
    const [mx, my, sx, sy, ux, uy, gx, gy] = seen, { left, top, sharp } = box, { width: w, height: h } = canvas, high = hypot(ux, uy), det = sx * uy - sy * ux;
    // The far of a point is where the carried rim passes through it: one root of a square, in the measure of the mouth.
    const Gx = (gx * uy - gy * ux) / det / 2, Gy = (gy * sx - gx * sy) / det / 2, a = Gx * Gx + Gy * Gy - 1, way = new Float32Array(w * h);
    for (let j = 0, i = 0; j < h; j++) for (let k = 0, y = top + (j + 0.5) / sharp - my; k < w; k++, i++) {
      const x = left + (k + 0.5) / sharp - mx, p = (x * uy - y * ux) / det + Gx, q = (y * sx - x * sy) / det + Gy, b = p * Gx + q * Gy;
      way[i] = (b - sqrt(max(0, b * b - a * (p * p + q * q)))) / a - 1;
    }
    image.data.fill(0);
    count = 0;
    const deep = 3.4 * DEEP * max(min(1, high / 43), high / 58) * sharp, lightX = 0.62 * deep, lightY = 0.78 * deep, // As steep at any size.
      aimX = cos(FACING), aimY = -sin(FACING);
    for (let j = 0; j < h - 1; j++) for (let k = 0, y = top + (j + 0.5) / sharp - my, low = clear((1.35 - y / high) / 0.75), by = lines.filter(([, t, , b]) => y + my > t - CLEAR[1] && y + my < b + CLEAR[1]); k < w - 1; k++) {
      const i = j * w + k, far = way[i];
      if (far <= 0 || far >= REACH) continue;
      const x = left + (k + 0.5) / sharp - mx, face = FACE[floor(((x * aimX + y * aimY) / sqrt(x * x + y * y) + 1) * 128)] * low * (by.length ? free(by, x + mx, y + my) : 1);
      if (face < 0.004) continue;
      points[count] = i * 4;
      parts[count] = far / REACH * PARTS;
      turns[count++] = face * ((way[i + 1] - far) * lightX - (way[i + w] - far) * lightY);
    }
  }

  // ── The waves ── gone: how far the first of the sound is by now. sent: how deep it was, by where it left.
  const sent = new Float32Array(1024), HUNDRED = 100, height = new Float32Array(PARTS + 1), slope = new Float32Array(PARTS + 1);
  let gone = 0;
  function send(passed, deep) {
    const before = floor(gone * HUNDRED);
    gone += PACE * passed;
    for (let k = before + 1; k <= floor(gone * HUNDRED); k++) sent[k & 1023] = deep;
  }
  // How loud the record was so many seconds ago, 0 to 1.2, and 0 when nothing plays: for whatever else moves with it.
  button.hum = (ago = 0) => on * max(0, sent[floor((gone - PACE * ago) * HUNDRED) & 1023] - DEPTH(0)) / 0.8;
  function draw(on) {
    for (let k = 0; k <= PARTS; k++) {
      const far = k / PARTS * REACH, left = (gone - far) * HUNDRED, i = floor(left), c = cos(2 * PI * (gone - far) / APART), next = sent[min(i + 1, floor(gone * HUNDRED)) & 1023];
      height[k] = i < 0 ? 0 : (c > 0 ? c : 0.35 * c) * (sent[i & 1023] + (next - sent[i & 1023]) * (left - i));
    }
    const at = (k) => height[max(0, min(PARTS, k))], round = (k) => at(k - 4) + 2 * at(k - 2) + 3 * at(k) + 2 * at(k + 2) + at(k + 4);
    for (let k = 0; k <= PARTS; k++) slope[k] = (round(k + 2) - round(k - 2)) * PARTS / (36 * REACH) * LEFT[k] * on;
    const { light, dark } = tone, d = image.data;
    for (let n = 0; n < count; n++) {
      const lit = turns[n] * slope[parts[n]], i = points[n], [r, g, b, most] = lit > 0 ? light : dark;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = min(1, lit > 0 ? lit : -lit) * most;
    }
    pen.putImageData(image, 0, 0);
  }

  // ── The record ── how loud it is there, five times a second
  let measured = null, loud = LOUD;
  async function listen() {
    measured = {};
    try {
      const all = await (await fetch("assets/audio/loudness.json?v=111")).json();
      for (const [name, text] of Object.entries(all)) measured[name] = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    } catch { /* They are all as deep, then. */ }
  }
  function heard() {
    const { name, at } = button.records?.heard?.() || {}, one = measured?.[name];
    if (!one) return LOUD; // It has not been measured.
    const k = at * 5, a = one[floor(k)] ?? 0, b = one[floor(k) + 1] ?? a;
    return (a + (b - a) * (k % 1)) / 200;
  }

  // ── When it is drawn ── while a record plays and it can be seen; when it stops, the paper lies flat again
  let on = 0, frame = 0, waiting = 0, last = 0, checked = 0, away = false, place = null, tone = PAPER;
  const playing = () => button.dataset.state === "playing" && !("changing" in button.dataset);
  const dye = () => { tone = root.dataset.theme === "dark" && !button.closest("#manuscript") ? CHARCOAL : PAPER; };
  // Puts the canvas there, and works the paper out again where the gramophone has turned or was carried: true if it did.
  function lay(see) {
    if (place !== button.parentElement || !canvas.isConnected) {
      place = button.parentElement;
      box = null;
      button.prepend(canvas); // It is under the gramophone.
      dye();
    }
    const now = look(see);
    if (box && seen.every((x, i) => Math.abs(x - now[i]) < 0.3)) return;
    seen = now;
    survey();
    return true;
  }
  function tick(time) {
    if (time - last < 12 && time >= last) return void (frame = requestAnimationFrame(tick)); // Sixty times a second is enough.
    frame = 0;
    const passed = max(0, min(50, time - last)) / 1000; // A frame can bear a time from before it was asked for.
    last = time;
    on = playing() ? min(1, on + passed / 0.4) : max(0, on - passed / 1.2);
    if (!on && !playing()) return void (canvas.remove(), sent.fill(0));
    if (time - checked > 250) {
      checked = time;
      const own = button.getBoundingClientRect();
      away = unseen(own);
      if (box?.from !== own.left) box = null; // It has been carried.
    }
    const see = away ? null : button.sight?.();
    if (!see) {
      if (place !== button.parentElement) canvas.remove(); // What is on it was seen elsewhere.
      return void (waiting = setTimeout(wake, 250));
    }
    lay(see);
    loud += (heard() - loud) * min(1, passed * 6);
    send(passed, playing() ? DEPTH(loud) : 0);
    draw(on);
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    clearTimeout(waiting);
    if (frame) return;
    if (calm.matches) return still();
    if (!on && !playing()) return;
    if (!measured) listen();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  // Without motion: they stand there while it plays.
  function still(anew) {
    clearTimeout(waiting);
    if (!playing()) return void (canvas.remove(), sent.fill(0));
    waiting = setTimeout(still, 250); // It may be carried, or go over to the other page.
    const own = button.getBoundingClientRect(), see = own.width ? button.sight?.() : null;
    if (!see) return void canvas.remove();
    if (box?.from !== own.left) box = null;
    gone = 2.05;
    sent.fill(DEPTH(LOUD));
    if (lay(see) || anew) draw(1);
  }
  new MutationObserver(wake).observe(button, { attributes: true, attributeFilter: ["data-state", "data-changing", "style"] });
  new MutationObserver(() => { dye(); if (calm.matches) still(true); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("resize", () => { box = null; if (calm.matches) still(); });
  calm.addEventListener("change", () => {
    cancelAnimationFrame(frame);
    clearTimeout(waiting);
    canvas.remove();
    sent.fill(0);
    on = frame = 0;
    box = null;
    wake();
  });
}
