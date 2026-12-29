// The draggable figure on the publications page: how long the network was pre-trained, against when fine-tuning
// gets halfway (t0) and when it stops early. page-turn.js mounts it when that page is swapped in.
import { DATA } from "./transfer-figure-data.js?v=110";

export function mount(root) {
  if (!root || "mounted" in root.dataset) return;
  root.dataset.mounted = "";
  const say = root.querySelector("[data-say]"), svg = root.querySelector("[data-plot]"), range = root.querySelector(".tf__range"), drag = root.querySelector(".tf__drag");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const TOP = { y: 56, h: 200 }, LOW = { y: 354, h: 280 }, LEFT = 46, RIGHT = 14;
  const NAMES = { pixels: "random pixels", labels: "real images" };
  const HALF = 0.55; // Halfway from chance (10%) to 100%, where the fitted sigmoid has its t0.
  const XMAX = 60, YMAX = 70;
  let task = "pixels", view = "both", index = 5, used = false, width = 0, frame = 0, clock = 0;
  let scale = null;
  let shown = null; // What is on screen. Its k eases from one run to the next, and everything else is read off at that k.

  // Two labels have two places each, so that the handle at rest does not stand on them. side is the place they are in.
  const labels = { t0: { side: true, alpha: 1, wait: 0 }, t0Band: { side: false, alpha: 1, wait: 0 } };

  const runs = () => DATA[task];
  const seen = (key) => view === "both" || view === key;
  const lead = () => (view === "t0" ? "t0" : "stop"); // The headline and the handle follow early stopping, unless only t0 is shown.
  // Repeats of the same from-scratch run spread this far, so a smaller difference says nothing.
  const level = (run, key) => {
    const [low, high] = DATA.scratch[key];
    return Math.abs(runs()[0][key] - run[key]) <= high - low;
  };
  const plural = (n) => n + (n === 1 ? " epoch" : " epochs");
  const mix = (a, b, e) => a + (b - a) * e;
  const stateOf = (run) => ({ k: run.k, stop: run.stop, t0: run.t0, curve: run.acc.map((a, t) => [t, a]) });

  // The drawing at any k, also between two runs. The two curves are matched stage by stage, start to t0 and t0 to
  // the end, and each point slides sideways to its partner. So the curve always ends at the early stopping dot.
  function stateAt(k) {
    const list = runs(), i = list.findIndex((run) => run.k >= k), b = stateOf(list[i]);
    if (b.k === k) return b;
    const a = stateOf(list[i - 1]), e = (k - a.k) / (b.k - a.k);
    const stage = (s, t) => (t < s.t0 ? t / s.t0 : 1 + (t - s.t0) / (s.stop - s.t0));
    const point = (s, u) => {
      const t = u < 1 ? u * s.t0 : s.t0 + (u - 1) * (s.stop - s.t0), n = Math.min(Math.floor(t), s.curve.length - 2);
      return [t, mix(s.curve[n][1], s.curve[n + 1][1], t - n)];
    };
    const stages = [...a.curve.map(([t]) => stage(a, t)), ...b.curve.map(([t]) => stage(b, t))].sort((u, v) => u - v);
    const curve = stages.map((u) => {
      const p = point(a, u), q = point(b, u);
      return [mix(p[0], q[0], e), mix(p[1], q[1], e)];
    });
    return { k, stop: mix(a.stop, b.stop, e), t0: mix(a.t0, b.t0, e), curve };
  }

  // A ruled pencil line: two passes that wander by less than a pixel. Only axes and hatching wander, never data.
  function noise(seed) { const v = Math.sin(seed * 127.1) * 43758.5; return v - Math.floor(v) - 0.5; }
  function pencil(x1, y1, x2, y2, seed, passes = 2) {
    let d = "";
    for (let p = 0; p < passes; p++) {
      const n = (i) => noise(seed * 9 + p * 31 + i) * 1.5;
      d += `M${x1 + n(1)} ${y1 + n(2)}Q${(x1 + x2) / 2 + n(3)} ${(y1 + y2) / 2 + n(4)} ${x2 + n(5)} ${y2 + n(6)}`;
    }
    return d;
  }
  const line = (points) => "M" + points.map((p) => p.map((v) => v.toFixed(2)).join(" ")).join("L");
  const text = (x, y, body, kind = "", anchor = "start") => `<text x="${x}" y="${y}" class="${kind}" text-anchor="${anchor}">${body}</text>`;

  function draw() {
    if (!width) return;
    const list = runs(), base = stateOf(list[0]), now = shown, kmax = list[list.length - 1].k;
    const inner = width - LEFT - RIGHT;
    const x = (t) => LEFT + (t / XMAX) * inner, y = (a) => TOP.y + (1 - a) * TOP.h;
    const kx = (k) => LEFT + 10 + (k / kmax) * (inner - 20), ty = (t) => LOW.y + (1 - t / YMAX) * LOW.h;
    const pts = (s) => s.curve.map(([t, a]) => [x(t), y(a)]);
    const full = (s) => [...pts(s), [x(XMAX), y(s.curve[s.curve.length - 1][1])]];
    let out = "";

    // Upper plot: the two training curves, hatched between.
    const between = line([...full(base), ...full(now).reverse()]) + "Z";
    let hatch = "";
    for (let i = 0, step = 7; i * step < inner + TOP.h; i++) hatch += pencil(LEFT + i * step, TOP.y, LEFT + i * step - TOP.h, TOP.y + TOP.h, i + 3, 1);
    out += `<clipPath id="tf-gap"><path d="${between}" clip-rule="evenodd"/></clipPath><path class="hatch" clip-path="url(#tf-gap)" d="${hatch}"/>`;
    out += `<path class="pencil" d="${pencil(LEFT, TOP.y, LEFT, TOP.y + TOP.h, 1) + pencil(LEFT, TOP.y + TOP.h, LEFT + inner, TOP.y + TOP.h, 2)}"/>`;
    for (const a of [0, 0.5, 1]) out += text(LEFT - 8, y(a) + 5, a * 100 + (a === 1 ? "%" : ""), "", "end");
    for (const t of [0, 20, 40, 60]) out += text(x(t), TOP.y + TOP.h + 20, t, "", "middle");
    out += text(LEFT + inner, TOP.y + TOP.h + 42, "fine-tuning epochs", "axis", "end") + text(0, TOP.y - 20, "training accuracy", "axis");
    out += `<path class="scratch" d="${line(pts(base))}"/>`;
    const at = (s, a) => x(s.curve.find(([, v]) => v >= a)[0]);
    const later = now.t0 > base.t0;
    const top = TOP.y - 13, a = x(now.stop), b = x(base.stop);
    if (seen("stop")) out += `<path class="pencil" d="M${b} ${y(1) - 6}V${top - 4}"/><circle cx="${b}" cy="${y(1)}" r="3.6" style="fill:var(--ink)"/>`;
    if (now.k > 0) {
      out += `<path class="tuned" d="${line(pts(now))}"/>`;
      if (seen("stop")) out += `<path class="pencil" d="M${a} ${y(1) - 6}V${top - 4}"/><circle class="dot" cx="${a}" cy="${y(1)}" r="4.2"/>`;
      // One arrow from scratch to pre-trained for each milestone: early stopping above the curves, halfway between them.
      const arrow = (key, y, kind) => {
        if (!seen(key) || level(now, key)) return "";
        const from = x(base[key]), to = x(now[key]), way = Math.sign(from - to), tip = to + 2 * way, count = Math.round(Math.abs(Math.round(base[key]) - Math.round(now[key])));
        let mark = Math.abs(from - to) > 10 ? `<path class="tuned ${kind}" style="stroke-width:1.5" d="M${from} ${y}L${tip} ${y}M${tip + 6 * way} ${y - 4}L${tip} ${y}L${tip + 6 * way} ${y + 4}"/>` : "";
        if (key === "stop" || Math.abs(from - to) > 86) mark += text((from + to) / 2, y - 10, plural(count), "name hot " + kind, "middle");
        return mark;
      };
      out += arrow("stop", top, "") + arrow("t0", y(HALF), "is-half");
      const side = [0.3, 0.4, 0.7, 0.8, 0.9].find((level) => at(now, level) - LEFT >= 92); // The lowest place with room on the left.
      if (later) out += text(at(now, 0.32) + 12, y(0.32) + 5, "pre-trained", "name hot");
      else if (!side) out += text(at(now, 0.86) + 12, y(0.86) + 5, "pre-trained", "name hot");
      else out += text(at(now, side) - 14, y(side), "pre-trained", "name hot", "end");
    }
    out += later ? text(at(base, 0.3) - 14, y(0.3), "from scratch", "name", "end") : text(at(base, 0.24) + 14, y(0.24) + 5, "from scratch", "name");

    // Lower plot: both milestones for every checkpoint, each with its own band from scratch. The points are the handle.
    const band = (key, kind) => {
      if (!seen(key)) return "";
      const [low, high] = DATA.scratch[key];
      let lines = "";
      for (let i = 0; i * 7 < inner + 20; i++) lines += pencil(LEFT + i * 7, ty(high), LEFT + i * 7 - 12, ty(low), i + 60, 1);
      return `<clipPath id="tf-${key}"><path d="M${LEFT} ${ty(high)}H${LEFT + inner}V${ty(low)}H${LEFT}Z"/></clipPath><path class="hatch ${kind}" clip-path="url(#tf-${key})" d="${lines}"/>`;
    };
    out += band("stop", "is-stop") + band("t0", "is-half");
    out += `<path class="pencil" d="${pencil(LEFT, LOW.y, LEFT, LOW.y + LOW.h, 5) + pencil(LEFT, LOW.y + LOW.h, LEFT + inner, LOW.y + LOW.h, 6)}"/>`;
    for (const t of [0, 20, 40, 60]) out += text(LEFT - 8, ty(t) + 5, t, "", "end");
    for (let k = 0; k <= kmax; k += kmax > 20 ? 10 : 5) out += text(kx(k), LOW.y + LOW.h + 20, k, "", "middle");
    out += text(LEFT + inner, LOW.y + LOW.h + 42, "pre-training epochs", "axis", "end");
    out += text(0, LOW.y - 20, "fine-tuning epochs", "axis");
    const hx = kx(now.k), hy = ty(now[lead()]);
    out += `<path class="pencil" d="M${hx} ${hy + 9}V${LOW.y + LOW.h}"/>`;
    const places = task === "pixels"
      ? { stop: [9.2, 63], t0: labels.t0.side ? [9.4, 11] : [2, 11], stopBand: [3, 54.5], t0Band: labels.t0Band.side ? [7.4, 34] : [18, 34.5, "end"] }
      : { stop: [1, 60], t0: labels.t0.side ? [21, 13] : [3, 32], stopBand: [40, 54.5, "end"], t0Band: [40, 45, "end"] };
    const put = ([k, t, anchor], body, kind, alpha = 1) => `<g opacity="${alpha}">${text(kx(k), ty(t) + 5, body, "name hot " + kind, anchor)}</g>`;
    const zero = 't<tspan dy="4" style="font-size:12px">0</tspan>';
    if (seen("stop")) out += put(places.stop, "early stopping", "") + put(places.stopBand, "from scratch", "");
    if (seen("t0")) out += put(places.t0, "halfway, " + zero, "is-half", labels.t0.alpha) + put(places.t0Band, "from scratch", "is-half", labels.t0Band.alpha);
    for (const [key, kind] of [["t0", "is-half"], ["stop", ""]]) {
      if (!seen(key)) continue;
      out += `<path class="tuned ${kind}" d="${line(list.map((r) => [kx(r.k), ty(r[key])]))}"/>`;
      for (const r of list) out += `<circle class="dot ${kind}" cx="${kx(r.k)}" cy="${ty(r[key])}" r="2.6"/>`;
    }
    out += `<circle class="ring" cx="${hx}" cy="${hy}" r="14"/>`;
    if (seen("t0")) out += `<circle class="grip is-half" cx="${hx}" cy="${ty(now.t0)}" r="${view === "t0" ? 8 : 6.5}"/>`;
    if (seen("stop")) out += `<circle class="grip" cx="${hx}" cy="${hy}" r="8"/>`;
    if (!used) out += text(hx, hy + 36, "drag", "name hot", "middle") + `<path class="tuned" d="M${hx - 21} ${hy + 27}l-4 4.5 4 4.5M${hx + 21} ${hy + 27}l4 4.5-4 4.5"/>`;
    svg.innerHTML = out;
    scale = { kx, kmax };
  }

  // The headline in parts: the words before the result, the result, and the words after it.
  function sentence() {
    const run = runs()[index], base = runs()[0], key = lead(), name = key === "t0" ? "halfway" : "early stopping";
    const now = Math.round(run[key]), before = Math.round(base[key]);
    if (!run.k) return [`Without pre-training, ${name} comes at `, "epoch " + now, "."];
    const start = `After ${plural(run.k)} on ${NAMES[task]}, ${name} comes `;
    if (level(run, key)) return [start + "at ", "about the same epoch", " as from scratch."];
    return [start, plural(Math.abs(before - now)), ` ${now < before ? "sooner" : "later"}, at ${now} instead of ${before}.`];
  }

  // The shape of the lower curve in words, for a screen reader.
  function shape() {
    const list = runs(), first = list[0], end = list[list.length - 1];
    const of = (key) => {
      const best = list.reduce((a, b) => (b[key] < a[key] ? b : a));
      const say = (r) => `${Math.round(r[key])} after ${plural(r.k)}`;
      return `${Math.round(first[key])} without pre-training, ${best === end ? "" : say(best) + ", "}${say(end)}`;
    };
    return [seen("stop") && `Early stopping epoch: ${of("stop")}.`, seen("t0") && `Halfway epoch: ${of("t0")}.`].filter(Boolean).join(" ");
  }

  function show(instant) {
    const words = sentence();
    const strong = document.createElement("b");
    strong.textContent = words[1];
    if (lead() === "t0") strong.className = "is-half";
    say.replaceChildren(words[0], strong, words[2]);
    range.max = runs().length - 1;
    range.value = index;
    range.setAttribute("aria-valuetext", say.textContent);
    root.querySelector("#tf-shape").textContent = shape();
    if (instant || still.matches || !shown) {
      cancelAnimationFrame(frame);
      frame = 0;
      shown = stateAt(runs()[index].k);
      settleLabels(Infinity);
      draw();
    } else if (!frame) {
      clock = 0;
      frame = requestAnimationFrame(chase);
    }
  }

  // A label changes places by fading out in one and in at the other, and only once the handle has kept to one side for
  // a moment, so a drag back and forth leaves it alone. Tells whether both labels have come to rest.
  function settleLabels(passed) {
    const k = runs()[index].k, wanted = { t0: k < (task === "pixels" ? 9 : 18), t0Band: task === "pixels" && k > 12 };
    for (const key in labels) {
      const label = labels[key];
      label.wait = label.wanted === wanted[key] ? label.wait + passed : 0;
      label.wanted = wanted[key];
      if (passed === Infinity) Object.assign(label, { side: label.wanted, alpha: 1 });
      else if (label.side === label.wanted || label.wait < 150) label.alpha = Math.min(1, label.alpha + passed / 120);
      else {
        label.alpha = Math.max(0, label.alpha - passed / 120);
        if (!label.alpha) label.side = label.wanted;
      }
    }
    return Object.values(labels).every((label) => label.side === label.wanted && label.alpha === 1);
  }

  // One loop runs until the drawing has reached the chosen run and its labels are at rest. A new choice only moves
  // the goal: a fast drag makes one on nearly every frame, and an animation that began again each time would never
  // get anywhere.
  function chase(time) {
    const list = runs(), goal = list[index].k, gap = goal - shown.k;
    const passed = clock ? Math.min(50, Math.max(0, time - clock)) : 16;
    clock = time;
    const near = still.matches || Math.abs(gap) < list[list.length - 1].k / 2000;
    shown = stateAt(near ? goal : shown.k + gap * (1 - Math.exp(-passed / 40)));
    const rested = settleLabels(still.matches ? Infinity : passed);
    draw();
    frame = near && rested ? 0 : requestAnimationFrame(chase);
  }

  function choose(i) {
    if (i === index) return;
    index = i;
    used = true;
    show();
  }
  function follow(event) {
    const { kx, kmax } = scale, px = event.clientX - svg.getBoundingClientRect().left;
    const k = ((px - kx(0)) / (kx(kmax) - kx(0))) * kmax;
    const near = runs().map((r) => Math.abs(r.k - k));
    choose(near.indexOf(Math.min(...near)));
  }
  // The drawing is replaced on every step, which would end a touch that began on it. This layer stays.
  // A finger that scrolls the page may start here too, so touch chooses on a sideways move or a tap.
  let held = null, from = null;
  function take(event) {
    from = null;
    held = event.pointerId;
    drag.setPointerCapture(held);
    range.focus({ preventScroll: true });
    follow(event);
  }
  drag.addEventListener("pointerdown", (event) => {
    if (event.button || !event.isPrimary) return;
    if (event.pointerType === "touch") from = { x: event.clientX, y: event.clientY };
    else {
      event.preventDefault();
      take(event);
    }
  });
  drag.addEventListener("pointermove", (event) => {
    if (event.pointerId === held && event.pointerType !== "touch" && !event.buttons) held = null; // The button was let go where this page could not see it.
    if (from) {
      const dx = Math.abs(event.clientX - from.x), dy = Math.abs(event.clientY - from.y);
      if (dx > 6 && dx > dy) take(event);
      else if (dy > 10) from = null;
    } else if (event.pointerId === held) follow(event);
  });
  drag.addEventListener("pointerup", (event) => {
    if (from) take(event);
    held = null;
  });
  drag.addEventListener("pointercancel", () => { held = from = null; });
  const announce = () => { root.querySelector("[role=status]").textContent = say.textContent + " " + shape(); };
  range.addEventListener("input", () => choose(Number(range.value)));
  root.querySelectorAll("[name=tf-task]").forEach((radio) => radio.addEventListener("change", () => {
    task = radio.value;
    index = task === "pixels" ? 5 : 4;
    used = true;
    show(true);
    announce();
  }));
  root.querySelectorAll("[name=tf-view]").forEach((radio) => radio.addEventListener("change", () => {
    view = radio.value;
    show(true);
    announce();
  }));

  // A browser may restore an earlier choice on reload.
  root.querySelectorAll("[value=pixels], [value=both]").forEach((radio) => { radio.checked = true; });
  const resize = new ResizeObserver(() => { width = svg.clientWidth; draw(); });
  resize.observe(svg);
  show(true);
  // The controls stay inert if the figure cannot start.
  root.querySelectorAll("[disabled]").forEach((part) => { part.disabled = false; });
  root.querySelectorAll(":scope > [inert]").forEach((part) => { part.inert = false; });
}

mount(document.querySelector("[data-transfer-figure]"));

// A link straight to the figure opens it.
const fold = document.getElementById("transfer-figure");
if (fold && location.hash === "#transfer-figure") {
  fold.open = true;
  fold.scrollIntoView({ behavior: "instant" });
}
