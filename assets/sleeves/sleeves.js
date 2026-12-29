/* The gramophone's records, standing in their paper sleeves. Loaded when the list is first opened. */
export const LABELS = ["#944030", "#4f6550", "#537189", "#b4893a", "#774e66", "#b8623a", "#5b5448", "#404a63", "#5f817a", "#785132"];
const PAPERS = ["#caae7a", "#c6aa77", "#ccb181", "#c9ad77", "#c3a879", "#cbae7a", "#c4ab7c", "#c9ac75", "#c9ae7b", "#cbb07d"];
const INKS = ["#52190f", "#1f3226", "#20364b", "#5c4115", "#3b2137", "#642c15", "#2c2a24", "#1b2440", "#21403f", "#3d2413"]; // the labels' colours, darker, for lettering
const CAPTION = 50; // pixels under the sleeves for the title
const HOLE = 0.175, R = 0.47, THICK = 0.026; // of a sleeve with a side of 1: the hole, the disc, the paper
const ROOM = 64; // the sides of the picture of the light they reflect, in pixels
const TILT = 0.1, FAR = 1000; // how far one looks down on them, in radians, and how far away the eye is, in pixels
const PATIENCE = 3000; // Milliseconds. If the drawing takes longer, the plain sleeves stay.
const LATE = 20000; // Milliseconds after the opening, when a drawing that had to be fetched slowly may still take over.

// div: an empty box with a width and a height. target() gives the turntable's place on the screen, or null.
// choose(i) is called inside the click; landed() once the record lies on it.
// They stand in a ring, seen from the front. While they are open the left and right keys, a drag, two fingers on a
// trackpad and the arrows beside the title turn it; one in sight can be clicked, and comes to the front.
// They are made once and kept: opening shows them, destroy() puts them away.
export function createSleeves(div, options) {
  return (made ||= make(options.records)).open(div, options);
}
// Makes them ahead of time, a piece at a time. soon: even while the reader is busy with the page. unseen: gives the first
// opening to rehearse, see rehearse().
export function prepare(records, soon, unseen) {
  return (made ||= make(records)).ready(soon, unseen);
}
let made = null;

function make(records) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let shown = 0, visits = 0; // the number of this opening, or 0 while they are away
  let target = null, choose = null, landed = null;
  const listen = (on, type, act, options) => on.addEventListener(type, (event) => { if (shown) act(event); }, options);
  const root = document.createElement("div"), line = document.createElement("p");
  root.className = "sleeves";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Records");
  line.className = "sleeves__caption";
  line.setAttribute("aria-hidden", "true"); // Each button says the same.
  const buttons = records.map((record, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.setProperty("--label", LABELS[i % LABELS.length]);
    button.style.setProperty("--paper", PAPERS[i % PAPERS.length]);
    button.setAttribute("aria-label", `${record.title}, ${record.composer} · ${record.by}`);
    root.append(button);
    return button;
  });
  // The plain sleeves: the same pictures in the same places, folded and turned by the page itself. They are there
  // at once. The drawing takes over from them, or never comes.
  const plain = document.createElement("div");
  plain.className = "sleeves__plain";
  plain.setAttribute("aria-hidden", "true");
  plain.style.perspective = `${FAR}px`;
  const stands = records.map((record, i) => {
    const stand = document.createElement("div");
    stand.style.setProperty("--label", LABELS[i % LABELS.length]);
    stand.style.setProperty("--paper", PAPERS[i % PAPERS.length]);
    stand.innerHTML = '<i class="sleeves__back"></i><i class="sleeves__disc"></i><i class="sleeves__fold"></i><i class="sleeves__paper"></i>';
    stand.lastChild.append(paperFront(i, 320, "rgb(27,20,8)"), document.createElement("b"), printed(record, i));
    plain.append(stand);
    return stand;
  });
  root.prepend(plain);
  root.append(line);

  let selected = 0, touch = false, busy = false, scene = null;
  let on = 0; // the record that lies on the gramophone, or is on its way there
  let turns = 0; // how many times one was chosen
  let turned = 0; // when another one was last brought out
  let pressed = false, swipe = null; // whether a finger or the mouse is down; where it went down, and whether it has moved
  let lean = 0; // how far a drag has gone towards the next one, from -0.5 to 0.5
  let near = -1; // the one under the mouse
  let size = { w: 0, side: 0, stage: 0 };
  const count = records.length;

  const live = () => (root.classList.contains("is-deep") ? scene : null); // the drawing, while it is what is seen

  const ease = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  // How far a sleeve is from the front, the short way round.
  const away = (i) => ((i - selected + count * 1.5) % count) - count / 2;
  // Where a sleeve stands at a distance from the front, in pixels from the middle of the floor. x, z: its left fold.
  // yaw: how it is turned. out: 1 in hand. seen: 0 is out of sight. dim: how much of the light it still has.
  function place(d) {
    const { side, w } = size, a = Math.abs(d), s = Math.sign(d);
    const yaw = -s * 0.95 * Math.tanh(a * 0.95), x = s * 3.2 * (1 - Math.exp(-a * 0.395)) * Math.min(1.06, w / side / 3.6), z = 0.16 - 1.55 * (Math.hypot(a, 0.25) - 0.25);
    return { x: (x - 0.5 * Math.cos(yaw)) * side, z: (z + 0.5 * Math.sin(yaw)) * side, yaw, out: 1 - ease(a), seen: 1 - ease((a - 1.7) / 1.85), dim: 1 - 0.3 * ease(a / 2.6) };
  }
  // The middle of a sleeve as it is seen: in pixels from the corner of the box, with its width and its scale.
  function sight(i) {
    const { side, w, stage } = size, { x, z, yaw } = place(away(i)), across = side * Math.cos(yaw), deep = z - side * 0.5 * Math.sin(yaw);
    const up = 7 - stage / 2 + side * 0.5 * Math.cos(TILT) - deep * Math.sin(TILT), k = FAR / (FAR - side * 0.5 * Math.sin(TILT) - deep * Math.cos(TILT));
    return { x: w / 2 + (x + across / 2) * k, y: stage / 2 - up * k, wide: across * k, k };
  }
  const inSight = (i) => Math.abs(away(i)) < 3.2;

  function layout() {
    const w = root.clientWidth, stage = root.clientHeight - CAPTION, side = Math.min(stage * 0.65, w * 0.38);
    size = { w, side, stage };
    root.style.setProperty("--side", `${side}px`);
    plain.style.perspectiveOrigin = `50% ${stage / 2}px`;
    records.forEach((_, i) => {
      const d = away(i), p = place(d), { x, wide } = sight(i), stand = stands[i], zIndex = 9 - Math.abs(d);
      Object.assign(buttons[i].style, { left: `${x - wide / 2}px`, width: `${wide}px`, height: `${stage}px`, zIndex, pointerEvents: inSight(i) ? "" : "none" });
      // As in pose(), below. Twice the size and halved: a browser draws a turned box coarsely.
      Object.assign(stand.style, {
        left: `${w / 2}px`, top: `${stage - 7 - 2 * side}px`, zIndex, opacity: p.seen > 0.98 ? "" : p.seen,
        transform: `rotateX(${-TILT}rad) translate3d(${p.x}px, 0, ${p.z}px) rotateY(${p.yaw}rad) rotateX(${p.out * TILT}rad) scale3d(.5, .5, .5)`,
      });
      stand.style.setProperty("--shade", d ? 1 - p.dim * (0.92 - 0.16 * Math.sin(p.yaw)) : 0); // The lamp stands on the left.
      stand.classList.toggle("is-out", !d);
      stand.classList.toggle("is-empty", i === on || air.has(i));
    });
  }

  function show() {
    const { title, composer, by } = records[selected];
    const name = document.createElement("b"), who = document.createElement("span");
    name.textContent = title;
    who.textContent = `${composer} · ${by}`;
    line.replaceChildren(name, who);
    buttons.forEach((button, i) => {
      button.tabIndex = i === selected ? 0 : -1;
      button.classList.toggle("is-out", i === selected);
      if (i === on) button.setAttribute("aria-current", "true"); else button.removeAttribute("aria-current");
    });
    layout();
    live()?.wake();
  }
  function select(i) {
    if (i === selected) return;
    selected = i;
    turned = performance.now();
    show();
    if (root.contains(document.activeElement)) buttons[i].focus({ preventScroll: true });
  }

  // The flight without the drawing: a flat disc goes the same way in the same time, straight up out of its sleeve
  // and over to the turntable, or back. air: those on their way, by number.
  const air = new Map();
  let beat = 0;
  function glide(from, to) {
    if (calm.matches) return;
    const send = (i, goal, time, wait) => new Promise((done) => {
      const one = air.get(i) || { way: 1 - goal, disc: document.createElement("i") };
      one.done?.();
      const wide = Math.abs(goal - one.way);
      if (!air.has(i)) {
        one.disc.className = "sleeves__flyer";
        one.disc.style.setProperty("--label", LABELS[i % LABELS.length]);
        one.lane = goal ? 0 : 1; // The two that change places keep clear of each other.
        document.body.append(one.disc);
      } else wait = 0;
      air.set(i, Object.assign(one, { from: one.way, goal, time: time * (0.45 + 0.55 * wide), start: performance.now() + wait, done }));
    });
    new Set([from, ...air.keys()]).forEach((i) => { if (i !== to) send(i, 0, 1200, 0); });
    const down = send(to, 1, 1300, 160);
    cancelAnimationFrame(beat);
    flutter();
    layout();
    return down;
  }
  function flutter() {
    const now = performance.now(), box = root.getBoundingClientRect(), table = target();
    let back = false;
    air.forEach((one, i) => {
      const k = Math.max(0, Math.min(1, (now - one.start) / one.time)), out = i === selected;
      one.way = one.from + (one.goal - one.from) * k ** 3 * (10 - 15 * k + 6 * k * k);
      const from = sight(i), side = size.side * from.k, x = box.left + from.x, y = box.top + from.y;
      const seat = y - side * (out ? 0.53 : 0.38), top = y - side * 1.06, high = side * 0.42, higher = one.lane * side * 0.55;
      const at = table ? [table.left + table.width / 2, table.top + table.height / 2] : [x, top];
      const above = at[1] - (table ? Math.max(high * 0.8, table.width * 0.5) + higher : 0);
      const long = seat - top + 1.1 * Math.hypot(at[0] - x, at[1] - top) + high, gone = one.way * long - (seat - top);
      const t = Math.max(0, gone / (long - seat + top)), u = 1 - t, turned = t * t * (3 - 2 * t);
      const cx = x * (u ** 3 + 3 * u * u * t) + at[0] * (3 * u * t * t + t ** 3);
      const cy = gone < 0 ? seat - one.way * long : top * u ** 3 + (top - high - higher) * 3 * u * u * t + above * 3 * u * t * t + at[1] * t ** 3;
      const full = side * 0.94, tall = full + ((table ? table.height : full * 0.6) - full) * turned, broad = (from.wide * 0.94) * (1 - turned) + (table ? table.width : full * 0.6) * turned;
      one.disc.style.width = one.disc.style.height = `${full}px`;
      one.disc.style.transform = `translate(${cx - full / 2}px, ${cy - full / 2}px) scale(${broad / full}, ${tall / full})`;
      // What is still in the sleeve is behind its paper.
      one.disc.style.clipPath = gone < 0 ? `inset(-9px -9px ${Math.max(0, cy + full / 2 - (y - side / 2))}px)` : "";
      if (k < 1) return;
      one.disc.remove();
      air.delete(i);
      back ||= !one.goal;
      one.done();
    });
    if (back) layout();
    if (air.size) beat = requestAnimationFrame(flutter);
  }
  function settle() {
    cancelAnimationFrame(beat);
    air.forEach((one) => { one.disc.remove(); one.done(); });
    air.clear();
  }

  // Another record can be chosen while one is in the air: that one turns back, and the new one sets out at once.
  async function pick(i) {
    if (busy && i === on) return;
    const visit = shown, from = on, turn = ++turns;
    selected = on = i;
    choose(i); // Within the click, or a phone would not play it.
    busy = from !== i;
    show();
    if (busy) await (live() ? live().fly(from, i) : glide(from, i));
    if (shown !== visit || turn !== turns) return;
    busy = false;
    landed();
    live()?.wake(); // The words are set once more.
  }
  const step = (by) => select((((selected + by) % count) + count) % count);
  buttons.forEach((button, i) => {
    button.addEventListener("focus", () => { if (!touch && !pressed) select(i); }); // A screen reader moves the focus by itself.
    button.addEventListener("click", (event) => {
      if (swipe?.moved && event.detail) return; // The end of a drag.
      pick(i);
    });
  });
  listen(root, "pointerdown", (event) => {
    root.classList.remove("by-key");
    touch = event.pointerType === "touch";
    pressed = !event.button;
    swipe = { x: event.clientX, from: selected, moved: false, at: performance.now(), last: event.clientX, speed: 0 };
  }, { capture: true });
  function release({ type }) {
    if (!pressed) return;
    pressed = false;
    if (!swipe.moved) return;
    // A flick goes on to the next one.
    if (Math.abs(swipe.speed) > 0.35 && performance.now() - swipe.at < 90 && Math.abs(lean) > 0.08 && lean * swipe.speed < 0) step(Math.sign(lean));
    lean = 0;
    live()?.wake();
    // The record it stops at plays, as after a tap.
    if (type === "pointerup" && selected !== on) pick(selected);
  }
  listen(window, "pointerup", release);
  listen(window, "pointercancel", release);
  listen(window, "keydown", (event) => {
    if (event.key === "Tab") root.classList.add("by-key");
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key], node = document.activeElement;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || node?.matches("input, textarea, select")) return;
    if (by) {
      event.preventDefault();
      touch = false;
      root.classList.add("by-key");
      step(by);
      buttons[selected].focus({ preventScroll: true });
    } else if (event.key === "Enter" && (!node || node === document.body)) pick(selected);
  });
  listen(root, "pointermove", (event) => {
    if (pressed && !event.buttons) release(event);
    if (!pressed) return void (event.pointerType === "mouse" && point(event.clientX, event.clientY));
    // The ring follows the hand.
    const now = performance.now(), gone = event.clientX - swipe.x;
    if (!swipe.moved) {
      if (Math.abs(gone) < 8) return;
      swipe.x += Math.sign(gone) * 8;
      swipe.moved = true;
      root.setPointerCapture(event.pointerId);
      point();
    }
    swipe.speed = (swipe.speed + (event.clientX - swipe.last) / Math.max(1, now - swipe.at)) / 2;
    swipe.last = event.clientX; swipe.at = now;
    const way = (swipe.x - event.clientX) / (size.side * 0.72), whole = Math.round(way);
    lean = way - whole;
    select((((swipe.from + whole) % count) + count) % count);
    live()?.wake();
  });
  // The mouse turns nothing by passing over. The record it points at rises a little: a click brings it to the front.
  function point(x, y) {
    const box = root.getBoundingClientRect();
    const found = y < box.bottom - CAPTION ? buttons.map((_, i) => i).filter((i) => { const at = sight(i); return inSight(i) && Math.abs(x - box.left - at.x) < at.wide / 2; }).sort((a, b) => Math.abs(away(a)) - Math.abs(away(b)))[0] ?? -1 : -1;
    const now = found === selected ? -1 : found;
    if (now === near) return;
    near = now;
    live()?.wake();
  }
  listen(root, "pointerleave", () => point());
  let rolled = 0;
  listen(root, "wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    rolled += event.deltaX;
    if (Math.abs(rolled) < 50) return; // For one record.
    step(Math.sign(rolled));
    rolled = 0;
  }, { passive: false });
  for (const by of [-1, 1]) {
    const arrow = document.createElement("button");
    arrow.type = "button";
    arrow.className = `sleeves__step ${by < 0 ? "is-before" : "is-after"}`;
    arrow.tabIndex = -1;
    arrow.setAttribute("aria-hidden", "true"); // The arrow keys do the same.
    arrow.innerHTML = `<svg viewBox="0 0 12 20"><path d="${by < 0 ? "M9 3L3 10l6 7" : "M3 3l6 7-6 7"}"/></svg>`;
    arrow.addEventListener("click", () => { step(by); if (touch) pick(selected); });
    root.append(arrow);
  }
  new ResizeObserver(() => { if (shown) { layout(); live()?.wake(); } }).observe(root);

  // The drawing is made in pieces, so that nothing on the page waits long for it. A machine that needs more than
  // PATIENCE for all of them keeps the plain sleeves.
  let worked = 0, since = 0, soon = false, opened = 0, stirred = performance.now();
  for (const type of ["pointerdown", "pointermove", "touchmove", "wheel", "scroll", "keydown"]) addEventListener(type, () => { stirred = performance.now(); hush(); }, { passive: true, capture: true });
  // No piece is made while something moves: a record in the air, a finger on them, the card that has just opened.
  // Ahead of time it also waits until the page is left alone (its body has a class while the manuscript unrolls). With a
  // mouse it waits for the plain homepage: the manuscript has drawings of its own to make and to move.
  const fingers = matchMedia("(any-pointer: coarse)").matches;
  const still = () => shown ? !busy && !air.size && !pressed && performance.now() - opened > 700
    : soon || (performance.now() - stirred > 1200 && !document.body.className && !document.hidden && (fingers || document.body.dataset.skin !== "manuscript"));
  const rest = async () => {
    do {
      while (!still()) await new Promise((go) => setTimeout(go, 80));
      await new Promise((go) => { if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: shown ? 60 : 300 }); else setTimeout(go); });
    } while (!still());
  };
  let lost = () => false; // Whether the graphics card has dropped the drawing.
  const breath = async () => {
    worked += performance.now() - since;
    if (worked > PATIENCE) throw new Error("This machine would be slow with them.");
    await rest();
    if (lost()) throw new Error("The graphics card has dropped them."); // While they were made, or in the wait.
    since = performance.now();
  };
  let making = null, hush = () => {};
  function ready(now, card) {
    soon ||= now;
    if (calm.matches) return Promise.resolve();
    if (card) return ready().then(() => rehearse(card));
    return (making ||= (async () => {
      worked = 0;
      lost = () => false;
      try {
        since = performance.now();
        if (!shown) await breath();
        const THREE = await import("../bookshelf/three.js?v=2");
        await Promise.all(['600 40px "EB Garamond"', 'italic 40px "EB Garamond"'].map((f) => document.fonts.load(f)));
        since = performance.now();
        await breath();
        const built = await build(THREE);
        await breath();
        scene = built;
      } catch (error) {
        console.info("The sleeves are drawn flat.", error);
        if (lost()) making = null; // The next opening makes them again.
      }
      soon = false;
    })());
  }
  // The card, the plain sleeves and a canvas of that size are new to the browser as well, and the first opening would wait
  // for them. So once the drawing is made they are drawn too, all but clear, one after another while the page is left
  // alone. When the reader stirs they are put away, to go on later. card() puts the card in its place.
  const smooth = () => new Promise((go) => { // The screen keeps up again.
    let last = performance.now(), good = 0, frames = 0;
    requestAnimationFrame(function look(now) {
      good = now - last < 34 ? good + 1 : 0;
      last = now;
      if (good > 2 || ++frames > 60) go(); else requestAnimationFrame(look);
    });
  });
  async function rehearse(card) {
    if (!scene) return;
    let shelf = null;
    // The plain sleeves one at a time: all at once they keep a graphics card busy for half a second. The first ones in their
    // parts, since they are the first in front, the first turned and the first that can be seen through.
    const pieces = stands.flatMap((stand, i) => (i < 4 ? [...stand.children] : stand));
    const steps = [
      ["card", () => {
        const { box, disc } = card();
        shelf = box;
        shelf.inert = true;
        Object.assign(shelf.style, { opacity: 0.01, pointerEvents: "none" });
        target = () => disc.getBoundingClientRect();
        for (const one of [root, ...pieces]) one.style.visibility = "hidden";
        root.classList.remove("is-drawn");
        shelf.querySelector(".records__sleeves").append(root);
        show();
      }],
      ...[root, ...pieces].map((one) => ["plain sleeves", () => { one.style.visibility = ""; }]),
      ["sleeves", () => scene.open(true, 0.01)],
      // What is drawn straight on the screen is new again to some browsers. One pixel in the corner is enough.
      ["card, straight", () => {
        const { right, bottom } = shelf.getBoundingClientRect(), pixel = 1 / devicePixelRatio;
        Object.assign(shelf.style, { opacity: "", transform: `translate(${pixel - right}px, ${pixel - bottom}px)` });
      }],
      ["sleeves, straight", () => scene.peep()],
    ];
    hush = () => {
      if (!shelf) return;
      scene?.shut(true);
      for (const one of [root, ...pieces]) one.style.visibility = "";
      root.remove();
      shelf.remove();
      shelf = null;
    };
    const measured = async (name, act) => { const start = performance.now(); act(); await smooth(); performance.measure(`rehearsed ${name}`, { start }); };
    for (let k = 0; k < steps.length; k++) {
      await rest();
      if (visits || !scene) break; // They have been opened by now.
      if (!shelf) for (const [, act] of steps.slice(0, k)) act(); // What has been drawn before costs next to nothing.
      await measured(...steps[k]);
    }
    hush();
    hush = () => {};
  }
  function dress(settled) {
    const deep = !!scene && !calm.matches;
    root.classList.toggle("is-deep", deep);
    root.classList.toggle("is-flat", !deep);
    layout();
    if (deep) scene.open(settled);
  }
  listen(calm, "change", () => {
    if (!calm.matches && !scene) opened = performance.now(); // The drawing can only start now.
    if (!calm.matches) return scene ? dress(true) : follow(shown);
    settle();
    live()?.shut(true);
    root.classList.remove("is-drawn");
    dress();
  });
  // The drawing takes the place of the plain sleeves while they are still, and not long after the opening.
  async function follow(visit) {
    await ready();
    while (shown === visit && (busy || air.size || pressed || performance.now() - turned < 400)) await new Promise((go) => setTimeout(go, 50));
    if (scene && !live() && shown === visit && performance.now() - opened < LATE) dress(true);
  }

  function open(div, { current = 0, ...more }) {
    hush();
    const visit = (shown = ++visits);
    opened = performance.now();
    ({ target, choose, landed } = more);
    selected = Math.max(0, current); on = current; turns++;
    touch = busy = pressed = false; swipe = null; lean = 0; near = -1;
    root.classList.toggle("by-key", more.keyed);
    root.classList.remove("is-drawn");
    div.append(root);
    dress();
    show();
    buttons[selected].focus({ preventScroll: true });
    if (!scene) follow(visit);
    return {
      // The record on the gramophone has changed by itself.
      update({ current: i }) {
        if (busy || shown !== visit || i === on) return;
        on = i;
        show();
      },
      destroy() {
        if (shown !== visit) return;
        shown = 0;
        settle();
        scene?.shut();
        root.remove();
      },
    };
  }

  // lamp: what the light adds, where there is no lamp to do it.
  function paperFront(i, pixels, lamp) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), w = 640;
    c.width = c.height = pixels;
    g.scale(pixels / w, pixels / w);
    g.fillStyle = PAPERS[i % PAPERS.length]; g.fillRect(0, 0, w, w);
    // Paper: fibres and a little wear along the folds.
    let seed = 11 + i * 97;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 1500; n++) { g.fillStyle = rnd() > 0.5 ? "rgba(255,248,226,.09)" : "rgba(84,56,24,.08)"; g.fillRect(rnd() * w, rnd() * w, 2 + rnd() * 16, 1 + rnd()); }
    const worn = g.createRadialGradient(w / 2, w / 2, w * 0.42, w / 2, w / 2, w * 0.74);
    worn.addColorStop(0, "rgba(90,56,20,0)"); worn.addColorStop(1, "rgba(90,56,20,.32)");
    g.fillStyle = worn; g.fillRect(0, 0, w, w);
    g.fillStyle = g.strokeStyle = INKS[i % INKS.length];
    g.lineWidth = 7; g.strokeRect(26, 26, w - 52, w - 52);
    g.lineWidth = 2; g.strokeRect(40, 40, w - 80, w - 80);
    g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * (HOLE + 0.022), 0, 7); g.stroke();
    age(g, w, rnd);
    if (lamp) { g.globalCompositeOperation = "lighter"; g.fillStyle = lamp; g.fillRect(0, 0, w, w); }
    g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.beginPath(); g.arc(w / 2, w / 2, w * HOLE, 0, 7); g.fill();
    return c;
  }
  // What is printed on a sleeve, as lines on a square of 640. The drawing uses it, and so does the page.
  function lettering({ title, front }) {
    const g = (lettering.pen ||= document.createElement("canvas").getContext("2d")), FACE = '"EB Garamond", Georgia, serif';
    const line = (text, more, px, y, width) => {
      g.font = `${more} ${px}px ${FACE}`;
      return { text, more, y, px: px * Math.min(1, width / g.measureText(text).width), face: FACE };
    };
    g.font = `600 80px ${FACE}`;
    const words = title.split(" "), long = g.measureText(title).width > 500;
    let cut = 1;
    // A long title takes two lines, as even as they can be.
    if (long) cut = words.map((_, k) => [k, Math.max(...[words.slice(0, k), words.slice(k)].map((part) => g.measureText(part.join(" ")).width))]).slice(1).sort((a, b) => a[1] - b[1])[0]?.[0] ?? 1;
    const rows = long && words.length > 1 ? [line(words.slice(0, cut).join(" "), "600", 70, 510, 490), line(words.slice(cut).join(" "), "600", 70, 576, 490)] : [line(title, "600", 80, 556, 490)];
    return [line(front, "italic 500", 72, 132, 500), ...rows];
  }
  function printed(record, i) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 640 640");
    svg.setAttribute("aria-hidden", "true");
    for (const { text, more, y, px, face } of lettering(record)) {
      const row = document.createElementNS("http://www.w3.org/2000/svg", "text");
      row.setAttribute("x", 320); row.setAttribute("y", y);
      row.style.font = `${more} ${px}px ${face}`;
      row.style.fill = INKS[i % INKS.length];
      row.textContent = text;
      svg.append(row);
    }
    return svg;
  }

  return { open, ready };

  // ── the drawing: one canvas over the screen, so that a record can leave the box ──
  async function build({ WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, RoomEnvironment, DirectionalLight, ShadowMaterial, PlaneGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Shape,
    MeshStandardMaterial, MeshPhysicalMaterial, Mesh, Group, CanvasTexture, SRGBColorSpace, DoubleSide, NeutralToneMapping, PCFShadowMap, MeshBasicMaterial, Vector3, Quaternion, Euler }) {
    const PI = Math.PI, mix = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x));
    const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
    const turn = (x, y, z) => new Quaternion().setFromEuler(new Euler(x, y, z));
    let drawing;
    const canvas = document.createElement("canvas");
    canvas.className = "sleeves__canvas";
    canvas.setAttribute("aria-hidden", "true");
    // The card can drop it at any time, also while it is being made. Then the plain sleeves are there, and the next
    // opening makes it again.
    const kept = new AbortController();
    canvas.addEventListener("webglcontextlost", () => {
      kept.abort();
      if (scene === drawing) {
        scene = making = null;
        shut(true);
        root.classList.remove("is-drawn");
        if (shown) dress();
      }
      renderer.dispose();
    }, { signal: kept.signal });
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
    lost = () => renderer.getContext().isContextLost();
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setSize(2, 2);
    // Waits until the card has done its work, without holding up the page. So the time it takes is known, and none of
    // it is left for the first picture that is seen: a canvas that is not on the page may put its work off until then.
    const drawn = async () => {
      const gl = renderer.getContext(), done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      do await new Promise((go) => setTimeout(go, 8)); while (gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED);
      gl.deleteSync(done);
    };
    await breath();

    const world = new Scene(), camera = new PerspectiveCamera(30, 1, 100, 3000);
    camera.position.z = FAR;
    {
      // The light of a room, blurred in a dozen steps, each when there is time for it. Its shaders are made beside the page.
      const pmrem = new PMREMGenerator(renderer), room = new RoomEnvironment(), steps = [], blur = pmrem._renderCube;
      const apart = async (what, eye) => { // For a picture that is not the screen's.
        renderer.setRenderTarget(pmrem._getSourceTarget(true));
        const done = renderer.compileAsync(what, eye);
        renderer.setRenderTarget(null);
        await done;
        await breath();
      };
      pmrem._setSize = () => { pmrem._cubeSize = ROOM; };
      pmrem._setSize();
      await apart(room, camera);
      pmrem._renderCube = (to, level, material) => {
        const values = Object.entries(material.uniforms).map(([name, { value }]) => [name, value]);
        steps.push([material, () => { for (const [name, value] of values) material.uniforms[name].value = value; blur.call(pmrem, to, level, material); }]);
      };
      world.environment = pmrem.fromScene(room, 0.03).texture;
      world.environmentIntensity = 0.55;
      await drawn();
      await breath();
      const known = new Set();
      for (const [material, step] of steps) {
        if (!known.has(material)) { known.add(material); pmrem._boxMesh.material = material; await apart(pmrem._boxMesh, camera); }
        step();
        await drawn();
        await breath();
      }
      pmrem.dispose();
      room.dispose();
    }
    const lamp = new DirectionalLight(0xfff0d8, 2.6);
    lamp.position.set(-210, 330, 300);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.radius = 5; lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.4;
    Object.assign(lamp.shadow.camera, { left: -250, right: 250, top: 270, bottom: -190, near: 50, far: 1300 });
    world.add(lamp);

    // Everything is built for a sleeve of side 1 and scaled.
    const art = (w, h, draw) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      draw(c.getContext("2d"), w, h);
      return c;
    };
    const tex = (c, colour = true) => { const t = new CanvasTexture(c); if (colour) t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
    // White on black, for one channel: where there is ink.
    const words = (record) => Object.assign(tex(art(640, 640, (g) => {
      g.fillRect(0, 0, 640, 640);
      g.fillStyle = "#fff"; g.textAlign = "center";
      for (const { text, more, y, px, face } of lettering(record)) { g.font = `${more} ${px}px ${face}`; g.fillText(text, 320, y); }
    }), false), { format: 1028 /* RedFormat */ });
    const label = (i) => tex(art(256, 256, (g, w) => {
      g.fillStyle = LABELS[i % LABELS.length]; g.fillRect(0, 0, w, w);
      g.strokeStyle = g.fillStyle = "#f0dfb8";
      g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * 0.45, 0, 7); g.stroke();
      // Too small for words: rules stand for them, as on the engraved gramophone.
      g.lineWidth = 7;
      for (const [y, half] of [[74, 34], [92, 52], [172, 44], [190, 26]]) { g.beginPath(); g.moveTo(w / 2 - half, y); g.lineTo(w / 2 + half, y); g.stroke(); }
      g.fillStyle = "#15110d"; g.beginPath(); g.arc(w / 2, w / 2, 9, 0, 7); g.fill();
    }));
    // The grooves run round the disc, so the light on them lies along the radius. The map gives their direction.
    const along = tex(art(256, 256, (g, w) => {
      const d = g.createImageData(w, w);
      for (let y = 0, k = 0; y < w; y++) for (let x = 0; x < w; x++, k += 4) {
        const a = Math.atan2(w / 2 - y, x - w / 2) + PI / 2;
        d.data[k] = 127.5 + 127.5 * Math.cos(a); d.data[k + 1] = 127.5 + 127.5 * Math.sin(a); d.data[k + 2] = 255; d.data[k + 3] = 255;
      }
      g.putImageData(d, 0, 0);
    }), false);
    const grooves = tex(art(512, 512, (g, w) => {
      g.fillStyle = "#1a1612"; g.fillRect(0, 0, w, w);
      for (let r = 100; r < 252; r += 3) { g.strokeStyle = r % 37 < 3 ? "#0b0907" : `rgba(${r % 2 ? "70,60,50" : "6,5,4"},.55)`; g.lineWidth = 1.2; g.beginPath(); g.arc(w / 2, w / 2, r, 0, 7); g.stroke(); }
    }));
    const vinyl = new MeshPhysicalMaterial({ map: grooves, roughness: 0.36, metalness: 0.15, anisotropy: 0.9, anisotropyMap: along, clearcoat: 0.25, clearcoatRoughness: 0.3, side: DoubleSide });
    const rim = new MeshStandardMaterial({ color: 0x1c1814, roughness: 0.4 });
    const discGeo = new CircleGeometry(R, 72), labelGeo = new CircleGeometry(0.165, 40), rimGeo = new CylinderGeometry(R, R, 0.008, 72, 1, true).rotateX(PI / 2);
    // Two sheets of paper with a hole for the label to show, and an unbroken one behind them.
    const sheet = new Shape(), hole = new Shape();
    sheet.moveTo(0, 0).lineTo(1, 0).lineTo(1, 1).lineTo(0, 1).closePath();
    hole.absarc(0.5, 0.5, HOLE, 0, PI * 2);
    sheet.holes.push(hole);
    const sleeveGeo = new ExtrudeGeometry(sheet, { depth: THICK, bevelEnabled: false, curveSegments: 40 }), backGeo = new PlaneGeometry(1, 1);
    const add = (parent, geometry, material, x = 0, y = 0, z = 0) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

    const rack = new Group();
    world.add(rack);
    const floor = new Mesh(new PlaneGeometry(1, 1).rotateX(-PI / 2), new ShadowMaterial({ color: 0x2a1606, opacity: 0.26 }));
    floor.receiveShadow = true;
    floor.renderOrder = -5000;
    rack.add(floor);

    const things = [];
    for (const [i, record] of records.entries()) {
      const sleeve = new Group(), disc = new Group(), paper = new MeshStandardMaterial({ color: PAPERS[i % PAPERS.length], roughness: 0.95 });
      paper.color.multiply({ r: 0.74, g: 0.68, b: 0.6 }); // The fold has browned with the edges.
      // The pivot is the near fold, at the left; the disc stands between the sheets.
      add(sleeve, sleeveGeo, [new MeshStandardMaterial({ map: tex(paperFront(i, 640)), roughness: 0.92 }), paper], 0, 0, -THICK / 2);
      add(sleeve, backGeo, new MeshStandardMaterial({ color: 0x6a5a45, roughness: 1, side: DoubleSide }), 0.5, 0.5, -THICK / 2 - 0.001);
      const ink = add(sleeve, backGeo, new MeshBasicMaterial({ color: INKS[i % INKS.length], alphaMap: words(record), transparent: true, depthWrite: false, toneMapped: false }), 0.5, 0.5, THICK / 2 + 0.002);
      ink.material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>", "diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).r;"); };
      ink.castShadow = false;
      const black = vinyl.clone();
      add(disc, discGeo, black, 0, 0, 0.004); add(disc, discGeo, black, 0, 0, -0.004); add(disc, rimGeo, rim.clone());
      const mark = label(i);
      add(disc, labelGeo, new MeshStandardMaterial({ map: mark, roughness: 0.8 }), 0, 0, 0.0055);
      rack.add(sleeve); world.add(disc);
      // Any of them can fade. The far ones are drawn first, and of each its front first, so that none is seen through itself.
      const inks = new Map();
      [...sleeve.children, ...disc.children].forEach((part, order) => {
        part.userData = { order: part === ink ? 9 : order, flat: part === ink };
        for (const m of [part.material].flat()) { Object.assign(m, { transparent: true, forceSinglePass: true }); inks.set(m, m.color.clone()); }
      });
      things.push({ sleeve, disc, ink, black, inks, d: null, lift: 0, seen: 0, up: 0, way: 0, lane: 0, speed: {}, flight: null });
      await breath();
    }
    // The pictures go to the graphics card one by one, and are kept only there.
    const maps = new Set();
    world.traverse((o) => { for (const m of [o.material].flat()) for (const map of [m?.map, m?.alphaMap, m?.anisotropyMap]) if (map) maps.add(map); });
    for (const map of maps) { renderer.initTexture(map); map.image.width = map.image.height = 0; await breath(); }
    // Then the shaders are made, and a small drawing with each finishes it. The first has the shadows' as well.
    await renderer.compileAsync(world, camera);
    await breath();
    // Large enough to be seen: some drivers finish a shader only when it colours a pixel.
    for (const { sleeve, disc } of things) { sleeve.scale.setScalar(300); disc.scale.setScalar(300); }
    floor.scale.setScalar(400);
    renderer.setSize(64, 64);
    const parts = [floor, ...things.flatMap(({ sleeve, disc }) => [...sleeve.children, ...disc.children])], first = parts.slice(0, 1 + parts.length / things.length);
    for (const one of [...first, null]) {
      parts.forEach((part) => { part.visible = !one || part === one; });
      renderer.render(world, camera);
      await drawn();
      await breath();
    }
    let raf = 0, last = 0, born = 0, fresh = false, box = null, width = 0, height = 0;
    // One picture of the shadows does until something moves.
    renderer.shadowMap.autoUpdate = false;
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    // As fine as the screen, up to three pixels to one; beyond two only while the whole stays under 4K.
    const sharp = (w, h) => Math.min(devicePixelRatio || 1, Math.max(2, Math.min(3, Math.sqrt(8.3e6 / (w * h)))));
    // One unit is one pixel in the plane of the box, and the eye is opposite its middle. The canvas covers the box,
    // the turntable and the way between them, not the whole screen: most of the work of a frame is in its size.
    function aim(table) {
      box = root.getBoundingClientRect();
      const { side } = size, cx = box.left + box.width / 2, cy = box.top + (box.height - CAPTION) / 2;
      const far = document.documentElement.clientWidth, low = innerHeight, reach = table?.width ? table : box;
      const x0 = Math.max(0, Math.floor(Math.min(box.left, reach.left) - side * 0.5)), x1 = Math.min(far, Math.max(box.right, reach.right) + side * 0.5);
      const y0 = Math.max(0, Math.floor(Math.min(box.top, reach.top) - side * 1.4)), y1 = Math.min(low, Math.max(box.bottom, reach.bottom) + side * 0.3);
      // It only grows, in large steps, so that it is not made anew while something moves.
      const w = Math.max(width, Math.ceil((x1 - x0) / 64) * 64), h = Math.max(height, Math.ceil((y1 - y0) / 64) * 64);
      if (w !== width || h !== height || sharp(w, h) !== renderer.getPixelRatio()) { width = w; height = h; renderer.setPixelRatio(sharp(w, h)); renderer.setSize(w, h); }
      canvas.style.transform = `translate(${x0}px, ${y0}px)`;
      const fw = 2 * Math.max(cx - x0, x0 + w - cx, 1), fh = 2 * Math.max(cy - y0, y0 + h - cy, 1);
      camera.fov = (2 * Math.atan(fh / 2 / FAR) * 180) / PI;
      camera.aspect = fw / fh;
      camera.setViewOffset(fw, fh, fw / 2 - cx + x0, fh / 2 - cy + y0, w, h);
      camera.updateProjectionMatrix();
      return { cx, cy };
    }
    const home = new Vector3(), at = new Vector3(), facing = new Quaternion(), tilt = turn(TILT, 0, 0), straight = tilt.clone().invert();
    // A spring without a swing: it sets off gently, comes to rest gently, and can be sent elsewhere at any moment.
    function spring(thing, key, goal, dt, near, pull = 15) {
      const gap = thing[key] - goal, speed = thing.speed[key], k = Math.exp(-pull * dt), push = (speed + pull * gap) * dt;
      thing[key] = goal + (gap + push) * k;
      thing.speed[key] = (speed - pull * push) * k;
      if (Math.abs(thing[key] - goal) > near || Math.abs(thing.speed[key]) > near * 8) return true;
      thing[key] = goal; thing.speed[key] = 0;
      return false;
    }
    function fade(group, seen, rank) {
      for (const part of group.children) {
        part.renderOrder = rank + part.userData.order;
        part.castShadow = seen > 0.5 && !part.userData.flat;
        for (const m of [part.material].flat()) m.opacity = seen;
      }
    }
    // The one in hand comes forward and turns to face the reader. Says whether it still moves.
    function pose(thing, i, dt) {
      const { side } = size, goal = away(i) - lean, enter = 1 - (1 - smooth((performance.now() - born - i * 22) / 260)) ** 2;
      thing.d ??= goal;
      if (Math.abs(goal - thing.d) > count / 2) thing.d += Math.sign(goal - thing.d) * count; // Round the back, where none is seen.
      let moves = spring(thing, "d", goal, dt, 0.001, pressed ? 34 : 11) || enter < 1;
      const distance = Math.abs(thing.d);
      const correction = Math.min(distance, 0.001) * ease((0.04 - distance) / 0.035);
      const p = place(thing.d - Math.sign(thing.d) * correction);
      if (spring(thing, "lift", i === near ? 0.13 : 0, dt, 0.002)) moves = true;
      thing.seen = p.seen;
      thing.sleeve.scale.setScalar(side);
      thing.sleeve.position.set(p.x, (enter - 1) * side * 0.22, p.z);
      thing.sleeve.quaternion.setFromEuler(new Euler(0, p.yaw, 0)).multiply(facing.identity().slerp(straight, p.out));
      // Seen square on, the lamp would turn the whole record grey.
      const plainly = Math.max(p.out, 0.35);
      thing.black.specularIntensity = mix(1, 0.12, plainly); thing.black.clearcoat = mix(0.25, 0.03, plainly); thing.black.metalness = mix(0.15, 0, plainly);
      for (const [m, colour] of thing.inks) m.color.copy(colour).multiplyScalar(p.dim);
      const flying = smooth(thing.way * 4), rank = -100 * Math.round(10 * Math.abs(thing.d));
      fade(thing.sleeve, p.seen, rank);
      fade(thing.disc, mix(p.seen, 1, flying), flying ? 1000 : rank);
      thing.up = mix(0.38, 0.53, p.out) + thing.lift;
      return moves;
    }
    // Where a disc is while it stands in its place.
    function seat(thing, up) {
      thing.sleeve.updateWorldMatrix(true, false);
      home.set(0.5, 0.5 + up, 0).applyMatrix4(thing.sleeve.matrixWorld);
      thing.sleeve.getWorldQuaternion(facing);
    }
    // How far along its way a disc is, from 0 in the sleeve to 1 on the turntable. It leaves and arrives at rest, and
    // when it is sent back on the way it slows down and turns, from the speed it has.
    function travel(thing, dt) {
      const f = thing.flight;
      f.wait -= dt;
      if (f.wait > 0) return;
      f.t = Math.min(f.time, f.t + dt);
      const { from, speed, to, time } = f, k = f.t / time, gap = to - from, v = speed * time;
      const [a, b, c] = [10 * gap - 6 * v, -15 * gap + 8 * v, 6 * gap - 3 * v];
      thing.way = clamp(from + v * k + k ** 3 * (a + k * (b + k * c)));
      thing.speed.way = (v + k * k * (3 * a + k * (4 * b + k * 5 * c))) / time;
    }
    // The way: straight up until it is clear of the paper, then one curve over to the turntable and down onto it.
    const top = new Vector3(), above = new Vector3(), over = new Vector3(), step0 = new Vector3(), step1 = new Vector3(), flat = new Quaternion(), STEPS = 32, lengths = new Float32Array(STEPS + 1);
    function carry(thing, table, cx, cy) {
      const { disc } = thing, { side } = size;
      seat(thing, 1.06); top.copy(home);
      seat(thing, thing.up);
      const climb = top.distanceTo(home);
      over.copy(top).sub(home).normalize(); // up along the sleeve
      disc.scale.setScalar(side);
      disc.quaternion.copy(facing);
      if (!table?.width) { disc.position.lerpVectors(home, top, thing.way); disc.scale.setScalar(side * (1 - smooth(thing.way * 2 - 1))); return; }
      at.set(table.left + table.width / 2 - cx, cy - table.top - table.height / 2, 0);
      const high = side * 0.42, forward = side * 0.6, higher = thing.lane * side * 0.55; // The two that change places keep clear of each other.
      over.multiplyScalar(high).add(top); over.z += forward * 0.4; over.y += higher;
      above.copy(at); above.y += Math.max(high * 0.8, table.width * 0.5) + higher; above.z += forward * (thing.lane ? 0.5 : 1.2);
      const curve = (t, to) => to.set(0, 0, 0).addScaledVector(top, (1 - t) ** 3).addScaledVector(over, 3 * (1 - t) ** 2 * t).addScaledVector(above, 3 * (1 - t) * t * t).addScaledVector(at, t ** 3);
      // Measured along the curve, so that its speed is the one travel() gives it and it does not falter at the bend.
      let long = climb;
      step0.copy(top);
      for (let k = 1; k <= STEPS; k++) { long += curve(k / STEPS, step1).distanceTo(step0); lengths[k] = long; step0.copy(step1); }
      lengths[0] = climb;
      const s = thing.way * long;
      if (s <= climb) { over.copy(top).sub(home).normalize(); disc.position.copy(home).addScaledVector(over, s); return; }
      let k = 1;
      while (k < STEPS && lengths[k] < s) k++;
      const t = (k - 1 + (s - lengths[k - 1]) / (lengths[k] - lengths[k - 1])) / STEPS, turn3 = smooth(t * 1.08);
      curve(t, disc.position);
      flat.setFromEuler(new Euler(-Math.acos(clamp(table.height / table.width)), 0, 0));
      disc.quaternion.slerp(flat, turn3);
      disc.scale.setScalar(mix(side, table.width / (2 * R), turn3));
    }
    function frame(now) {
      raf = 0;
      if (!(shown || light < 1) || !size.side) return;
      // A late frame is shown where it should be by then, but never further on than three frames.
      const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)), table = target(), { cx, cy } = aim(table);
      last = now;
      born ||= now;
      let moving = false, shade = fresh;
      rack.quaternion.copy(tilt);
      floor.scale.set(size.w * 1.16, 1, size.side * 7); floor.position.z = -size.side * 2.6;
      rack.position.set(0, 7 - size.stage / 2, 0);
      const arrived = [];
      things.forEach((thing, i) => {
        if (pose(thing, i, dt)) moving = shade = true;
        const { disc, flight } = thing;
        if (flight) {
          moving = shade = true;
          travel(thing, dt);
          if (flight.t >= flight.time) { thing.flight = null; thing.way = flight.to; thing.speed.way = 0; arrived.push(flight); }
        }
        else thing.way = i === on ? 1 : 0;
        disc.visible = (i !== on || !!flight) && (thing.seen > 0.01 || thing.way > 0);
        thing.sleeve.visible = thing.seen > 0.01;
        if (thing.way > 0) return carry(thing, table, cx, cy);
        seat(thing, thing.up);
        disc.position.copy(home); disc.quaternion.copy(facing); disc.scale.setScalar(size.side);
      });
      letter(cx, cy);
      if (shade || shaded) renderer.shadowMap.needsUpdate = true;
      shaded = shade;
      renderer.render(world, camera);
      arrived.forEach((flight) => flight.done()); // The turntable shows its own record from here on.
      layer.style.opacity = light;
      // The plain sleeves go once the drawing covers them.
      if (fresh) { fresh = false; const visit = shown; setTimeout(() => { if (shown === visit && live()) root.classList.add("is-drawn"); }, 260); }
      if (moving) raf = requestAnimationFrame(frame);
    }
    let shaded = true;
    // The canvas and its page lettering fade as one picture.
    const layer = document.createElement("div"), type = document.createElement("div");
    layer.className = "sleeves__drawing";
    type.className = "sleeves__words";
    let sheetOf = -1;
    const face = new Vector3(), normal = new Vector3();
    // Leave depth testing to the drawing if a box could cover the printed square.
    // Use the box for depth. For a disc, also test its round outline against the print.
    function covers(group, paper, x, y, half) {
      if (!group.visible) return false;
      group.updateWorldMatrix(true, false);
      let behind = true, left = true, right = true, above = true, below = true;
      for (let j = 0; j < 8; j++) {
        const u = j & 1, v = (j >> 1) & 1, sign = j & 4 ? 1 : -1;
        if (paper) at.set(u, v, sign * (THICK / 2 + 0.002));
        else at.set((2 * u - 1) * R, (2 * v - 1) * R, sign * 0.006);
        at.applyMatrix4(group.matrixWorld);
        const k = FAR / (FAR - at.z), dx = at.x * k - x, dy = -at.y * k - y;
        behind &&= at.sub(face).dot(normal) < 0;
        left &&= dx < -half; right &&= dx > half;
        above &&= dy < -half; below &&= dy > half;
      }
      if (behind || left || right || above || below) return false;
      if (paper) return true;
      // Bound the projected disc by a circle, including perspective and the rim.
      const r = Math.hypot(R, 0.006) * group.scale.x, p = group.position;
      const k = FAR / (FAR - p.z), u = p.x * k, v = -p.y * k;
      const radius = r * Math.hypot(FAR, u, v) / (FAR - p.z - r);
      const dx = Math.max(0, Math.abs(u - x) - half * 0.90);
      const dy = Math.max(0, y - half * 0.81 - v, v - y - half * 0.96);
      return Math.hypot(dx, dy) <= radius;
    }
    function letter(cx, cy) {
      type.hidden = true;
      for (const t of things) t.ink.visible = true;
      const i = things.findIndex((t) => t.sleeve.visible && Math.abs(t.d) < 0.08);
      if (i < 0) return;
      const { sleeve, ink } = things[i], { side, stage } = size;
      sleeve.updateWorldMatrix(true, false);
      face.set(0.5, 0.5, THICK / 2).applyMatrix4(sleeve.matrixWorld);
      normal.setFromMatrixColumn(sleeve.matrixWorld, 2).normalize();
      const scale = FAR / (FAR - face.z), x = face.x * scale, y = -face.y * scale;
      // The box stays at the original resting bounds. Only its child follows the current centre.
      const k = FAR / (FAR - side * (0.16 * Math.cos(TILT) + THICK / 2));
      const w = side * k, top = cy - (7 - stage / 2 + side * (1 - 0.16 * Math.sin(TILT))) * k;
      for (const t of things) {
        if (t.sleeve !== sleeve && covers(t.sleeve, true, x, y, w / 2)) return;
        if (covers(t.disc, false, x, y, w / 2)) return;
      }
      if (sheetOf !== i) { sheetOf = i; type.replaceChildren(printed(records[i], i)); }
      type.style.cssText = `left:${cx - w / 2}px;top:${top}px;width:${w}px;height:${w}px;isolation:isolate`;
      type.firstChild.style.cssText = `position:absolute;inset:0;will-change:transform;transform:translate3d(${x}px,${cy + y - top - w / 2}px,0)`;
      ink.visible = false;
      type.hidden = false;
    }
    const send = (i, to, time, wait) => new Promise((done) => {
      const thing = things[i];
      if (!thing) return done();
      thing.flight?.done();
      // Sent back half way, it needs less time.
      if (!thing.flight) thing.lane = 1 - to;
      const speed = thing.speed.way, far = Math.abs(to - thing.way);
      thing.flight = { from: thing.way, speed, to, time: time * (0.45 + 0.55 * far), wait: speed ? 0 : wait, t: 0, done };
    });
    function fly(from, to) {
      if (things[from] && !things[from].flight) things[from].way = 1; // It lies on the turntable.
      things.forEach((thing, i) => { if (i !== to && (i === from || thing.flight)) send(i, 0, 1.2, 0); });
      const down = send(to, 1, 1.3, 0.16);
      wake();
      return down;
    }
    const redraw = () => live()?.wake();
    listen(window, "resize", redraw, { signal: kept.signal });
    listen(window, "scroll", redraw, { passive: true, capture: true, signal: kept.signal });
    let leaving = 0, light = 1;
    // settled: in the places of the plain sleeves, without coming in. clear: how much is seen of it, for the rehearsal.
    function open(settled, clear = 1) {
      clearTimeout(leaving);
      light = clear;
      born = settled ? -1e4 : 0; sheetOf = -1; fresh = true;
      things.forEach((thing, i) => Object.assign(thing, { d: null, lift: 0, way: 0, speed: { d: 0, lift: 0, way: 0 }, flight: null }));
      layer.append(canvas, type);
      document.body.append(layer);
      wake();
    }
    // Drawing stops, and the large picture is given back; what was made stays.
    function shut(now) {
      cancelAnimationFrame(raf); raf = 0;
      things.forEach((t) => { t.flight?.done(); t.flight = null; });
      layer.style.opacity = 0;
      light = 1;
      const gone = () => { layer.remove(); width = height = 0; renderer.setPixelRatio(1); renderer.setSize(2, 2); };
      clearTimeout(leaving);
      if (now) gone(); else leaving = setTimeout(gone, 180);
    }
    // All of it that is on the screen is its last pixel, where nothing is drawn.
    function peep() {
      type.remove();
      layer.style.opacity = 1;
      canvas.style.transform = `translate(${1 - width}px, ${1 - height}px)`;
    }
    return (drawing = { wake, fly, open, shut, peep });
  }
}

// Paper browns from its edges inwards. Every sleeve has done so a little differently: how deep on each side, which corner
// is the darkest, how many specks. It is the same at every visit, and the words are printed over it.
function age(g, w, rnd) {
  const between = (a, b) => a + (b - a) * rnd(), BROWN = "104,62,18";
  const fade = (shade, much) => { for (const [at, k] of [[0, 1], [0.35, 0.4], [1, 0]]) shade.addColorStop(at, `rgba(${BROWN},${much * k})`); g.fillStyle = shade; };
  g.save();
  g.globalCompositeOperation = "multiply";
  for (let side = 0; side < 4; side++) { // from the top, clockwise
    g.save(); g.translate(w / 2, w / 2); g.rotate((side * Math.PI) / 2); g.translate(-w / 2, -w / 2);
    const deep = between(80, 160);
    fade(g.createLinearGradient(0, 0, 0, deep), between(0.27, 0.42)); g.fillRect(0, 0, w, deep);
    g.restore();
  }
  const x = rnd() < 0.5 ? 0 : w, y = rnd() < 0.5 ? 0 : w, wide = between(200, 340);
  fade(g.createRadialGradient(x, y, 0, x, y, wide), between(0.14, 0.26)); g.fillRect(x && w - wide, y && w - wide, wide, wide);
  for (let n = between(30, 64); n > 0; n--) {
    g.fillStyle = `rgba(128,70,20,${between(0.1, 0.34)})`;
    g.beginPath(); g.ellipse(between(0, w), between(0, w), 0.8 + rnd() ** 3 * 3.6, 0.8 + rnd() ** 3 * 3.6, between(0, 3), 0, 7); g.fill();
  }
  g.restore();
}
