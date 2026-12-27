/* The gramophone's records, standing in their paper sleeves. Loaded when the list is first opened. */
export const LABELS = ["#944030", "#4f6550", "#537189", "#b4893a", "#774e66", "#b8623a", "#5b5448", "#404a63", "#5f817a", "#785132"];
const PAPERS = ["#caae7a", "#c6aa77", "#ccb181", "#c9ad77", "#c3a879", "#cbae7a", "#c4ab7c", "#c9ac75", "#c9ae7b", "#cbb07d"];
const INKS = ["#52190f", "#1f3226", "#20364b", "#5c4115", "#3b2137", "#642c15", "#2c2a24", "#1b2440", "#21403f", "#3d2413"]; // the labels' colours, darker, for lettering
const CAPTION = 50; // pixels under the sleeves for the title
const HOLE = 0.175, R = 0.47, THICK = 0.026; // of a sleeve with a side of 1: the hole, the disc, the paper
const TILT = 0.1, ASIDE = 1.06, FAR = 1000; // how they stand, in radians, and how far away the eye is, in pixels
const PATIENCE = 3000; // Milliseconds. If the drawing takes longer, the plain sleeves stay.
const LATE = 20000; // Milliseconds after the opening, when a drawing that had to be fetched slowly may still take over.

// div: an empty box with a width and a height. target() gives the turntable's place on the screen, or null.
// choose(i) is called inside the click; landed() once the record lies on it.
// While the sleeves are open the left and right keys, and a finger moving sideways, go from one to the next.
// They are made once and kept: opening shows them, destroy() puts them away.
export function createSleeves(div, options) {
  return (made ||= make(options.records)).open(div, options);
}
// Makes them ahead of time, a piece at a time.
export function prepare(records) {
  return (made ||= make(records)).ready();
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
  let swipe = null; // where a finger went down, and whether it has moved on to another sleeve
  let size = { w: 0, h: 0, side: 0, strip: 0, wide: 0, left: 0 };

  const live = () => (root.classList.contains("is-deep") ? scene : null); // the drawing, while it is what is seen

  // The sleeve in hand has the room of a whole one, the others show an edge. The places never overlap,
  // and the pointer stays over the sleeve it has just brought out.
  function layout() {
    const w = root.clientWidth, h = root.clientHeight, stage = h - CAPTION;
    const last = records.length - 1;
    const side = Math.min(stage * 0.65, w * 0.38), wide = side * 1.02;
    const strip = Math.min((w - 8 - wide) / Math.max(1, last), side * 0.42);
    size = { w, h, side, strip, wide, left: (w - wide - strip * last) / 2 };
    root.style.setProperty("--side", `${side}px`);
    buttons.forEach((button, i) => {
      button.style.left = `${edge(i)}px`;
      button.style.width = `${i === selected ? wide : strip}px`;
      button.style.height = `${stage}px`;
    });
    // As in pose(), below.
    plain.style.perspectiveOrigin = `50% ${stage / 2}px`;
    stands.forEach((stand, i) => {
      const out = i === selected;
      stand.style.left = `${w / 2}px`;
      stand.style.top = `${stage - 7 - 2 * side}px`;
      stand.style.transform = `rotateX(${-TILT}rad) translate3d(${edge(i) - w / 2 + side * 0.01}px, 0, ${out ? side * 0.16 : 0}px) rotateY(${out ? 0 : ASIDE}rad) rotateX(${out ? TILT : 0}rad) scale3d(.5, .5, .5)`; // Twice the size and halved: a browser draws a turned box coarsely.
      stand.classList.toggle("is-out", out);
      stand.classList.toggle("is-empty", i === on || air.has(i));
    });
  }
  const edge = (i) => size.left + i * size.strip + (i > selected ? size.wide - size.strip : 0);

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
    const now = performance.now(), box = root.getBoundingClientRect(), table = target(), { side } = size, stage = size.h - CAPTION;
    let back = false;
    air.forEach((one, i) => {
      const k = Math.max(0, Math.min(1, (now - one.start) / one.time)), out = i === selected;
      one.way = one.from + (one.goal - one.from) * k ** 3 * (10 - 15 * k + 6 * k * k);
      const x = box.left + edge(i) + (out ? size.wide : size.strip) / 2, y = box.top + stage - 7 - side / 2;
      const seat = y - side * (out ? 0.53 : 0.38), top = y - side * 1.06, high = side * 0.42, higher = one.lane * side * 0.55;
      const at = table ? [table.left + table.width / 2, table.top + table.height / 2] : [x, top];
      const above = at[1] - (table ? Math.max(high * 0.8, table.width * 0.5) + higher : 0);
      const long = seat - top + 1.1 * Math.hypot(at[0] - x, at[1] - top) + high, gone = one.way * long - (seat - top);
      const t = Math.max(0, gone / (long - seat + top)), u = 1 - t, turned = t * t * (3 - 2 * t);
      const cx = x * (u ** 3 + 3 * u * u * t) + at[0] * (3 * u * t * t + t ** 3);
      const cy = gone < 0 ? seat - one.way * long : top * u ** 3 + (top - high - higher) * 3 * u * u * t + above * 3 * u * t * t + at[1] * t ** 3;
      const full = side * 0.94, tall = full + ((table ? table.height : full * 0.6) - full) * turned, broad = (out ? full : full * Math.cos(ASIDE)) * (1 - turned) + (table ? table.width : full * 0.6) * turned;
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
  const step = (by) => select(Math.max(0, Math.min(records.length - 1, selected + by)));
  buttons.forEach((button, i) => {
    button.addEventListener("focus", () => { if (!touch) select(i); }); // A screen reader moves the focus by itself.
    button.addEventListener("click", (event) => {
      if (touch && swipe?.moved && event.detail) return; // The end of a swipe, which has chosen already.
      pick(i);
    });
  });
  listen(root, "pointerdown", (event) => {
    touch = event.pointerType === "touch";
    swipe = { x: event.clientX, moved: false };
  }, { capture: true });
  // A finger has no hover to look around with, so the record it stops at plays, as after a tap.
  listen(root, "pointerup", () => { if (touch && swipe?.moved && selected !== on) pick(selected); });
  listen(window, "keydown", (event) => {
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
    root.classList.remove("by-key");
    if (event.pointerType === "touch") {
      if (!swipe) return; // It came down before they were here.
      const gone = event.clientX - swipe.x;
      if (Math.abs(gone) < 34) return;
      swipe = { x: event.clientX, moved: true };
      step(-Math.sign(gone));
      return;
    }
    const box = root.getBoundingClientRect(), x = event.clientX - box.left;
    if (event.clientY > box.bottom - CAPTION || x < size.left) return;
    let i = buttons.length - 1;
    while (i > 0 && x < edge(i)) i--;
    if (x > edge(i) + (i === selected ? size.wide : size.strip)) return;
    select(i);
  });
  new ResizeObserver(() => { if (shown) { layout(); live()?.wake(); } }).observe(root);

  // The drawing is made in pieces, so that nothing on the page waits long for it. A machine that needs more than
  // PATIENCE for all of them keeps the plain sleeves.
  let worked = 0, since = 0;
  const breath = async () => {
    worked += performance.now() - since;
    if (worked > PATIENCE) throw new Error("This machine would be slow with them.");
    await new Promise((go) => { if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: shown ? 60 : 300 }); else setTimeout(go); });
    since = performance.now();
  };
  let making = null;
  function ready() {
    if (calm.matches) return Promise.resolve();
    return (making ||= (async () => {
      try {
        const THREE = await import("../bookshelf/three.js?v=2");
        await Promise.all(['600 40px "EB Garamond"', 'italic 40px "EB Garamond"'].map((f) => document.fonts.load(f)));
        since = performance.now();
        await breath();
        scene = await build(THREE);
      } catch (error) {
        console.info("The sleeves are drawn flat.", error);
      }
    })());
  }
  function dress(settled) {
    const deep = !!scene && !calm.matches;
    root.classList.toggle("is-deep", deep);
    root.classList.toggle("is-flat", !deep);
    layout();
    if (deep) scene.open(settled);
  }
  // The drawing takes the place of the plain sleeves while they are still, and not long after the opening.
  async function follow(visit) {
    const opened = performance.now();
    await ready();
    while (shown === visit && (busy || air.size || performance.now() - turned < 400)) await new Promise((go) => setTimeout(go, 50));
    if (scene && shown === visit && performance.now() - opened < LATE) dress(true);
  }

  function open(div, { current = 0, ...more }) {
    const visit = (shown = ++visits);
    ({ target, choose, landed } = more);
    selected = Math.max(0, current); on = current; turns++;
    touch = busy = false; swipe = null;
    root.classList.remove("by-key", "is-drawn");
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
    const canvas = document.createElement("canvas");
    canvas.className = "sleeves__canvas";
    canvas.setAttribute("aria-hidden", "true");
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.setSize(2, 2);
    await breath();

    const world = new Scene(), camera = new PerspectiveCamera(30, 1, 100, 3000);
    camera.position.z = FAR;
    const pmrem = new PMREMGenerator(renderer);
    world.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    world.environmentIntensity = 0.55;
    pmrem.dispose();
    renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); // Waits for the card, so that the time it takes is known.
    await breath();
    const lamp = new DirectionalLight(0xfff0d8, 2.6);
    lamp.position.set(-210, 330, 300);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.radius = 5; lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.4;
    Object.assign(lamp.shadow.camera, { left: -220, right: 220, top: 190, bottom: -190, near: 50, far: 1100 });
    world.add(lamp);

    // Everything is built for a sleeve of side 1 and scaled.
    const art = (w, h, draw) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      draw(c.getContext("2d"), w, h);
      return c;
    };
    const tex = (c, colour = true) => { const t = new CanvasTexture(c); if (colour) t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
    const words = (record, i) => tex(art(640, 640, (g) => {
      g.fillStyle = INKS[i % INKS.length]; g.textAlign = "center";
      for (const { text, more, y, px, face } of lettering(record)) { g.font = `${more} ${px}px ${face}`; g.fillText(text, 320, y); }
    }));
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
    rack.add(floor);

    const things = [];
    for (const [i, record] of records.entries()) {
      const sleeve = new Group(), disc = new Group(), paper = new MeshStandardMaterial({ color: PAPERS[i % PAPERS.length], roughness: 0.95 });
      paper.color.multiply({ r: 0.74, g: 0.68, b: 0.6 }); // The fold has browned with the edges.
      // The pivot is the near fold, at the left; the disc stands between the sheets.
      add(sleeve, sleeveGeo, [new MeshStandardMaterial({ map: tex(paperFront(i, 640)), roughness: 0.92 }), paper], 0, 0, -THICK / 2);
      add(sleeve, backGeo, new MeshStandardMaterial({ color: 0x6a5a45, roughness: 1, side: DoubleSide }), 0.5, 0.5, -THICK / 2 - 0.001);
      const ink = add(sleeve, backGeo, new MeshBasicMaterial({ map: words(record, i), transparent: true, depthWrite: false, toneMapped: false }), 0.5, 0.5, THICK / 2 + 0.002);
      ink.castShadow = false;
      const black = vinyl.clone();
      add(disc, discGeo, black, 0, 0, 0.004); add(disc, discGeo, black, 0, 0, -0.004); add(disc, rimGeo, rim);
      const mark = label(i);
      add(disc, labelGeo, new MeshStandardMaterial({ map: mark, roughness: 0.8 }), 0, 0, 0.0055);
      rack.add(sleeve); world.add(disc);
      things.push({ sleeve, disc, ink, black, x: null, out: 0, up: 0, way: 0, lane: 0, speed: {}, flight: null });
      await breath();
    }
    // The pictures go to the graphics card one by one, then the shaders are made, and one small drawing finishes the rest.
    const maps = new Set();
    world.traverse((o) => { for (const m of [o.material].flat()) for (const map of [m?.map, m?.anisotropyMap]) if (map) maps.add(map); });
    for (const map of maps) { renderer.initTexture(map); await breath(); }
    await renderer.compileAsync(world, camera);
    await breath();
    // Large enough to be seen: some drivers finish a shader only when it colours a pixel.
    for (const { sleeve, disc } of things) { sleeve.scale.setScalar(300); disc.scale.setScalar(300); }
    floor.scale.setScalar(400);
    renderer.setSize(64, 64);
    renderer.render(world, camera);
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
    const home = new Vector3(), at = new Vector3(), facing = new Quaternion(), tilt = turn(TILT, 0, 0), aside = turn(0, ASIDE, 0), straight = tilt.clone().invert();
    // A spring without a swing: it sets off gently, comes to rest gently, and can be sent elsewhere at any moment.
    const PULL = 15;
    function spring(thing, key, goal, dt, near) {
      const gap = thing[key] - goal, speed = thing.speed[key], k = Math.exp(-PULL * dt), push = (speed + PULL * gap) * dt;
      thing[key] = goal + (gap + push) * k;
      thing.speed[key] = (speed - PULL * push) * k;
      if (Math.abs(thing[key] - goal) > near || Math.abs(thing.speed[key]) > near * 8) return true;
      thing[key] = goal; thing.speed[key] = 0;
      return false;
    }
    // The one in hand comes forward and turns to face the reader. Says whether it still moves.
    function pose(thing, i, dt) {
      const { side } = size, x = edge(i) - size.w / 2, chosen = i === selected ? 1 : 0;
      const enter = 1 - (1 - smooth((performance.now() - born - i * 22) / 260)) ** 2;
      thing.x ??= x;
      const slides = spring(thing, "x", x, dt, 0.1), turns = spring(thing, "out", chosen, dt, 0.002);
      thing.sleeve.scale.setScalar(side);
      thing.sleeve.position.set(thing.x + side * 0.01, (enter - 1) * side * 0.22, thing.out * side * 0.16);
      thing.sleeve.quaternion.slerpQuaternions(aside, straight, thing.out);
      // Seen square on, the lamp would turn the whole record grey.
      thing.black.specularIntensity = mix(1, 0.12, thing.out); thing.black.clearcoat = mix(0.25, 0.03, thing.out); thing.black.metalness = mix(0.15, 0, thing.out);
      thing.up = mix(0.38, 0.53, thing.out);
      return slides || turns || enter < 1;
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
      if (!shown || !size.side) return;
      // A late frame is shown where it should be by then, but never further on than three frames.
      const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)), table = target(), { cx, cy } = aim(table);
      last = now;
      born ||= now;
      let moving = false, shade = fresh;
      rack.quaternion.copy(tilt);
      floor.scale.set(size.w, 1, size.side * 1.2);
      rack.position.set(0, -(size.h - CAPTION) / 2 + 7, 0);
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
        disc.visible = i !== on || !!flight;
        if (thing.way > 0) return carry(thing, table, cx, cy);
        seat(thing, thing.up);
        disc.position.copy(home); disc.quaternion.copy(facing); disc.scale.setScalar(size.side);
      });
      letter(!moving && !busy, cx, cy);
      if (shade || shaded) renderer.shadowMap.needsUpdate = true;
      shaded = shade;
      renderer.render(world, camera);
      arrived.forEach((flight) => flight.done()); // The turntable shows its own record from here on.
      canvas.style.opacity = 1;
      // The plain sleeves go once the drawing covers them.
      if (fresh) { fresh = false; const visit = shown; setTimeout(() => { if (shown === visit && scene) root.classList.add("is-drawn"); }, 260); }
      if (moving) raf = requestAnimationFrame(frame);
    }
    let shaded = true;
    // Once the sleeve in hand is still, its words are set by the page itself, which no picture can match.
    let sheetOf = -1;
    const type = document.createElement("div");
    type.className = "sleeves__words";
    function letter(still, cx, cy) {
      things.forEach((thing, i) => { thing.ink.visible = !(still && i === selected); });
      type.hidden = !still;
      if (!still) return;
      if (sheetOf !== selected) { sheetOf = selected; type.replaceChildren(printed(records[selected], selected)); }
      const { sleeve } = things[selected], spot = (x, y) => {
        at.set(x, y, THICK / 2).applyMatrix4(sleeve.matrixWorld);
        const k = FAR / (FAR - at.z);
        return [cx + at.x * k, cy - at.y * k];
      };
      sleeve.updateWorldMatrix(true, false);
      const [x0, y0] = spot(0, 1), [x1, y1] = spot(1, 0);
      type.style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`;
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
    listen(window, "resize", wake);
    listen(window, "scroll", wake, { passive: true, capture: true });
    // The next opening makes it again.
    canvas.addEventListener("webglcontextlost", () => {
      scene = making = null;
      shut();
      root.classList.remove("is-drawn");
      if (shown) dress();
    });
    let leaving = 0;
    // settled: in the places of the plain sleeves, without coming in.
    function open(settled) {
      clearTimeout(leaving);
      born = settled ? -1e4 : 0; sheetOf = -1; fresh = true;
      things.forEach((thing, i) => Object.assign(thing, { x: null, out: settled && i === selected ? 1 : 0, way: 0, speed: { x: 0, out: 0, way: 0 }, flight: null }));
      document.body.append(canvas, type);
      wake();
    }
    // Drawing stops, and the large picture is given back; what was made stays.
    function shut() {
      cancelAnimationFrame(raf); raf = 0;
      things.forEach((t) => { t.flight?.done(); t.flight = null; });
      canvas.style.opacity = 0;
      type.remove();
      leaving = setTimeout(() => { canvas.remove(); width = height = 0; renderer.setPixelRatio(1); renderer.setSize(2, 2); }, 180);
    }
    return { wake, fly, open, shut };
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
