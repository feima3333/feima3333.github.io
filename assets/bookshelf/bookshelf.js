// The bookshelf: one paper as a pencilled book that turns into a real one when it is taken down.
// The scene is 3D. At rest it is drawn as pencil: outlines and hatching made from the same models.
import * as THREE from "./three.js?v=2";
import { RoundedBoxGeometry, RoomEnvironment } from "./three.js?v=2";

// One entry per paper; the bookends move apart as the row grows. A new entry also needs new pictures, shelf.webp and shelf-narrow.webp.
const PATIENCE = 3000; // Milliseconds of work. A machine that needs more keeps the picture.
const BOOKS = [{
  title: "Localizing Transfer Between Memorization Tasks",
  by: "Yimiao Yu & Florentin Guth",
  // The same sentence as on the homepage.
  about: "We study transfer between memorization tasks. We find two surprising patterns, equivalent and non-equivalent transfer, and partially localize them in the weight covariance.",
  spine: "Localizing Transfer",
  year: "2026",
  number: "I", // Its place in the order of publication, in gilt on the spine and at the foot of the cover.
  tint: "#8a241a",
  links: [
    ["arXiv", "https://arxiv.org/abs/2610.00771"],
    ["PDF", "https://arxiv.org/pdf/2610.00771"],
    ["GitHub", "https://github.com/feima3333/transfer-between-memorization-tasks"],
  ],
}];
// A canvas that is to be given back has to be held on to, and nothing else of its shelf.
const waiting = new Set();
function wait(canvas, again) {
  waiting.add(canvas);
  canvas.addEventListener("webglcontextrestored", () => { waiting.delete(canvas); canvas.width = canvas.height = 1; again(); }, { once: true });
}

// container: a block element with a height, and in it .bookshelf__still, a picture of the shelf that links to the paper.
// The picture stands there from the start; the drawing takes its place, unless it cannot be made here.
// rest() resolves when there is time for the next piece of work, so the shelf can be made while something else moves.
// faded() says whether the fade at the foot of the screen has been drawn before on this page.
// asked() says whether someone waits for the book: then being there soon counts for more than a smooth page.
// again() is called when the graphics card, having dropped the shelf, can make another: ask for a new one then.
// Resolves to { show, hide, destroy }, or to null where the picture stays. show(true) also takes down the first book,
// and show() says whether there is a drawing to see.
export async function createBookshelf(container, { rest = () => Promise.resolve(), faded = () => false, asked = () => false, again = () => {} } = {}) {
  const shelf = document.createElement("div"), layer = document.createElement("div");
  const still = () => {
    layer.remove(); shelf.remove();
    container.classList.remove("is-drawn");
  };
  // The card can drop everything at any moment, also halfway through the making. The picture takes over, and nothing of
  // this shelf is used again or kept.
  let made = null, end = () => {}, drop;
  const dropped = new Promise((go, stop) => { drop = () => stop(new Error("The graphics card dropped it.")); });
  dropped.catch(() => {});
  function finish() {
    const held = [layer, shelf].some((part) => part.contains(document.activeElement));
    end(); still();
    made = null; end = () => {};
    if (held) container.querySelector(".bookshelf__still").focus({ preventScroll: true });
  }
  function watch(canvas, ending) {
    end = ending;
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault(); // Or it is never given back.
      drop(); finish();
      canvas.remove();
      wait(canvas, again);
    }, { once: true });
  }
  let worked = 0, since = performance.now();
  const pause = async () => {
    worked += performance.now() - since;
    if (worked > PATIENCE) throw new Error("This machine would be slow with it.");
    await Promise.race([dropped, rest()]);
    since = performance.now();
  };
  // For long work: rests only when a good part of a frame has gone.
  pause.often = () => (performance.now() - since > 5 ? pause() : null);
  // Once the shelf is shown, wait for the page without counting time against its construction.
  pause.whenQuiet = rest;
  // Waiting, for the network or for the graphics card, is not work.
  pause.over = async (promise) => { worked += performance.now() - since; const value = await Promise.race([dropped, promise]); since = performance.now(); return value; };
  container.append(shelf);
  try {
    made = await build(container, shelf, layer, watch, pause, faded, asked);
    return {
      show: (open) => !!made && made.show(open),
      hide() { if (made) made.hide(); },
      destroy: finish,
    };
  } catch (error) {
    console.info("The bookshelf stays a picture.", error);
    finish();
    return null;
  }
}

async function build(container, shelf, layer, watch, rest, faded, asked) {
  shelf.className = "bookshelf__shelf";
  // What the keyboard reaches: one button for each book. The mouse picks in the drawing itself.
  const spines = BOOKS.map((b) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Take down the book: ${b.title}`);
    shelf.append(button);
    return button;
  });
  layer.className = "bookshelf bookshelf--layer";
  layer.tabIndex = -1;
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-modal", "true");
  layer.innerHTML = `<div class="bookshelf__veil"></div><canvas aria-hidden="true"></canvas>
    <p class="bookshelf__words"></p><div inert><svg class="bookshelf__type" viewBox="0 0 900 1420" preserveAspectRatio="none" aria-hidden="true"></svg></div><div class="bookshelf__links"></div>
    <div class="bookshelf__bar"><button type="button">Put back</button></div>`;
  const canvas = layer.querySelector("canvas"), back = layer.querySelector("button"), printed = layer.querySelector(".bookshelf__links"), type = layer.querySelector(".bookshelf__type");
  const stops = new AbortController();
  const listen = (on, type, act, options) => on.addEventListener(type, act, { ...(options === true ? { capture: true } : options), signal: stops.signal });
  document.body.append(layer);
  const narrow = matchMedia("(max-width: 640px)"), screen = { w: innerWidth, h: innerHeight }; // without the scroll bar

  const PI = Math.PI;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (p, a, b) => { const x = clamp((p - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
  const mix = (a, b, k) => a + (b - a) * k;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // Book size. Origin: middle of the spine. x runs to the fore-edge, +z is the front cover.
  const W = 0.9, H = 1.42, T = 0.23, BOARD = 0.022, PW = W - 0.03, PH = H - 0.06;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // A phone has the most pixels to an inch and the least to draw them with. There the picture is a little coarser, the
  // shelf is drawn once when the book leaves it, and the pages turn a little slower, since a phone shows fewer steps of
  // the way. (The canvas itself only shows finished pictures.)
  const LEAN = matchMedia("(hover: none)").matches;
  const LATE = LEAN ? 0.05 : 0.1; // After a longer wait than this, in seconds, a book goes on from where it was instead of leaping, unless every frame is late.
  const PULL = 2.6; // seconds
  // How far each part of the way has come when a book is p along: out of the row, over to the reader, open, each leaf
  // turned, and the shelf faded. The book moves as soon as it is touched and opens while it still comes nearer, so that
  // it never seems to wait. On a larger screen it comes clear of the shelf before it turns, or the board would cut a
  // corner off it.
  const swift = (p, a, b, n) => { const x = clamp((p - a) / (b - a)); return 1 - (1 - x) ** (n + 1) * (1 + (n + 1) * x); }; // Off quickly, and home over n times as long.
  const PHONE = matchMedia("(hover: none) and (max-width: 640px), (hover: none) and (max-height: 500px)");
  const WAY = {
    out: (p) => swift(p, 0, 0.26, 3), move: (p) => swift(p, PHONE.matches ? 0 : 0.09, 0.6, 2), open: (p) => swift(p, 0.32, 1, 2),
    leaf: (p, k) => swift(p, 0.47 + 0.05 * k, 0.86 + 0.05 * k, 2), away: (p) => ease(p, 0.08, 0.5), inside: 0.32,
  };

  // The canvas itself only ever shows one finished picture, so it needs neither smoothing nor depth of its own.
  let renderer = null, api = null;
  watch(canvas, () => { if (api) api.hide(); stops.abort(); if (renderer) renderer.dispose(); });
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  // three.js would ask the card these two things later, when it is busy with the shaders of the ledge, and wait. It remembers the answers.
  renderer.capabilities.getMaxAnisotropy(); renderer.extensions.has("KHR_parallel_shader_compile");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // The passes that need new shadows ask for them.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  await rest();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.z = 6;
  // Lay the type out once in the reading view, even while the shelf has the picture's perspective.
  const printCamera = camera.clone();
  printCamera.updateMatrixWorld();
  // Has the shaders of something made beside the page. Without `to` they are for the screen.
  const begin = (what, to = null, where = null) => {
    const materials = [];
    what.traverse((o) => { if (o.material) materials.push(...[o.material].flat()); });
    renderer.setRenderTarget(to);
    const done = renderer.compileAsync(what, camera, where);
    renderer.setRenderTarget(null);
    renderer.getContext().flush();
    return { materials, done };
  };
  const end = async (...all) => {
    for (const { done } of all) await rest.over(done);
    // Its first use asks the card about it, which waits for all that the card has been given by then. So that is asked now.
    await rest.over(finished());
    for (const { materials } of all) for (const m of materials) { renderer.properties.get(m).currentProgram?.getUniforms(); await rest.often(); }
  };
  const apart = (...all) => end(begin(...all));
  // Once a frame, and not only when there is time: what the graphics card is given in one frame it does in one go.
  const nextFrame = () => new Promise((go) => { requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 200); });
  {
    // The light of a room, blurred in a dozen steps. Together they would hold up the page for several frames, so each
    // is put off until there is time for it.
    const pmrem = new THREE.PMREMGenerator(renderer), steps = [], blur = pmrem._renderCube;
    pmrem._renderCube = (to, level, material) => {
      const values = Object.entries(material.uniforms).map(([name, { value }]) => [name, value]);
      steps.push([material, () => { for (const [name, value] of values) material.uniforms[name].value = value; blur.call(pmrem, to, level, material); }]);
    };
    const room = new RoomEnvironment(), known = new Map(), small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    await apart(room, small);
    scene.environment = pmrem.fromScene(room, 0.03).texture;
    for (const [material] of steps) if (!known.has(material)) { await rest(); pmrem._boxMesh.material = material; known.set(material, begin(pmrem._boxMesh, small)); }
    for (const [material, step] of steps) {
      if (known.get(material)) { await end(known.get(material)); known.set(material, null); }
      await rest(); step();
    }
    scene.environmentIntensity = 0.5;
  }
  // Resolves when the graphics card has done all it was given, or after two seconds. The page goes on meanwhile.
  async function finished() {
    const gl = renderer.getContext(), mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 2000;
    gl.flush();
    do await new Promise((go) => setTimeout(go, 1)); while (mark && gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() < end);
    gl.deleteSync(mark);
  }
  await rest.over(finished()); // So that the time it takes is known.
  await rest();
  const key = new THREE.DirectionalLight(0xffecd0, 2.5);
  key.position.set(-1.7, 2.9, 5.4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(LEAN ? 1024 : 2048);
  key.shadow.radius = LEAN ? 4.5 : 9;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -2.8, right: 2.8, top: 2.2, bottom: -2.2, near: 1, far: 12 });
  scene.add(key, key.target);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.ShadowMaterial({ color: 0x4a2408, opacity: 0.45 }));
  wall.receiveShadow = true;
  scene.add(wall);
  // ── drawn surfaces ───────────────────────────────────────────────────────
  // aside: drawn by the processor. The large pages are, on a computer: the graphics card takes much longer to fetch a
  // picture of its own from a canvas than to be handed one, and everything on the page waits for that.
  function sheet(w, h, draw, aside = false) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d", { willReadFrequently: aside && !LEAN }), w, h);
    return c;
  }
  function tex(c, colour = true) {
    const t = new THREE.CanvasTexture(c);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lattice = Array.from({ length: 65536 }, rnd);
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j);
    const at = (a, b) => lattice[((b & 255) << 8) | (a & 255)];
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
  const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.08;
  async function pixels(w, h, f) {
    const d = new ImageData(w, h);
    for (let y = 0, k = 0; y < h; y++) {
      if (y % 8 === 0) await rest.often();
      for (let x = 0; x < w; x++, k += 4) {
        const c = f(x, y);
        d.data[k] = c[0]; d.data[k + 1] = c[1]; d.data[k + 2] = c[2]; d.data[k + 3] = c[3] ?? 255;
      }
    }
    return sheet(d.width, d.height, (g) => g.putImageData(d, 0, 0), true);
  }
  const grain = tex(await pixels(512, 512, (x, y) => { const n = 255 * clamp(0.75 * Math.abs(noise(x / 5, y / 5) - 0.5) * 2 + 0.35 * noise(x / 2, y / 2)); return [n, n, n]; }), false);
  grain.wrapS = grain.wrapT = THREE.MirroredRepeatWrapping;
  // "multiply" is not used in any of these: for each stroke of it the graphics card first copies the whole picture, and
  // everything on the page waits. Colours that come out the same are laid over what is there instead.
  const mottled = await pixels(256, 384, (x, y) => [0, 0, 0, 165 - 150 * fbm(x / 38, y / 38)]); // How much darker the leather is.

  await rest();

  // Inside of a board: the leather turned over its edges, and plain paper.
  const turnIn = (tint) => sheet(420, 660, (g, w, h) => {
    g.fillStyle = tint; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(20,6,2,.45)"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#efe1c4"; g.fillRect(20, 20, w - 40, h - 40);
  });
  const edgeLines = tex(sheet(64, 256, (g, w, h) => {
    g.fillStyle = "#e6d5b2"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(90,60,25,${0.1 + rnd() * 0.3})`; g.fillRect(i, 0, 0.6, h); }
  }));
  const edgeLinesFlat = edgeLines.clone();
  edgeLinesFlat.center.set(0.5, 0.5); edgeLinesFlat.rotation = PI / 2;

  // The italic comes in one weight only; a hairline round it keeps it readable at this size.
  function firm(g, text, x, y) { g.fillText(text, x, y); g.lineWidth = 1.5; g.strokeStyle = g.fillStyle; g.strokeText(text, x, y); }
  function lines(g, text, font, x, y, width, lead, write = (t, ...at) => g.fillText(t, ...at)) {
    g.font = font;
    const out = [];
    let row = "";
    for (const word of text.split(" ")) {
      if (row && g.measureText(row + " " + word).width > width) { out.push(row); row = word; } else row = row ? row + " " + word : word;
    }
    out.push(row);
    out.forEach((r, i) => write(r, x, y + i * lead));
    return y + out.length * lead;
  }

  // Leather with gilding: the same drawing makes the colour and the metal mask.
  function leather(w, h, tint, art) {
    const colour = sheet(w, h, (g) => {
      g.fillStyle = tint; g.fillRect(0, 0, w, h);
      g.drawImage(mottled, 0, 0, w, h);
      const e = Math.min(w, h) * 0.12;
      for (const [x0, y0, x1, y1] of [[0, 0, e, 0], [w, 0, w - e, 0], [0, 0, 0, e], [0, h, 0, h - e]]) {
        const s = g.createLinearGradient(x0, y0, x1, y1);
        s.addColorStop(0, "rgba(20,6,2,.5)"); s.addColorStop(1, "rgba(20,6,2,0)");
        g.fillStyle = s; g.fillRect(0, 0, w, h);
      }
      g.fillStyle = g.strokeStyle = "#f2cd84"; art(g, w, h);
    });
    const mask = sheet(w, h, (g) => {
      g.fillStyle = "rgb(0,150,0)"; g.fillRect(0, 0, w, h);
      g.fillStyle = g.strokeStyle = "rgb(0,88,235)"; art(g, w, h);
    });
    const m = tex(mask, false), b = grain.clone();
    b.repeat.set(w / 420, h / 420);
    return new THREE.MeshStandardMaterial({ map: tex(colour), metalnessMap: m, roughnessMap: m, metalness: 1, roughness: 1, bumpMap: b, bumpScale: 1.1, side: THREE.DoubleSide });
  }
  function frame(g, w, h) {
    const r = (i, t) => { g.lineWidth = t; g.strokeRect(i, i, w - 2 * i, h - 2 * i); };
    r(38, 5); r(50, 1.6); r(98, 1.6);
    // Little leaf at each inner corner.
    for (const [x, y, a] of [[98, 98, 0], [w - 98, 98, 90], [w - 98, h - 98, 180], [98, h - 98, 270]]) {
      g.save(); g.translate(x, y); g.rotate((a * PI) / 180); g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(0, 0); g.bezierCurveTo(30, 6, 66, 22, 74, 66); g.bezierCurveTo(48, 62, 16, 34, 0, 0);
      g.moveTo(0, 0); g.lineTo(58, 50);
      g.moveTo(26, 6); g.bezierCurveTo(60, -2, 92, 10, 108, 30); g.moveTo(6, 26); g.bezierCurveTo(-2, 60, 10, 92, 30, 108);
      g.stroke();
      for (const [px, py] of [[112, 34], [34, 112], [82, 76]]) { g.beginPath(); g.arc(px, py, 4.5, 0, 7); g.fill(); }
      g.restore();
    }
  }
  const FONT = (px, more = "") => `${more} ${px}px "EB Garamond", serif`;
  // The device: a training curve and its midpoint, 240 by 128.
  const EMBLEM = new Path2D("M 123.692973 56.344156 C 130.78009 46.230788 136.753681 37.119765 144.798896 29.916753 C 153.914636 21.755284 163.3151 16.736022 174.269361 13.723176 C 183.15927 11.278107 192.779512 10.229529 203.876967 9.612965 C 214.190466 9.039957 228.944793 8.720534 231.328654 8.671346 L 228.675205 11.330648 C 221.295088 11.505928 212.82501 11.819081 204.123033 12.718051 C 192.164143 13.95348 183.091469 15.954377 175.730639 18.475693 C 165.440597 22.000356 156.985643 27.059164 148.801104 34.386914 C 137.611299 44.405326 130.485839 52.858012 126.230818 58.218399 A 8.5 8.5 0 0 1 116.307027 71.655844 C 109.21991 81.769212 103.246319 90.880235 95.201104 98.083247 C 86.085364 106.244716 76.6849 111.263978 65.730639 114.276824 C 56.84073 116.721893 47.220488 117.770471 36.123033 118.387035 C 25.809534 118.960043 11.055207 119.279466 8.671346 119.328654 L 11.324795 116.669352 C 18.704912 116.494072 27.17499 116.180919 35.876967 115.281949 C 47.835857 114.04652 56.908531 112.045623 64.269361 109.524307 C 74.559403 105.999644 83.014357 100.940836 91.198896 93.613086 C 102.388701 83.594674 109.514161 75.141988 113.769182 69.781601 A 8.5 8.5 0 0 1 123.692973 56.344156 Z");
  function device(g, x, y, width, bold = 0) {
    g.save(); g.translate(x, y); g.scale(width / 240, width / 240); g.translate(-120, -64); g.fill(EMBLEM);
    if (bold) { g.lineWidth = bold; g.stroke(EMBLEM); }
    g.restore();
  }
  function coverArt(b) {
    return (g, w, h) => {
      frame(g, w, h);
      g.textAlign = "center";
      lines(g, b.title, FONT(68, "500"), w / 2, h * 0.47, w * 0.66, 78);
      lines(g, b.by, FONT(38, "italic"), w / 2, h * 0.72, w * 0.7, 44);
      device(g, w / 2, h * 0.27, 330);
      g.font = FONT(46, "500"); g.fillText(b.number, w / 2, h * 0.872);
    };
  }
  const BANDS = [0.13, 0.31, 0.79, 0.91];
  function spineArt(b) {
    return (g, w, h) => {
      for (const y of [0.025, 0.975, ...BANDS.flatMap((v) => [v - 0.018, v + 0.018])]) g.fillRect(0, y * h - 1.5, w, 3);
      g.textAlign = "center"; g.textBaseline = "middle";
      device(g, w * 0.54, h * 0.22, 142, 7);
      g.save(); g.translate(w / 2, h * 0.55); g.rotate(PI / 2);
      g.font = FONT(74, "600"); g.fillText(b.spine, 0, 3, h * 0.42); g.restore();
      g.font = FONT(50, "600"); g.fillText(b.year, w / 2, h * 0.852);
      g.font = FONT(52, "600"); g.fillText(b.number, w / 2, h * 0.0705);
      g.textBaseline = "alphabetic";
    };
  }
  // The opening: the left page carries only a faint device, the right one is set like a paper on the homepage.
  const INK = "#140903", RED = "#6e1305", PAGE = [900, 1420], MARGIN = 96, DENSE = LEAN ? 1.25 : 2;
  // Rag paper, with the gutter at its left: uneven in tone, a fine grain and loose fibres, darker where it goes into
  // the gutter and a little at its edges. Nothing in it repeats or runs straight, or it reads as a grid behind the type.
  await rest();
  const felt = await pixels(PAGE[0] / 2, PAGE[1] / 2, (x, y) => {
    const broad = fbm((x * 0.8 + y * 0.6) / 95 + 9, (y * 0.8 - x * 0.6) / 95 + 90);
    const pulp = noise((x * 0.6 - y * 0.8) / 5.3 + 300, (y * 0.6 + x * 0.8) / 7.1 + 300), fine = noise((x * 0.92 + y * 0.39) / 1.3 + 700, (y * 0.92 - x * 0.39) / 1.3 + 700);
    const n = 1 - 0.13 * (1 - broad) - 0.04 * pulp - 0.05 * fine;
    return [250 * n, 239.1 * n, 216 * n];
  });
  await rest();
  // A piece at a time.
  const blank = sheet(PAGE[0] * DENSE, PAGE[1] * DENSE, (g) => g.scale(DENSE, DENSE), true);
  {
    const g = blank.getContext("2d"), [w, h] = PAGE, BAND = h / 4, kept = seed;
    for (let y = 0; y < h; y += BAND) {
      g.save(); g.beginPath(); g.rect(0, y, w, BAND); g.clip();
      g.drawImage(felt, 0, 0, w, h);
      g.restore();
      await rest();
    }
    for (let i = 0; i < 1100; i++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * 2 * PI, l = 4 + rnd() * rnd() * 30, bow = (rnd() - 0.5) * l;
      g.strokeStyle = `rgba(76,38,0,${0.867 * (0.05 + 0.13 * rnd())})`; g.lineWidth = 0.6 + rnd() * 0.7;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + (Math.cos(a) * l) / 2 - Math.sin(a) * bow, y + (Math.sin(a) * l) / 2 + Math.cos(a) * bow, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    seed = kept;
    await rest();
    // From one line to another, and over no more of the page than that.
    const shadow = (x0, y0, x1, y1, ...stops) => {
      const f = g.createLinearGradient(x0, y0, x1, y1);
      for (const [at, a] of stops) f.addColorStop(at, `rgba(55,27,0,${0.851 * a})`);
      g.fillStyle = f; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || w, Math.abs(y1 - y0) || h);
    };
    shadow(0, 0, w * 0.34, 0, [0, 0.62], [0.08, 0.4], [0.22, 0.2], [0.5, 0.07], [1, 0]);
    shadow(w, 0, w * 0.86, 0, [0, 0.2], [0.25, 0.09], [1, 0]);
    shadow(0, 0, 0, h * 0.09, [0, 0.15], [1, 0]);
    shadow(0, h, 0, h * 0.9, [0, 0.18], [1, 0]);
  }
  await rest();
  // The edges of the pages underneath, each a little further out than the one above.
  const PILE = 0.021, pile = tex(sheet(64, 16, (g, w, h) => {
    g.fillStyle = "#dfcca4"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const x = (i * w) / 5, f = g.createLinearGradient(x, 0, x + w / 5, 0);
      f.addColorStop(0, "rgba(66,40,16,.8)"); f.addColorStop(0.4, "rgba(66,40,16,.22)"); f.addColorStop(1, "rgba(66,40,16,.04)");
      g.fillStyle = f; g.fillRect(x, 0, w / 5, h);
    }
  }));
  // Where each word of a line begins.
  const words = (g, text, x) => text.split(" ").map((word, i, all) => [word, x + g.measureText(all.slice(0, i).map((o) => `${o} `).join("")).width]);
  // Returns the page, where its links are ([x, y, width, height] on a page of 900 by 1420), and its lines of type,
  // which the page sets again over the drawing once the book lies still.
  function paperPage(b) {
    const spots = [], type = [];
    const page = sheet(PAGE[0] * DENSE, PAGE[1] * DENSE, (g) => {
      const wide = PAGE[0] - 2 * MARGIN + 24;
      const set = (write) => (text, x, y) => { type.push({ text, words: words(g, text, x), x, y, font: g.font, fill: g.fillStyle, firm: write === firm }); if (write === firm) firm(g, text, x, y); else g.fillText(text, x, y); };
      g.drawImage(blank, 0, 0); g.scale(DENSE, DENSE);
      g.textAlign = "left"; g.fillStyle = INK;
      let y = lines(g, b.title, FONT(80, "600"), MARGIN, 300, wide, 90, set());
      y = lines(g, b.by, FONT(52, "italic"), MARGIN, y + 6, wide, 60, set(firm));
      y = lines(g, b.about, FONT(54, "600"), MARGIN, y + 42, wide, 70, set()) + 62;
      g.fillStyle = RED; g.font = FONT(62, "600");
      let x = MARGIN;
      for (const [name] of b.links) {
        const width = g.measureText(name).width;
        set()(name, x, y); g.fillRect(x, y + 14, width, 3); type.push({ x, y: y + 14, width, fill: g.fillStyle });
        spots.push([x - 24, y - 82, width + 48, 124]);
        x += width + 74;
      }
    }, true);
    return { page, spots, type };
  }
  // The left page is the same paper turned upside down, so that the two do not mirror each other.
  // On an upright screen only the strip beside the gutter is seen, so the device stands there and is smaller.
  function drawFacing(g, tall) {
    g.save(); g.setTransform(-1, 0, 0, -1, PAGE[0] * DENSE, PAGE[1] * DENSE); g.drawImage(blank, 0, 0); g.restore();
    g.save(); g.scale(DENSE, DENSE); g.globalAlpha = tall ? 0.42 : 0.24; g.fillStyle = RED;
    if (tall) device(g, 752, 690, 190); else device(g, PAGE[0] / 2, 690, 400);
    g.restore();
  }

  // ── pencil ───────────────────────────────────────────────────────────────
  // Every mesh has two materials: the real one, and white card, which the pencil pass turns into
  // outlines and hatching. In the real one the furniture only hides what stands behind it.
  const card = (art, w, h, ground = "#fff") => new THREE.MeshStandardMaterial({
    map: art ? tex(sheet(w, h, (g) => { g.fillStyle = ground; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = "#000"; art(g, w, h); })) : null,
    roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  const cardPlain = card(), hidden = new THREE.MeshBasicMaterial({ colorWrite: false });
  const shade = (v) => { const m = cardPlain.clone(); m.color.setScalar(v); return m; };
  const cardWood = shade(0.3), cardSide = shade(0.42);
  const cardEdge = card((g, w, h) => { g.globalAlpha = 0.35; for (let i = 3; i < w; i += 7) g.fillRect(i, 0, 1, h); g.globalAlpha = 1; }, 64, 256);

  const size = new THREE.Vector2(), target = (samples = 4) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
  const light = target(LEAN ? 0 : 4), shape = target(0), real = target();
  const row = BOOKS.length > 1 ? target() : real; // A single book is either on the shelf or in the hand, never both.
  // Smooth edges take four samples for every pixel, by far the most memory of all. These pictures are drawn one after
  // another, so they all use the samples of `real`, and each keeps only its finished pixels. three.js has no way to ask
  // for that, so what it made is changed here, whenever it is made.
  function share(t) {
    const gl = renderer.getContext(), made = renderer.properties.get(t), from = renderer.properties.get(real);
    if (made.__webglFramebuffer || renderer.extensions.has("WEBGL_multisampled_render_to_texture")) return; // With that the samples are never stored.
    renderer.initRenderTarget(t);
    const attach = (point, buffer) => gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER, made.__webglFramebuffer);
    attach(gl.DEPTH_ATTACHMENT, null); // Finished pixels have no use for depth.
    gl.deleteRenderbuffer(made.__webglDepthbuffer);
    delete made.__webglDepthbuffer;
    if (t !== real) {
      renderer.state.bindFramebuffer(gl.FRAMEBUFFER, made.__webglMultisampledFramebuffer);
      attach(gl.COLOR_ATTACHMENT0, from.__webglColorRenderbuffer[0]);
      attach(gl.DEPTH_ATTACHMENT, from.__webglDepthRenderbuffer);
      for (const own of [...made.__webglColorRenderbuffer, made.__webglDepthRenderbuffer]) gl.deleteRenderbuffer(own);
      made.__webglColorRenderbuffer = [];
      delete made.__webglDepthRenderbuffer;
    }
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // The pencil strokes of the shelf without the book, and with it: hatching and outlines, how strong they are and
  // nothing else.
  const strokes = new THREE.WebGLRenderTarget(4, 4, { samples: 0, depthBuffer: false }), before = strokes.clone();
  let setsOff = false;
  let kept = null, paired = false, keptHover = 0; // where the page was when they were drawn, and whether both were
  // The moving book is drawn into this much of its picture, less where the phone cannot keep up.
  const COARSE = 0.7;
  // A computer with a weak graphics card works the way a phone does. prepare() finds out.
  let thrifty = LEAN, floor = COARSE;
  const MOTION = 0.63; // Minimum linear resolution of the moving book on a large, slow desktop.
  let compact = false, measured = false;
  const gl = renderer.getContext();
  // Try the smaller targets only on a Windows desktop with a mouse. A missing adapter name keeps the old path.
  const desktop = !LEAN && !navigator.maxTouchPoints && navigator.platform === "Win32" && row === real;
  const debug = desktop && gl.getExtension("WEBGL_debug_renderer_info");
  const candidate = debug && /Radeon|Intel/.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  const large = () => screen.w >= 1760 && screen.h >= 1200 && screen.w * screen.h * sharp() ** 2 > 4e6;
  const hurry = () => candidate && large() && asked();
  // A window around the shelf, at one screen pixel per texel. Only the book travelling out of it needs a wider view.
  const crop = real.viewport.clone().set(0, 0, 1, 1), bookView = crop.clone(), reading = candidate ? target() : null;
  const moving = candidate ? target(0) : null;
  let fine = 1, allowed = 1, pace = 1, late = 0, begun = 0, lately = [];
  const shapeMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: "varying vec3 n;varying float d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;d=-p.z;gl_Position=projectionMatrix*p;}",
    fragmentShader: "varying vec3 n;varying float d;void main(){gl_FragColor=vec4(normalize(n)*(gl_FrontFacing?1.:-1.),d);}" });
  // Shadows only need depth. The material that comes with three.js takes much longer to make.
  const depth = new THREE.ShaderMaterial({ vertexShader: "void main(){gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));}", fragmentShader: "void main(){gl_FragColor=vec4(1.);}" });
  const pencil = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    uniforms: { bookView: { value: bookView }, crop: { value: crop }, light: { value: light.texture }, shape: { value: shape.texture }, real: { value: real.texture }, row: { value: row.texture }, has: { value: new THREE.Vector2() }, px: { value: V(1, 1, 1) }, slide: { value: 0 }, away: { value: 0 }, strokes: { value: strokes.texture }, before: { value: before.texture }, part: { value: 0 }, fade: { value: 0 }, fine: { value: 1 } },
    vertexShader: "varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `varying vec2 q;uniform sampler2D light,shape,real,row,strokes,before;uniform vec3 px;uniform vec4 crop,bookView;uniform float slide,away,fade,fine;uniform int part;uniform vec2 has;
  vec4 colour(vec4 R){gl_FragColor=vec4(R.a>.001?R.rgb/R.a:vec3(0.),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return vec4(gl_FragColor.rgb,1.)*R.a;}
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float gap(vec2 u,vec2 e){vec4 a=texture2D(shape,u+e),b=texture2D(shape,u-e),c=texture2D(shape,u);
    float d=abs(a.w+b.w-2.*c.w)*22.; if(min(a.w,b.w)<.01&&max(a.w,b.w)>.01)d=1.;
    return clamp(max(smoothstep(.35,.8,d),smoothstep(.28,.8,length(a.xyz-b.xyz))*.6*step(.01,min(a.w,b.w))),0.,1.);}
  float line(vec2 u,float w){vec2 e=w*px.xy;return max(max(gap(u,vec2(e.x,0)),gap(u,vec2(0,e.y))),.8*max(gap(u,e*.7),gap(u,e*vec2(.7,-.7))));}
  // One direction of hatching. need: how dark the paper has to be here.
  float stroke(vec2 p,float a,float w,float need){
    vec2 r=mat2(cos(a),-sin(a),sin(a),cos(a))*p; r.y+=2.2*(n(r*vec2(.012,.03))-.5)*w;
    float i=floor(r.y/w),f=abs(fract(r.y/w)-.5)*w;
    float t=mix(.35,1.05,need)*(.7+.6*n(vec2(r.x*.035,i*7.3)));
    return (1.-smoothstep(t-.45,t+.45,f))*step(.12+.2*h(vec2(i,floor(r.x/70.+h(vec2(i,3.))))),need);}
  float behind(vec2 k,float over){return min(max(k.x*(1.-over),k.y*mix(1.,.8,over)),.94);}
  void main(){
    if(part==3){ // The bare shelf stays put. The shadow and outline follow the moving book.
      vec2 st=q*bookView.zw+bookView.xy;
      vec4 ink=texture2D(real,st);
      // The wall is translucent, the book opaque. Its shadow supplies both the wash and the pencil.
      float shadow=away<1. && ink.a<.5 ? ink.a : 0.;
      if(shadow>0.)ink*=away*(.16/.34);
      vec4 book=ink.a>0.?colour(ink):vec4(0.);
      if(away==1. && book.a==1.){gl_FragColor=book;return;}
      vec2 u=(q-crop.xy)/crop.zw;
      if(away==1. && (abs(u.x-.5)>.5 || abs(u.y-.5)>.5)){gl_FragColor=book;return;}
      float a=behind(texture2D(strokes,u).rg,book.a)*(1.-book.a);
      if(away<1.){
        vec2 p=q/(px.xy*crop.zw)/px.z; p.y-=slide;
        vec2 d=px.xy*crop.zw*bookView.zw*px.z*.74;
        float e=abs(step(.5,texture2D(real,st+vec2(d.x,0)).a)-step(.5,texture2D(real,st-vec2(d.x,0)).a));
        e=max(e,abs(step(.5,texture2D(real,st+vec2(0,d.y)).a)-step(.5,texture2D(real,st-vec2(0,d.y)).a)));
        if(shadow>.01 || e>0.){
          float s=stroke(p,.72,4.2,smoothstep(.16,.8,shadow))*.5+shadow*.13;
          float grain=.62+.55*n(p*1.7)*n(p*.9+5.)+.22*n(p*.06);
          a=max(a,clamp(max(s*(1.-book.a),e*mix(1.,.8,book.a))*grain,0.,.94)*(1.-book.a*away));
        }
      }
      a*=1.-.9*away;
      gl_FragColor=vec4(vec3(.36,.24,.155)*mix(1.,.55,book.a)*a,a)+book*(1.-a);
      return;
    }
    if(part==2){ // Over the strokes that were kept.
      vec4 taken=colour(texture2D(real,(q*bookView.zw+bookView.xy)*fine)),full=taken+colour(texture2D(row,q))*has.y*(1.-.88*away)*(1.-taken.a);
      vec2 u=(q-crop.xy)/crop.zw;
      float a=behind(texture2D(strokes,u).rg,full.a)*(1.-taken.a);
      if(fade<1.)a=mix(behind(texture2D(before,u).rg,full.a)*(1.-taken.a*away),a,fade); // The book's own strokes go as it leaves.
      a*=1.-.9*away;
      gl_FragColor=vec4(vec3(.36,.24,.155)*mix(1.,.55,full.a)*a,a)+full*(1.-a);
      return;
    }
    vec2 p=(q*crop.zw+crop.xy)/(px.xy*crop.zw)/px.z; p.y-=slide; // css pixels that travel with the page
    vec2 j=(vec2(n(p*.045),n(p*.045+31.))-.5)*2.6*px.xy*px.z, j2=(vec2(n(p*.03+77.),n(p*.03+9.))-.5)*4.2*px.xy*px.z;
    vec4 L=texture2D(light,q); float g=L.a>.001?dot(L.rgb/L.a,vec3(.3,.59,.11))*.5:1.;
    float solid=step(.01,texture2D(shape,q).w);
    float dark=clamp(solid>.5?1.-pow(clamp(g,0.,1.),.4545)*1.06:L.a*1.0,0.,1.);
    float s=stroke(p,.72,4.2,smoothstep(.16,.8,dark))*.5;
    s=max(s,stroke(p+40.,-.5,4.6,smoothstep(.42,.95,dark))*.6*solid);
    s=max(s,stroke(p+90.,1.35,3.4,smoothstep(.62,1.,dark))*.75*solid);
    s=max(s,smoothstep(.54,.76,dark)*1.05*solid)+dark*.13;
    float e=max(.46*(line(q+j,.6*px.z)+line(q+j+px.xy*.45,.6*px.z)),line(q+j2,.5*px.z)*.36);
    float grain=.62+.55*n(p*1.7)*n(p*.9+5.)+.22*n(p*.06);
    // The books have their own colour; on the shelf they keep the drawn outline.
    vec4 taken=colour(texture2D(real,q*fine))*has.x, full=taken+colour(texture2D(row,q))*has.y*(1.-.88*away)*(1.-taken.a);
    float a=clamp(max(s*(1.-full.a),e*mix(1.,.8,full.a))*grain,0.,.94)*(1.-.9*away)*(1.-taken.a*away);
    if(part==1){gl_FragColor=vec4(s*grain,e*grain,0.,1.);return;}
    gl_FragColor=vec4(vec3(.36,.24,.155)*mix(1.,.55,full.a)*a,a)+full*(1.-a);
  }` });
  const paint = new THREE.Scene(), eye = new THREE.Camera();
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pencil); m.frustumCulled = false; paint.add(m); }
  // When the reader is waiting, compile both pencil programs while the book is built.
  const early = [], ink = hurry();
  if (ink) early.push(begin(paint, strokes), begin(paint));
  let coat = "";
  function dress(which) {
    if (coat === which) return;
    coat = which;
    scene.traverse((o) => { if (o.userData.pencil) o.material = o.userData[which]; });
  }
  const both = (mesh, drawn) => { mesh.userData.real = mesh.material; mesh.userData.pencil = drawn; coat = ""; return mesh; };
  const pass = (to) => { renderer.setRenderTarget(to); renderer.clear(); renderer.render(scene, camera); };
  // What the pencil needs to know: how light everything is, and its shape.
  function* sketch() {
    wall.visible = true;
    renderer.shadowMap.needsUpdate = true;
    dress("pencil"); pass(light);
    yield;
    wall.visible = false; scene.overrideMaterial = shapeMat; pass(shape);
    scene.overrideMaterial = null;
    dress("real");
    yield;
  }
  const sketched = () => { for (const part of sketch()); };
  // On a phone the strokes are drawn once, with the book in its place and without it, and not again until the page moves.
  function keep(b, both) {
    half(b, false);
    paired = both;
    if (all.length > 1) { b.root.visible = false; dress("real"); pass(row); b.root.visible = true; }
    renderer.setRenderTarget(null);
    kept = lift;
  }
  // While open, prepare the unleaned shadow for landing.
  const shelfHover = (b) => b.p === 1 ? 0 : b.hover;
  function half(b, there) {
    const { p, hover } = b, { part, strokes: s, before: t } = pencil.uniforms;
    if (there && !LEAN) b.hover = keptHover = shelfHover(b);
    at(b, 0);
    part.value = 1;
    s.value = t.value = null; // They cannot be read while they are written.
    b.root.visible = there;
    sketched();
    renderer.setRenderTarget(there ? before : strokes); renderer.clear(); renderer.render(paint, eye);
    renderer.setRenderTarget(null);
    s.value = strokes.texture; t.value = before.texture;
    b.root.visible = wall.visible = true;
    b.hover = hover;
    at(b, p);
  }
  // The same in two frames, while nobody waits for it: with the book on the shelf, or lying open.
  async function keepSoon(b) {
    if (compact) {
      if (kept !== lift) { frameShelf(); keep(b, false); }
      return;
    }
    if (paired && kept === lift) {
      // The empty shelf still fits. Only the book's shadow changes when it leans out.
      if (!LEAN && keptHover !== shelfHover(b)) half(b, true);
      return;
    }
    const from = lift, held = current;
    kept = null;
    half(b, true);
    await idle();
    if (shown && current === held && !closing && kept === null && lift === from) keep(b, true);
  }
  // Clip the original projection, leaving hit tests, weight of line and the phase of the hatching alone.
  function frameShelf() {
    const x = Math.floor((size.x - real.width) / 2);
    const centre = (pencil.uniforms.slide.value - shelf.clientHeight / 2) * renderer.getPixelRatio();
    const y = clamp(Math.round(centre - real.height / 2), 0, size.y - real.height);
    crop.set(x / size.x, y / size.y, real.width / size.x, real.height / size.y);
    for (const t of [light, shape, real]) t.viewport.set(-x, -y, size.x, size.y);
  }
  let readAt = null; // The last frame of the turn already drew the open book at full size.
  // Without `show` the passes run and the screen stays as it is.
  function draw(show = true) {
    const taken = all.find((o) => o.p > 0) || settling, others = all.filter((o) => o !== taken);
    pencil.uniforms.away.value = taken ? WAY.away(taken.p) : 0;
    const { has, part, fade } = pencil.uniforms;
    const small = compact && show;
    if (small && current?.p === 1 && readAt === current) return;
    if (small) readAt = current?.p === 1 ? current : null;
    if (small && (!taken || kept === null || !pictureView)) frameShelf();
    // While the shelf turns out of its picture's angle, the strokes that were kept fade as they are: drawing them anew for
    // every frame is what makes a phone stumble.
    const turning = !!pictureView && kept !== null;
    const sudden = setsOff && kept !== lift && !turning; // Taken before the strokes were there: it sets off first.
    setsOff = false;
    if (thrifty && taken && (small || (!sudden && (LEAN || taken.p < 1)))) {
      // While the book is up the shelf hardly shows, so there it can wait until nothing moves.
      if (show && kept !== lift && !turning && ((!LEAN && kept === null) || taken.p < 0.3 || !taken.goal || taken.p === 1)) keep(taken, false);
      // Clicked before idle, or moved since then: never blend in the wrong silhouette.
      if (!small && !LEAN && show && taken.p < 0.08 && (!paired || keptHover !== taken.hover)) {
        half(taken, true);
        paired = true;
      }
      part.value = small ? 3 : 2; fade.value = paired ? ease(taken.p, 0, 0.08) : 1;
    } else {
      sketched();
      if (taken) taken.root.visible = false;
      if (others.length) pass(row);
      part.value = 0;
      if (all.length > 1) kept = null; // The row now holds every book.
    }
    const surface = small && taken ? (taken.p === 1 ? reading : moving) : real;
    pencil.uniforms.real.value = surface.texture;
    pencil.uniforms.fine.value = fine;
    // A picture that was not drawn this time still holds an earlier one, so it is left out.
    has.value.set(taken ? 1 : 0, others.length ? 1 : 0);
    if (taken) {
      taken.root.visible = true;
      others.forEach((o) => { o.root.visible = false; });
      // Off the shelf the book throws a soft shadow of its own in place of the hatched one.
      const drawn = wall.material.opacity;
      wall.visible = true; wall.material.opacity = small && taken.p < 0.5 ? drawn : 0.16 * pencil.uniforms.away.value;
      furniture.traverse((o) => { o.castShadow = false; });
      renderer.shadowMap.needsUpdate = true;
      // A native crop fits the closed cover. Ease out to the full spread without moving the projection.
      if (small) {
        const k = ease(taken.p, 0.25, 0.35);
        const scale = surface === reading ? 1 : mix(1, MOTION, k);
        const w = Math.round(size.x * scale), h = Math.round(size.y * scale);
        const x = Math.round((surface.width - w) / 2);
        // The picture's camera can still be shifted towards a shelf near the edge of the window.
        const centre = 0.5 + 0.5 * taken.root.position.clone().sub(camera.position).applyMatrix4(camera.projectionMatrix).y;
        const y = Math.round(clamp(surface.height / 2 - h * centre, surface.height - h, 0));
        surface.viewport.set(x, y, w, h);
        bookView.set(x / surface.width, y / surface.height, w / surface.width, h / surface.height);
        // Draw the nearest leaf first on each side of the gutter. Hidden sheets then fail the depth test.
        if (WAY.open(taken.p) < 0.5) taken.front.renderOrder = -20;
        taken.leaves.forEach((leaf, i) => { leaf.renderOrder = -10 + (leaf.userData.t > 0.5 ? -i : i); });
      } else {
        bookView.set(0, 0, 1, 1);
        surface.viewport.set(0, 0, Math.round(surface.width * fine), Math.round(surface.height * fine));
      }
      pass(surface);
      if (small) {
        taken.front.renderOrder = 0;
        taken.leaves.forEach((leaf) => { leaf.renderOrder = 0; });
      }
      surface.viewport.set(0, 0, surface.width, surface.height);
      furniture.traverse((o) => { o.castShadow = true; });
      wall.material.opacity = drawn;
      others.forEach((o) => { o.root.visible = true; });
    }
    wall.visible = true;
    renderer.setRenderTarget(null);
    if (show) {
      renderer.clear();
      if (small && !taken) {
        const ratio = renderer.getPixelRatio();
        renderer.setViewport(-real.viewport.x / ratio, -real.viewport.y / ratio, real.width / ratio, real.height / ratio);
      }
      if (small && taken) {
        const reach = mix(0.315, 0.73, ease(taken.p, 0.22, 0.54)) * screen.h;
        renderer.setScissor(screen.w / 2 - reach, 0, reach * 2, screen.h);
        renderer.setScissorTest(true);
      }
      renderer.render(paint, eye);
      if (small && taken) renderer.setScissorTest(false);
      if (small && !taken) renderer.setViewport(0, 0, screen.w, screen.h);
    }
  }

  // ── one book ─────────────────────────────────────────────────────────────
  const SEG = 26;
  const paperMat = (map, side) => new THREE.MeshStandardMaterial({ map, side, roughness: 0.92, envMapIntensity: 0.75 });
  function mirrored(t) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; return t; }

  function spineGeometry() {
    const g = new THREE.PlaneGeometry(1, 1, 20, 220), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = (u.getX(i) - 0.5) * PI, v = 1 - u.getY(i);
      let r = 0;
      for (const b of BANDS) r += 0.013 * Math.exp(-(((v - b) / 0.0085) ** 4));
      // Seen from the spine side, u runs from the back cover to the front.
      p.setXYZ(i, -(0.055 + r) * Math.cos(a), (0.5 - v) * (H + 0.0), (T / 2 + BOARD + r * 0.4) * Math.sin(a));
    }
    g.computeVertexNormals();
    return g;
  }
  const spineGeo = spineGeometry();
  const boardGeo = new RoundedBoxGeometry(W, H, BOARD, 3, 0.009);
  const blockGeo = new THREE.BoxGeometry(PW, PH, T - 0.012);

  const unprinted = tex(blank);
  class Book {
    constructor(data) {
      this.data = data;
      this.p = 0; this.goal = 0; this.hover = 0; this.over = false;
      const root = (this.root = new THREE.Group());
      root.userData.book = this;
      const hide = leather(900, 1420, data.tint, coverArt(data)), plain = leather(300, 470, data.tint, () => {});
      const inner = new THREE.MeshStandardMaterial({ map: tex(turnIn(data.tint)), roughness: 0.7 });
      const side = leather(64, 64, data.tint, () => {});
      const c = cardPlain, cover = card(coverArt(data), 900, 1420, "#d2d2d2");
      const add = (mesh, parent = root, drawn = c) => { both(mesh, drawn); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth; parent.add(mesh); return mesh; };
      const back = add(new THREE.Mesh(boardGeo, [side, side, side, side, inner, plain]));
      back.position.set(W / 2, 0, -T / 2 - BOARD / 2);
      this.front = new THREE.Group();
      this.front.position.set(0, 0, T / 2);
      root.add(this.front);
      add(new THREE.Mesh(boardGeo, [side, side, side, side, hide, inner]), this.front, [c, c, c, c, cover, c]).position.set(W / 2, 0, BOARD / 2);
      this.spine = add(new THREE.Mesh(spineGeo, leather(230, 1420, data.tint, spineArt(data))), root, card(spineArt(data), 230, 1420, "#c4c4c4"));
      const cream = new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.95 });
      const fore = new THREE.MeshStandardMaterial({ map: edgeLines, roughness: 0.95 }), top = new THREE.MeshStandardMaterial({ map: edgeLinesFlat, roughness: 0.95 });
      add(new THREE.Mesh(blockGeo, [fore, fore, top, top, cream, cream]), root, [cardEdge, cardEdge, c, c, c, c]).position.set(PW / 2, 0, -0.006);
      {
        const band = add(new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.16), new THREE.MeshStandardMaterial({ color: 0x8c1f16, roughness: 0.6, side: THREE.DoubleSide })));
        band.position.set(PW * 0.42, -H / 2 - 0.05, 0);
      }
      for (const [parent, x, z] of [[root, PW - 0.001, T / 2 - 0.012], [this.front, PW - 0.014, -0.004]]) {
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(PILE, PH - 0.012), new THREE.MeshStandardMaterial({ map: pile, roughness: 0.95, side: THREE.DoubleSide }));
        edge.position.set(x + PILE / 2, 0, z);
        edge.receiveShadow = true; both(edge, c); parent.add(edge);
      }
      this.leaves = [];
    }
    // The last leaf that turns: the book stops at this opening.
    get last() { return 2; }
    // The leaves are made when the book is about to be taken, and released when another one is.
    bind() {
      if (this.leaves.length) return;
      const { page, spots, type } = this.printed || paperPage(this.data);
      this.printed = null;
      this.spots = spots; this.type = type;
      this.tall = view.tall;
      this.facing = sheet(PAGE[0] * DENSE, PAGE[1] * DENSE, (g) => drawFacing(g, this.tall), true);
      // The bare pages share one picture, which the back of a leaf shows the other way round, with the gutter on its side.
      const front = tex(page), back = mirrored(tex(this.facing)), bare = unprinted;
      [[bare, bare], [bare, bare], [bare, back], [front, bare], [bare, bare]].forEach(([a, b]) => {
        const g = new THREE.PlaneGeometry(PW, PH, SEG, 1);
        const leaf = new THREE.Group();
        for (const [map, back] of [[a, false], [b, true]]) {
          const m = new THREE.Mesh(g, paperMat(map, back ? THREE.BackSide : THREE.FrontSide));
          m.castShadow = !back; m.receiveShadow = true; m.customDepthMaterial = depth;
          m.material.shadowSide = THREE.DoubleSide; both(m, cardPlain);
          leaf.add(m);
        }
        leaf.userData = { t: -1, g };
        this.root.add(leaf);
        this.leaves.push(leaf);
      });
    }
    // The screen was turned: the device on the left page moves to where it can be seen.
    turn() {
      if (!this.leaves.length || this.tall === view.tall) return;
      this.tall = view.tall;
      drawFacing(this.facing.getContext("2d"), this.tall);
      this.leaves[this.last].children[1].userData.real.map.needsUpdate = true;
    }
    // The page that is read: printed while it moves, bare while the browser sets its words.
    bare(yes) {
      const sheet = this.leaves[3]?.children[0].userData.real;
      if (!sheet) return;
      this.print ||= sheet.map;
      sheet.map = yes ? unprinted : this.print;
    }
    get papers() { return this.leaves.flatMap((leaf) => leaf.children.map((m) => m.userData.real)); }
    release() {
      if (this.p > 0) return;
      this.bare(false); this.print = null;
      this.papers.forEach((m) => { if (m.map !== unprinted) m.map.dispose(); m.dispose(); });
      this.leaves.forEach((leaf) => { leaf.userData.g.dispose(); this.root.remove(leaf); });
      this.leaves = []; this.printed = null;
      this.ready = false;
    }
    bend(leaf, k, open) {
      const { g, t } = leaf.userData, p = g.attributes.position, n = this.leaves.length, ds = PW / SEG;
      const lift = 0.0016;
      let x = 0, z = T / 2 - 0.004 + lift * mix(n - k, k + 1, t);
      for (let i = 0; i <= SEG; i++) {
        const s = i / SEG;
        // The free edge leads and the gutter follows; at rest each leaf rises out of the gutter.
        // It turns only as far as the cover has: ahead of it, the cover would come through the paper.
        const c = clamp(t * 1.55 - 0.55 * (1 - s)), a = PI * open * c * c * (3 - 2 * c);
        const rest = open * (0.75 * Math.exp(-s * 11) - 0.055 * (1 - Math.exp(-s * 11)));
        const angle = a + rest * Math.cos(a); // Where it has not turned yet it lies on the page below, or that would show through.
        for (const j of [i, i + SEG + 1]) p.setXYZ(j, x, p.getY(j), Math.max(z, T / 2 - 0.004));
        x += Math.cos(angle) * ds; z += Math.sin(angle) * ds;
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
    step(dt) {
      const speed = dt / (calm.matches ? 0.01 : PULL), before = this.p;
      // On the way back it hurries through what the way out does slowest, so that this sets off at once too.
      this.p = this.goal ? Math.min(1, this.p + speed) : Math.max(0, this.p - speed * (1.25 + 1.5 * ease(this.p, 0.8, 1)));
      if (this.goal && this.p > WAY.inside - 0.03) { this.bind(); pourOut(); } // Until then prepare() goes on with them.
      const h0 = this.hover;
      // Taken, it goes on from where it leaned out under the mouse.
      if (!this.goal) this.hover += ((this.over ? 1 : 0) - this.hover) * (1 - Math.exp(-dt * 9));
      // A zero-time snapshot during an early return must not finish the lean.
      if (!this.goal && (dt || LEAN || !thrifty) && Math.abs(this.hover - h0) < 1e-4) this.hover = this.over ? 1 : 0;
      let busy = this.p !== before || this.hover !== h0;
      const open = WAY.open(this.p);
      this.front.rotation.y = -PI * open * 0.996;
      // The front edge of the spine sinks below the pages as the joint opens.
      this.spine.scale.z = 1 - 0.3 * open; this.spine.position.z = -0.045 * open; this.spine.position.x = 0.012 * open;
      this.leaves.forEach((leaf, k) => {
        const u = leaf.userData, was = u.t;
        // The endpaper goes with the cover and the next leaves follow it.
        u.t = k > this.last ? 0 : WAY.leaf(this.p, k);
        leaf.visible = this.p > WAY.inside;
        if (u.t !== was || u.open !== open) { this.bend(leaf, k, open); u.open = open; busy = true; }
      });
      return busy;
    }
  }
  await rest.over(Promise.all(['500 40px "EB Garamond"', '600 40px "EB Garamond"', 'italic 40px "EB Garamond"', '600 30px "Fermat Inscriptional"'].map((f) => document.fonts.load(f))));
  const all = [];
  for (const b of BOOKS) { await rest(); all.push(new Book(b)); }
  await rest();
  all.forEach((b) => scene.add(b.root));

  // ── furniture ────────────────────────────────────────────────────────────
  const furniture = new THREE.Group(), SHELF = 3, DEPTH = W + 0.16;
  const solid = (geo, parent, x, y, z, drawn = cardPlain) => { const m = new THREE.Mesh(geo, hidden); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth; parent.add(m); return both(m, drawn); };
  // Top board, frieze and lip.
  const planks = [[0, 0.07, 0, cardPlain], [0.12, 0.1, -0.085, cardWood], [0.06, 0.035, -0.15, cardPlain]].map(([less, h, y, drawn]) =>
    solid(new RoundedBoxGeometry(SHELF - less, h, DEPTH - less / 2, 3, 0.012), furniture, 0, y - 0.035, -W / 2, drawn));
  // A pair of the same shape, the left one mirrored.
  const pair = (build) => [-1, 1].map((side) => { const g = new THREE.Group(); build(g); g.scale.x = side; furniture.add(g); return g; });
  const carve = (points, depth) => {
    const s = new THREE.Shape();
    points.forEach((p, i) => (i ? (p.length > 2 ? s.bezierCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)));
    return new THREE.ExtrudeGeometry(s, { depth, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 24 });
  };
  const bead = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 90, r, 7);
  const corbels = pair((g) => {
    solid(carve([[0, 0], [0.36, 0], [0.36, -0.03], [0.2, -0.04, 0.2, -0.2, 0.12, -0.25], [0, -0.25], [0, 0]], 0.2), g, 0, -0.205, -0.35, cardWood);
    solid(new THREE.BoxGeometry(0.09, 0.27, 0.03), g, 0.04, -0.335, -0.12);
  });
  await rest();
  // Scrolled bookends: a volute above a hollow curve, on a moulded foot.
  const ends = pair((g) => {
    const D = 0.36, F = D + 0.012;
    solid(carve([[0, 0.1], [0, 0.72], [0.12, 0.72], [0.27, 0.72, 0.27, 0.48, 0.15, 0.45], [0.16, 0.3, 0.28, 0.17, 0.46, 0.12], [0.46, 0.1], [0, 0.1]], D), g, 0, 0, -D, [cardPlain, cardSide]);
    solid(new RoundedBoxGeometry(0.52, 0.07, D + 0.05, 2, 0.008), g, 0.245, 0.075, -D / 2);
    solid(new RoundedBoxGeometry(0.57, 0.04, D + 0.1, 2, 0.008), g, 0.255, 0.02, -D / 2);
    solid(bead(Array.from({ length: 34 }, (_, i) => { const a = 2.6 - i * 0.36, r = 0.095 * (1 - i / 38); return V(0.118 + r * Math.cos(a), 0.592 + r * Math.sin(a), F - D); }), 0.007), g, 0, 0, 0);
    solid(bead([V(0.045, 0.66, F - D), V(0.045, 0.4, F - D), V(0.045, 0.16, F - D)], 0.006), g, 0, 0, 0);
    solid(bead([V(0.1, 0.46, F - D), V(0.115, 0.32, F - D), V(0.19, 0.2, F - D), V(0.3, 0.145, F - D)], 0.006), g, 0, 0, 0);
  });
  scene.add(furniture);

  // ── layout ───────────────────────────────────────────────────────────────
  let view = { w: 1, h: 1, tall: false };
  const quat = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));
  const FACE = quat(0, 0, 0);

  function layout() {
    const vh = 2 * 6 * Math.tan((14 * PI) / 180), vw = vh * camera.aspect;
    view = { w: vw, h: vh, tall: camera.aspect < 1 };
    // The shelf lives in a block of the page; its room is that block in world units.
    if (!screen.w || !shelf.clientWidth) return;
    const box = shelf.getBoundingClientRect(), room = { w: (box.width / screen.w) * vw, h: (box.height / screen.h) * vh };
    // The boards have two lengths, as in the two pictures, and between them only the size changes with the page.
    // The books stand at an angle, spine first, and the whole shelf is seen a little from above.
    const n = all.length, yaw = n === 1 ? 1.06 : 1.2, thick = (T / 2 + BOARD) * Math.sin(yaw), deep = W * Math.cos(yaw);
    const apart = clamp(2.2 / n, 0.36, 0.55), wide = (n - 1) * apart + deep + 2 * thick;
    const TALL = 2.02, need = wide + 1.36, long = narrow.matches ? need : Math.max(need, Math.min(need + 0.9, 4));
    const s = Math.min((room.h * 0.97) / TALL, (room.w * 0.97) / long), base = -0.55 * s, tilt = quat(0.12, 0, 0);
    planks.forEach((m) => { m.scale.x = long / SHELF; });
    corbels.forEach((g, i) => { g.position.x = (i ? 1 : -1) * (long / 2 - 0.52); });
    ends.forEach((g, i) => { g.position.set((i ? 1 : -1) * (wide / 2 + 0.05 - (i ? Math.min(0.1, 0.02 * (n - 1)) : 0)), 0, -0.16); g.rotation.y = i ? -0.3 : 0.3; });
    furniture.scale.setScalar(s); furniture.position.set(0, base, 0); furniture.quaternion.copy(tilt);
    furniture.userData.y = base;
    wall.position.z = -(W + 0.2) * s; wall.material.opacity = 0.34;
    all.forEach((b, i) => {
      const pos = V(-wide / 2 + thick + i * apart, H / 2, -0.14).applyQuaternion(tilt).multiplyScalar(s);
      b.rest = { pos: pos.add(V(0, base, 0)), q: quat(0, yaw, 0).premultiply(tilt), s };
      b.out = V(0, 0.02, (W + 0.1) * s); b.nudge = V(0, 0.012, 0.16 * s);
    });
    // Reading pose, near the camera.
    const zr = 1.5, k = (6 - zr) / 6, h = vh * k, w = vw * k, bar = 0.075;
    const rs = Math.min((h * (view.tall ? 0.8 : 0.845)) / H, view.tall ? (w * 0.76) / W : (w * 0.93) / (2 * W));
    // An upright screen shows the right page whole and as much of the left one as there is room for.
    readPose = { z: zr - T / 2 * rs, x: view.tall ? w / 2 - (PW + PILE + 0.012) * rs : 0, y: h * bar * 0.5, s: rs };
    all.forEach((b) => b.turn());
  }
  let readPose, lift = 0, pictureView = null, scrolled = -Infinity;
  // With every book on the shelf the drawing lies on the page and scrolls with it, by itself; each frame
  // only brings it back under the screen. It is held to the screen while a book is out.
  function anchor() {
    if (later) return; // It moves up to the screen once the book lies still.
    const free = !current && !closing && !settling;
    layer.classList.toggle("is-resting", free);
    layer.style.height = free ? `${screen.h}px` : "";
    layer.style.top = free ? "0px" : "";
    if (free) layer.style.top = `${-layer.getBoundingClientRect().top}px`;
  }
  // Moves the furniture with the page, so that the wall behind it scrolls exactly with the text.
  function follow() {
    const box = shelf.getBoundingClientRect();
    const line = 0.5 - (box.top + box.height / 2) / screen.h;
    let aim = line;
    // The pictures were drawn in the middle of a 900 or 844 px view. Frame that view here,
    // then give back just its initial offset while the page continues to move underneath.
    if (calm.matches && !current && !closing) pictureView ||= { offset: 0, start: Infinity };
    if (pictureView) {
      const { offset, start } = pictureView;
      // With reduced motion keep the picture's perspective until the book obscures the shelf.
      const left = calm.matches ? (current?.p >= 0.5 ? 0 : 1) : 1 - ease(performance.now() - start, 0, 900);
      const h = mix(screen.h, narrow.matches ? 844 : 900, left), w = h * screen.w / screen.h;
      camera.position.z = 6 * (h / screen.h);
      // Keep the sightline between the picture and the window, even across a jump past the centre.
      aim = calm.matches ? 0 : clamp(line - offset * left / screen.h, Math.min(0, line), Math.max(0, line));
      const shift = line * screen.h - aim * h;
      if (left) camera.setViewOffset(w, h, (w - screen.w) / 2, (h - screen.h) / 2 + shift, screen.w, screen.h);
      else {
        camera.aspect = printCamera.aspect; camera.clearViewOffset(); pictureView = null;
        if (kept !== null) kept = NaN; // They were drawn at the other angle, even where the lift is the same.
      }
    }
    lift = aim * view.h * ((camera.position.z - wall.position.z) / 6);
    furniture.position.y = furniture.userData.y + lift;
    key.position.y = 2.9 + lift; key.target.position.y = lift;
  }

  function pose(b) {
    const { pos, q, s } = b.rest, out = WAY.out(b.p), move = WAY.move(b.p), open = WAY.open(b.p);
    const target = V(mix((-W / 2) * readPose.s, readPose.x, open), readPose.y, readPose.z);
    const p = pos.clone().add(V(0, lift, 0)).addScaledVector(b.nudge, b.hover * (1 - out)).addScaledVector(b.out, out).lerp(target, move);
    p.z += Math.sin(PI * move) * 0.25;
    const sway = move * (1 - ease(b.p, 0.7, 1)); // Square to the reader while it is read, so that the type is sharp.
    b.root.position.copy(p);
    b.root.quaternion.slerpQuaternions(q, FACE, move);
    if (b.p > 0) b.root.quaternion.multiply(quat(tiltY * 0.05 * sway, tiltX * 0.07 * sway, 0));
    b.root.scale.setScalar(mix(s, readPose.s, move));
  }

  // ── reading ──────────────────────────────────────────────────────────────
  let current = null, closing = null, tiltX = 0, tiltY = 0, wantX = 0, wantY = 0;
  let asleep = [];
  let settling = null, settled = 0; // The book that has just come back, while the page is still asleep.
  function bar() {
    layer.classList.toggle("is-open", !!current);
    layer.classList.toggle("is-away", !!(current || closing || settling));
  }
  // While a book is off the shelf, on its way back too, the rest of the page takes no focus and no clicks.
  function hush(away) {
    if (away === !!asleep.length) return;
    asleep.forEach((o) => { o.inert = false; });
    asleep = away ? [...document.body.children].filter((o) => o !== layer && !o.inert) : [];
    asleep.forEach((o) => { o.inert = true; });
  }
  let links = [], filled = null;
  function fill(b) {
    if (filled === b) return;
    filled = b;
    layer.setAttribute("aria-label", b.title);
    layer.querySelector(".bookshelf__words").textContent = `${b.title}. ${b.by}. ${b.about}`;
    links = b.links.map(([name, href]) => {
      const link = document.createElement("a");
      Object.assign(link, { className: "bookshelf__link", href, target: "_blank", rel: "noopener" });
      link.setAttribute("aria-label", `${name} (opens in a new tab)`);
      return link;
    });
    printed.replaceChildren(...links);
  }
  // With a finger (one that has a size: a screen reader's has none, or one pixel) the book sets off at once, and what the page has to do for it waits until the book lies still: all of
  // it together is longer than a frame. The layer over the page takes every touch in the meantime.
  let later = false;
  function take(b, touched = false) {
    if (current || closing) return;
    current = b; b.over = false; b.goal = 1; setsOff = primed = true; begun = performance.now(); late = 0;
    if (pictureView?.start === Infinity) pictureView.start = begun;
    fill(b.data); bar();
    later = touched;
    settling = null; clearTimeout(settled);
    if (!later) attend();
    warm(b);
    wake();
  }
  function attend() {
    later = false;
    if (!current) return; // On its way back already.
    hush(true);
    back.focus({ preventScroll: true });
  }
  function putBack() {
    if (!current) return;
    current.goal = 0; closing = current; current = null;
    begun = performance.now(); late = 0;
    placeLinks(); bar();
    if (!LEAN || layer.classList.contains("by-key")) layer.focus({ preventScroll: true }); // Its button is still asleep.
    wake(); // If the page was still to be put to sleep, it stays awake, and the layer where it is.
  }
  function landed() {
    if (calm.matches) {
      pictureView = { offset: 0, start: Infinity };
      kept = null; // The strokes kept while reading have the open book's perspective.
    }
    const button = spines[all.indexOf(closing)];
    const wakePage = () => {
      settling = null; later = false; bar(); hush(false);
      button.focus({ preventScroll: true });
      if (all.length === 1) warm(all[0]);
    };
    // On a phone the last picture is shown first, and the page wakes a moment later, when nothing moves.
    if (LEAN && paired && kept === lift && !layer.classList.contains("by-key")) { settling = closing; settled = setTimeout(() => { wakePage(); anchor(); if (!paired) wake(); }, 100); }
    closing = null;
    if (!settling) wakePage();
  }

  // Gets a book ready while nothing moves, a piece at a time, so that it opens without a pause.
  let warming = null;
  const idle = () => new Promise((go) => { if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 400 }); else requestAnimationFrame(() => setTimeout(go)); }); // Without idle moments, right after a frame: the whole of the next one is left.
  async function warm(b) {
    if (warming === b || b.ready) return;
    warming = b;
    try { await prepare(b, () => !shown || current || closing || warming !== b); } finally { if (warming === b) warming = null; }
  }
  // How the book looks at another moment, for work that nobody sees.
  function at(b, p) { b.p = p; b.step(0); pose(b); b.root.updateMatrixWorld(true); }
  function lay(b) { at(b, 1); fill(b.data); layLinks(b); compose(b); at(b, 0); }
  // Hands a large page over in strips. All at once it takes several frames.
  let pouring = null;
  function* pour(map) {
    const { image: page, source } = map, { width, height } = page, g = page.getContext("2d"), gl = renderer.getContext(), { state } = renderer, STRIP = Math.ceil(height / 6);
    source.dataReady = map.mipmapsAutoUpdate = false;
    renderer.initTexture(map); // Only the room for it.
    source.dataReady = map.mipmapsAutoUpdate = true;
    const { __webglTexture } = renderer.properties.get(map);
    for (let y = 0; y < height; y += STRIP) {
      yield;
      const high = Math.min(STRIP, height - y), { data } = g.getImageData(0, y, width, high);
      state.bindTexture(gl.TEXTURE_2D, __webglTexture);
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, map.flipY);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, map.flipY ? height - y - high : y, width, high, gl.RGBA, gl.UNSIGNED_BYTE, data);
      state.unbindTexture();
      gl.flush();
    }
    yield;
    state.bindTexture(gl.TEXTURE_2D, __webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D);
    state.unbindTexture();
    gl.flush();
  }
  // The book opens: the rest of the page at once.
  function pourOut() { if (pouring) for (const _ of pouring); pouring = null; }
  // How long a computer needs for the open book, in milliseconds. More than this and its graphics card counts as weak.
  const ENOUGH = 14;
  const settle = () => renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); // The page waits for the card.
  // One unseen drawing of it, over this much of the width and the height of the picture.
  function glance(b, part) {
    const own = fine, all = [light, shape, row];
    fine = part;
    for (const t of all) t.viewport.set(0, 0, Math.round(t.width * part), Math.round(t.height * part));
    at(b, 0.85); draw(false); at(b, 0);
    fine = own;
    for (const t of all) t.viewport.set(0, 0, t.width, t.height);
  }
  // Returns the part that was drawn last and the shortest time it took. A quarter of the picture comes first: a weak card
  // needs a quarter of a second for all of it, and nothing else on the page could move for that long. Where the quarter
  // takes too long, that settles it.
  async function weigh(b, stop, sure) {
    const once = (part) => { const now = thrifty; thrifty = false; glance(b, part); thrifty = now; };
    let part, least;
    for (part of [0.5, 1]) {
      least = Infinity;
      for (let i = 0; i < (part < 1 ? 3 : 5) && least > ENOUGH; i++) {
        if (i === 1) await new Promise((go) => setTimeout(go, 250)); // It may be busy with something else. After that without a break, since a card at rest first has to get up to speed.
        await finished(); await idle(); if (stop()) break;
        const from = performance.now();
        once(part);
        await finished(); if (stop()) break;
        least = Math.min(least, performance.now() - from);
      }
      if (stop()) break;
      // A busy page notices late that the card is done, so before it is called weak the page waits for it once.
      if (least > ENOUGH && (sure || part === 1)) {
        settle();
        const from = performance.now();
        once(part); settle();
        least = Math.min(least, performance.now() - from);
      }
      if (least > ENOUGH) break;
    }
    return [part, least];
  }
  // The compact target covers a quarter of the screen. Recheck it at the same size after startup.
  async function pairTime() {
    const from = performance.now();
    pass(row); pass(row);
    renderer.setRenderTarget(null);
    await finished();
    return performance.now() - from;
  }
  // A good card can be caught at a bad moment. So it is asked again when all has been quiet for a while.
  async function reconsider(b) {
    const taken = () => !shown || current || closing || document.hidden || stops.signal.aborted;
    for (const wait of [4000, 20000]) {
      await new Promise((go) => setTimeout(go, wait));
      while (!stops.signal.aborted && (taken() || !b.ready || performance.now() - stirred < 1200)) await new Promise((go) => setTimeout(go, 1000));
      if (stops.signal.aborted || !thrifty) return;
      const small = compact;
      const took = small ? await pairTime() : (await weigh(b, taken, false))[1];
      if (taken() || small !== compact || took > (small ? ENOUGH / 2 : ENOUGH)) continue;
      thrifty = false; allowed = 1;
      if (small) { measured = false; resize(); }
      return;
    }
  }
  // When a book is taken its pages are still made, a piece in each frame, before it is open far enough to show them. The
  // rest stops where it is; what is missing is made up for when the book is back.
  async function prepare(b, stop) {
    const other = () => stop() && !(shown && warming === b && (current || closing || b) === b), breath = () => (current || closing ? nextFrame() : idle());
    await breath(); if (other()) return;
    pourOut();
    all.forEach((o) => { if (o !== b) o.release(); });
    if (!b.leaves.length) { b.printed ||= paperPage(b.data); await breath(); if (other()) return; }
    b.bind();
    for (const map of new Set(b.papers.map((m) => m.map))) {
      await breath(); if (other()) return;
      const done = renderer.properties.get(map).__version === map.version;
      if (LEAN || done) { renderer.initTexture(map); continue; }
      pouring = pour(map);
      while (pouring && !pouring.next().done) { await nextFrame(); if (!current && !closing) await idle(); if (other()) { pourOut(); return; } }
      pouring = null;
    }
    await idle(); if (stop()) return;
    lay(b);
    await idle(); if (stop()) return;
    // The shaders of its pages are made beside the page, and one unseen drawing of the open book finishes them.
    dress("real"); renderer.setRenderTarget(real);
    const made = rest.over(renderer.compileAsync(b.root, camera, scene)).then(() => true, () => false);
    renderer.setRenderTarget(null);
    if (!(await made) || stop()) return;
    if (LEAN) {
      // On return the wash resumes too. Only the optional timing draws must wait for it, never the pages.
      await rest.whenQuiet(); if (stop()) return;
      // How long the open book takes tells how finely it can be drawn while it moves.
      at(b, 0.85); draw(false); at(b, 0);
      await finished(); if (stop()) return; // The timing read need not wait for both drawings.
      await rest.whenQuiet(); if (stop()) return;
      const time = () => { const from = performance.now(); draw(false); settle(); return performance.now() - from; };
      at(b, 0.85); settle();
      let took = time();
      if (took > 10) {
        // A card waking up can stay slow for several consecutive draws, and the records may be making theirs just then.
        const first = took;
        at(b, 0);
        await new Promise((go) => setTimeout(go, 250));
        await rest.whenQuiet(); if (stop()) return;
        at(b, 0.85); settle();
        took = Math.min(time(), first);
      }
      allowed = clamp(Math.sqrt(10 / took), floor, 1);
      at(b, 0);
    } else {
      await idle(); if (stop()) return;
      glance(b, 0.5);
      if (!thrifty) {
        const [part, took] = await weigh(b, stop, true);
        if (stop()) return;
        if (took > ENOUGH) {
          thrifty = true; floor = allowed = 0.5;
          await apart(paint, strokes); if (stop()) return;
          fit(size.x, size.y);
          await idle(); if (stop()) return;
          glance(b, part);
          await finished(); if (stop()) return;
          const from = performance.now();
          glance(b, part);
          await finished(); if (stop()) return;
          allowed = clamp(part * Math.sqrt(10 / (performance.now() - from)), floor, 1);
          if (took < 100) reconsider(b);
        }
      }
    }
    b.ready = true;
    if (compact) reconsider(b);
    wake(); // Once that is over, the strokes.
  }
  // The fade at the foot of the screen, which comes with an open book, is a new kind of drawing to the browser. Making it
  // can hold up a frame or two, so that waits until the reader has let go of everything for a while.
  let primed = false, priming = false, stirred = 0;
  for (const type of ["pointermove", "pointerdown", "wheel", "scroll", "keydown"]) listen(window, type, () => { stirred = performance.now(); }, { passive: true, capture: true });
  async function prime() {
    if (priming) return;
    priming = true;
    while (shown && !primed && !faded()) {
      await new Promise((go) => setTimeout(go, 200));
      if (!shown || current || closing || document.hidden || !all[0].ready || performance.now() - stirred < 1200) continue;
      layer.classList.add("is-primed");
      await new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(go))); setTimeout(go, 500); });
      layer.classList.remove("is-primed");
      primed = true;
    }
    priming = false;
  }
  const ray = new THREE.Raycaster(), aim = new THREE.Vector2(), from = V(0, 0, 0), way = V(0, 0, 0);
  const HULL = [["x", -0.03, W], ["y", -H / 2, H / 2], ["z", -T / 2 - BOARD, T / 2 + BOARD]];
  function pick(e) {
    aim.set((e.clientX / screen.w) * 2 - 1, 1 - (e.clientY / screen.h) * 2);
    ray.setFromCamera(aim, camera);
    // A closed book is a box, which is found much sooner than its thousands of triangles.
    let found = null, near = Infinity;
    for (const b of all) {
      if (!b.root.visible || b.p >= 0.02) continue;
      b.root.worldToLocal(from.copy(ray.ray.origin));
      b.root.worldToLocal(way.copy(ray.ray.origin).add(ray.ray.direction)).sub(from);
      let enter = 0, leave = Infinity;
      for (const [axis, low, high] of HULL) {
        const one = (low - from[axis]) / way[axis], two = (high - from[axis]) / way[axis];
        enter = Math.max(enter, Math.min(one, two)); leave = Math.min(leave, Math.max(one, two));
      }
      if (enter <= leave && enter < near) { found = b; near = enter; }
    }
    return found;
  }
  // The graphics card of a phone dozes while nothing moves, and its first pictures come late. It is woken while the
  // finger is still down, with pictures that nobody sees.
  let stirring = 0;
  function stir(b) {
    cancelAnimationFrame(stirring);
    let left = 15;
    const turn = () => {
      if (!left-- || !down || current || closing || !shown || !b.ready || kept !== lift) return;
      stirring = requestAnimationFrame(turn);
      if (raf) return;
      const now = fine;
      fine = allowed;
      at(b, 0.001); draw(false); at(b, 0);
      fine = now;
    };
    turn();
  }
  // Where a point of the open right page is on the screen. The page is not flat: it rises out of the gutter.
  const corner = new THREE.Vector3();
  function onPage(b, x, y) {
    const bent = b.leaves[b.last + 1].userData.g.attributes.position, at = clamp(x / PAGE[0]) * SEG, i = Math.min(SEG - 1, Math.floor(at));
    corner.set(mix(bent.getX(i), bent.getX(i + 1), at - i), (0.5 - y / PAGE[1]) * PH, mix(bent.getZ(i), bent.getZ(i + 1), at - i));
    b.root.localToWorld(corner).project(printCamera);
    return [((corner.x + 1) / 2) * screen.w, ((1 - corner.y) / 2) * screen.h];
  }
  // Lays the real links over the printed ones.
  function layLinks(b) {
    b.root.updateMatrixWorld();
    links.forEach((link, i) => {
      const [x, y, w, h] = b.spots[i], [x0, y0] = onPage(b, x, y), [x1, y1] = onPage(b, x + w, y + h);
      put(link, `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`);
    });
  }
  const put = (o, css) => { if (o.dataset.at !== css) { o.dataset.at = css; o.style.cssText = css; } };
  function placeLinks() {
    const ready = !!current && current.p === 1;
    if (ready) layLinks(current);
    if (layer.classList.contains("is-ready") === ready) return;
    layer.classList.toggle("is-ready", ready);
    if (ready && layer.classList.contains("by-key") && document.activeElement === back) links[0].focus({ preventScroll: true });
  }

  // While the book lies open and still, its page is set in real type, as sharp as the rest of the site.
  let set = null, composed = null;
  // Lays the type over the page of an open book. Its words are set only once, before the book is opened.
  function compose(b) {
    // From margin to margin, where the words are: the paper bends most beside them, in the gutter.
    b.root.updateMatrixWorld();
    const [left] = onPage(b, MARGIN, 0), [right] = onPage(b, PAGE[0] - MARGIN, 0), [, head] = onPage(b, PAGE[0] / 2, 0), [, foot] = onPage(b, PAGE[0] / 2, PAGE[1]);
    const wide = (right - left) / (PAGE[0] - 2 * MARGIN), start = left - wide * MARGIN;
    put(type, `left:${start}px;top:${head}px;width:${wide * PAGE[0]}px;height:${foot - head}px`);
    if (composed === b) return;
    composed = b;
    // Where on the flat page something stands that is printed at x on the bent one.
    const over = (x) => (onPage(b, x, 0)[0] - start) / wide;
    const make = (name, at) => { const node = document.createElementNS("http://www.w3.org/2000/svg", name); for (const key in at) node.setAttribute(key, at[key]); return node; };
    type.replaceChildren(...b.type.map((o) => {
      if (!o.text) return make("rect", { x: over(o.x), y: o.y, width: over(o.x + o.width) - over(o.x), height: 3, fill: o.fill });
      const node = make("text", { y: o.y, fill: o.fill });
      node.style.font = o.font;
      if (o.firm) { node.style.stroke = o.fill; node.style.strokeWidth = 1.5; }
      // Each word stands exactly over the printed one, or the line jumps as the two change places.
      for (const [word, x] of o.words) { const span = make("tspan", { x: over(x) }); span.textContent = word; node.append(span); }
      return node;
    }));
  }
  function letter() {
    const b = current && current.p === 1 ? current : null;
    if (b) compose(b);
    if (set === b) return;
    set?.bare(false); b?.bare(true); set = b;
    type.classList.toggle("is-set", !!b);
  }

  let down = null;
  for (const area of [canvas, shelf]) listen(area, "pointerdown", (e) => {
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, finger: e.pointerType === "touch" && Math.max(e.width, e.height) > 1 } : null; // Lifted, a finger has no size either.
    if (later && !current) { later = false; anchor(); } // Put back at once and then swiped: held to the screen before the page can move under it.
    const b = LEAN && down && !current && !closing ? pick(e) : null;
    if (b) stir(b);
  });
  listen(window, "pointercancel", () => { down = null; });
  listen(window, "pointermove", (e) => {
    if (e.pointerType === "mouse") { wantX = (e.clientX / screen.w) * 2 - 1; wantY = (e.clientY / screen.h) * 2 - 1; }
    const b = current || closing || e.pointerType !== "mouse" || !shelf.contains(e.target) ? null : pick(e);
    if (b) warm(b);
    let moved = false;
    all.forEach((o) => { if (o.over !== (o === b)) { o.over = o === b; moved = true; } });
    shelf.style.cursor = b ? "pointer" : "";
    // Only a book on its way tilts with the pointer. On the shelf and while it is read, a new picture would be the same one.
    if (current ? current.p === 1 : !closing) { tiltX = wantX; tiltY = wantY; if (!moved) return; }
    wake();
  });
  for (const area of [canvas, shelf]) listen(area, "pointerup", (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y, { finger } = down;
    down = null;
    if (closing) return;
    if (!current) { if (Math.hypot(dx, dy) > 8) return; const b = pick(e); if (b) take(b, finger); return; }
    if (Math.hypot(dx, dy) > 8) return;
    // Beside the book: put it back.
    const c = current.root.position.clone().project(camera), edge = V(current.root.position.x + W * readPose.s, current.root.position.y + (H / 2) * readPose.s, current.root.position.z).project(camera);
    const x = (e.clientX / screen.w) * 2 - 1, y = 1 - (e.clientY / screen.h) * 2, half = edge.x - c.x;
    if (Math.abs(x - c.x) > half * 1.04 || Math.abs(y - c.y) > (edge.y - c.y) * 1.03) putBack();
  });
  // Reached with the keyboard, the book comes forward as it does under the mouse.
  spines.forEach((button, i) => {
    listen(button, "focus", () => { if (shelf.classList.contains("by-key")) { all[i].over = true; warm(all[i]); wake(); } });
    listen(button, "blur", () => { all[i].over = false; wake(); });
    listen(button, "click", () => take(all[i]));
  });
  // Capture: the page has its own use for Escape, which must wait while a book is open.
  listen(window, "keydown", (e) => {
    if (!current) {
      // Put back before the page was asleep: it has nothing to give the focus to until the book is home.
      if (e.key === "Tab" && (settling || (closing && !asleep.length))) e.preventDefault();
      return;
    }
    if (later && e.key === "Tab") { e.preventDefault(); attend(); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); putBack(); return; }
    const scrolls = ["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(e.key) || (e.key === " " && document.activeElement !== back);
    if (scrolls && !magnified()) e.preventDefault();
  }, true);
  // Focus shows only to someone who is using the keyboard.
  listen(window, "keydown", (event) => { if (event.key !== "Escape") for (const o of [layer, shelf]) o.classList.add("by-key"); }, true);
  listen(window, "pointerdown", () => { for (const o of [layer, shelf]) o.classList.remove("by-key"); }, true);
  // The page stays where it is while a book is open. After a pinch, one finger moves the enlarged view.
  const magnified = () => (window.visualViewport?.scale ?? 1) > 1.01;
  for (const type of ["wheel", "touchmove"]) listen(layer, type, (e) => { if (current && !e.ctrlKey && !(e.touches?.length > 1) && !magnified()) e.preventDefault(); }, { passive: false });
  listen(back, "click", putBack);

  // ── loop: runs only while something moves ────────────────────────────────
  let raf = 0, last = 0, shown = false, raced = false, ready = 0, slow = 0, quick = 0;
  let empty = false; // The shelf is off the screen, and the picture has been drawn without it.
  function step(dt) {
    let busy = false;
    all.forEach((b) => { if (b.step(dt)) busy = true; });
    if (closing?.p === 0) landed();
    const chase = 1 - Math.exp(-dt * 6);
    tiltX += (wantX - tiltX) * chase; tiltY += (wantY - tiltY) * chase;
    if (Math.abs(wantX - tiltX) + Math.abs(wantY - tiltY) > 2e-3) busy = true;
    if (!readPose) return false;
    anchor();
    follow();
    if (!calm.matches && pictureView && pictureView.start !== Infinity) busy = true;
    all.forEach((b) => { if (b.root.visible) pose(b); });
    placeLinks(); letter();
    // The shadow under the shelf reaches a seventh of its height beyond its block of the page.
    const box = shelf.getBoundingClientRect(), beyond = box.height * 0.3, gone = !current && !closing && !settling && (box.bottom < -beyond || box.top > screen.h + beyond);
    pencil.uniforms.slide.value = screen.h - box.top;
    if (!busy || (!LEAN && current?.p === 1)) fine = 1; // At rest it is as fine as it can be.
    if (!gone || !empty) draw();
    empty = gone;
    clearTimeout(ready);
    if (thrifty && current && !busy) ready = setTimeout(() => {
      if (!current || raf) return;
      if (later) { attend(); anchor(); }
      keepSoon(current); // Turned while it was open, the phone needs its strokes again too.
    }, 180);
    // The page has come to rest: what the book needs to leave is drawn before anyone asks for it.
    else if (!busy && all.length === 1) ready = setTimeout(() => {
      const { top, bottom } = shelf.getBoundingClientRect(), [b] = all;
      if (!shown || raf || current || closing || !b.ready || bottom < 0 || top > screen.h) return;
      if (!type.dataset.at) lay(b);
      if (thrifty) keepSoon(b);
    }, 180);
    return busy;
  }
  function frameLoop(now) {
    raf = 0;
    const past = (now - last) / 1000;
    slow = past > LATE ? slow + 1 : 0;
    const dt = clamp(past, 0.001, slow > 2 ? 0.1 : LATE);
    last = now;
    // Hover already draws at full cost. A sustained run can disprove a busy startup.
    if (!LEAN && !compact && thrifty && !current && !closing) {
      quick = past > 0 && past <= 0.017 && !empty ? quick + 1 : 0;
      if (quick >= 10) { thrifty = false; allowed = 1; }
    }
    if (thrifty && raced) {
      // Measured against the screen's own pace, which a phone saving power halves. After a late frame the next one comes
      // early, so the pace is taken from three together. The first frames after a tap are late on any phone.
      lately = [...lately.slice(-2), dt];
      if (lately.length === 3) pace = Math.min(pace, Math.max((lately[0] + lately[1] + lately[2]) / 3, 1 / 60));
      if (now - begun > 300) late = dt > pace * 1.5 ? late + 1 : Math.max(0, late - 0.25);
      if (late >= 3) { allowed = Math.max(floor, allowed * 0.85); late = 0; }
    } else lately = [];
    // Coarser by little steps, so that nobody sees it change.
    fine = current || closing ? (raced ? Math.max(allowed, fine - 0.02) : allowed) : 1;
    raced = !!(current || closing);
    if (shown && step(dt) && !raf) raf = requestAnimationFrame(frameLoop); // Landing can have woken it already.
  }
  function wake() { if (!raf && shown) { raced = false; quick = 0; last = performance.now(); raf = requestAnimationFrame(frameLoop); } }
  // As fine as the screen, up to three pixels to one; beyond two only while the whole stays under 4K.
  function sharp() { return Math.min(devicePixelRatio || 1, LEAN ? 2 : Math.max(2, Math.min(3, Math.sqrt(8.3e6 / (screen.w * screen.h))))); }
  let sized = "", room = "";
  // Pictures that are never drawn stay as small as they were made.
  function fit(w, h) {
    if (compact) {
      const span = Math.min(w, Math.ceil(1.46 * h)); // Both boards, the turning leaves and the shadow.
      reading.setSize(span, h);
      moving.setSize(Math.ceil(span * MOTION), Math.ceil(h * MOTION));
      w = Math.ceil(w / 2); h = Math.ceil(h / 2);
    }
    for (const t of [light, shape, real, row, ...(thrifty ? [strokes, before] : [])]) t.setSize(w, h);
    for (const t of [real, row, light]) if (t.samples) share(t);
  }
  const now = () => [innerWidth, innerHeight, shelf.clientWidth, shelf.clientHeight, narrow.matches].join();
  function resize() {
    if (later) attend(); // The layer has to follow the screen at once.
    screen.w = layer.clientWidth || innerWidth; screen.h = innerHeight;
    room = now();
    const pixels = [screen.w, screen.h, sharp()].join();
    if (pixels !== sized) { // Setting it makes a new canvas, even of the same size.
      sized = pixels;
      renderer.setPixelRatio(sharp());
      renderer.setSize(screen.w, screen.h, false);
    }
    renderer.getDrawingBufferSize(size);
    const was = compact;
    compact = measured && large();
    if (was !== compact) layer.classList.toggle("is-compact", compact);
    if (was && !compact) { crop.set(0, 0, 1, 1); reading.dispose(); moving.dispose(); thrifty = false; floor = COARSE; allowed = 1; }
    if (compact) { thrifty = true; floor = allowed = MOTION; }
    fit(size.x, size.y);
    kept = readAt = null; empty = false;
    for (const o of [type, ...links]) put(o, ""); // Laid again once the page is at rest, or when the book is open.
    pencil.uniforms.px.value.set(1 / real.width, 1 / real.height, renderer.getPixelRatio());
    printCamera.aspect = camera.aspect = screen.w / screen.h;
    printCamera.updateProjectionMatrix();
    camera.updateProjectionMatrix();
    layout(); wake();
  }
  listen(window, "resize", resize);
  // Moving between displays can change the pixel ratio without changing the window's CSS size.
  function watchScale() {
    listen(matchMedia(`(resolution: ${devicePixelRatio}dppx)`), "change", () => {
      watchScale();
      if (shown && renderer.getPixelRatio() !== sharp()) resize();
    }, { once: true });
  }
  if (candidate) watchScale();
  // A phone that is turned can say so before the page has its new shape, so the shelf is measured again when it has.
  const again = () => { if (shown && shelf.clientWidth && room !== now()) resize(); };
  listen(narrow, "change", again);
  const sizes = new ResizeObserver(again);
  sizes.observe(shelf);
  stops.signal.addEventListener("abort", () => sizes.disconnect());
  listen(window, "scroll", () => {
    scrolled = performance.now();
    if (pictureView) kept = null; // A centred view can scroll without a change in lift.
    if (pictureView?.start === Infinity) pictureView.start = scrolled;
    if (later) attend();
    wake();
  }, { passive: true, capture: true });

  // Pictures and shaders go to the graphics card in pieces, before the first drawing asks for all of them.
  {
    // The paper of the pages, which only come when a book is about to be taken: its shaders are made with the others.
    const paper = new THREE.Group(), maps = new Set();
    for (const side of [THREE.FrontSide, THREE.BackSide]) { const m = both(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paperMat(edgeLinesFlat, side)), cardPlain); m.receiveShadow = true; paper.add(m); }
    scene.add(paper);
    scene.traverse((o) => { for (const m of [o.material, o.userData.real, o.userData.pencil].flat()) for (const key of ["map", "metalnessMap", "bumpMap"]) if (m?.[key]) maps.add(m[key]); });
    const caster = all[0].spine;
    Object.assign(depth, { side: THREE.DoubleSide, map: caster.material.map }); // three.js gives it these of what it draws first, and the shader depends on them.
    // Now and then the card is a second late to say that a shader is done. These two have the longest time for it.
    // When someone waits for the book, all are made at once.
    const soon = async (one) => { if (asked()) early.push(one); else await end(one); };
    for (const material of [depth, shapeMat]) { await rest(); early.push(begin(new THREE.Mesh(spineGeo, material), shape, scene)); }
    const pause = () => hurry() ? rest.often() : rest();
    for (const map of maps) { await pause(); renderer.initTexture(map); }
    for (const [coat, to] of [["pencil", light], ["real", row]]) {
      await rest();
      dress(coat);
      await soon(begin(scene, to));
    }
    await rest();
    if (!ink) await soon(begin(paint));
    await end(...early);
    await rest();
    // Large enough to be seen: some drivers finish a shader only when it colours a pixel.
    // On a phone all of it is made at its full size, a piece at a time, so that little is left for the moment it is shown.
    if (LEAN) { resize(); await rest(); } else fit(256, 256);
    // The first drawing with a shader takes long on some cards, even when it has been made. So each has a frame of its own,
    // or, when someone waits for the book, at least a turn of its own.
    {
      const things = [], turn = async () => { renderer.getContext().flush(); if (!asked()) await nextFrame(); await pause(); };
      scene.traverse((o) => { if (o.isMesh) things.push(o); });
      const alone = (one) => { for (const o of things) o.layers.set(o === one ? 0 : 1); };
      const looks = new THREE.PerspectiveCamera(); // The other way, where there is nothing: only the shadows are drawn.
      looks.position.z = 20; looks.rotation.y = PI; looks.updateMatrixWorld();
      alone(caster);
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(light); renderer.render(scene, looks);
      await turn();
      for (const [coat, to] of [["pencil", light], ["real", row], ["shape", shape]]) {
        const seen = new Set();
        if (coat === "shape") scene.overrideMaterial = shapeMat; else dress(coat);
        for (const o of things) {
          const kinds = coat === "shape" ? [shapeMat] : [o.material].flat(), fresh = kinds.map((m) => renderer.properties.get(m).currentProgram).filter((made) => !seen.has(made));
          if (!fresh.length || o === wall && coat === "shape") continue;
          for (const made of fresh) seen.add(made);
          alone(o); pass(to);
          await turn();
        }
        scene.overrideMaterial = null;
      }
      for (const o of things) o.layers.set(0);
      scene.remove(paper); // Its materials are kept, and so are the shaders.
    }
    // At full size too before it is shown: a strong card as well needs several frames to make room for these pictures.
    const between = () => { renderer.getContext().flush(); return LEAN || asked() ? rest() : rest.over(finished()); };
    // Don't keep a reader waiting for a test. Start small and let reconsider() check after put-back.
    if (hurry()) measured = true;
    else if (candidate && large()) {
      fit(Math.ceil(innerWidth * sharp() / 2), Math.ceil(innerHeight * sharp() / 2));
      pass(row);
      await rest.over(finished());
      let shortest = Infinity;
      for (let i = 0; !asked() && i < 3 && shortest > ENOUGH / 2; i++) {
        shortest = Math.min(shortest, await rest.over(pairTime()));
      }
      measured = shortest > ENOUGH / 2;
    }
    if (!LEAN && (!asked() || measured)) { resize(); await between(); }
    if (compact) {
      if (!ink) await apart(paint, strokes);
      await between();
      pass(moving);
      await between();
      pass(reading);
      await between();
      half(all[0], !asked());
      if (asked()) {
        // An early click left no idle time for the pages.
        all[0].printed = paperPage(all[0].data);
        await rest();
        all[0].bind();
        await rest.over(finished());
      } else {
        await between();
        half(all[0], false); await between();
      }
    }
    if (!compact || !asked()) {
      for (const part of sketch()) await between();
      pass(row); await between();
      draw(false); await between();
    }
    if (!LEAN && asked() && !measured) { resize(); await between(); }
    if (LEAN && all[0].rest) { await apart(paint, strokes); half(all[0], false); await rest(); } // It has no place while the manuscript is closed.
  }

  api = {
    // Call when the page around the shelf is in place, and again when it goes.
    show(open) {
      const picture = container.querySelector(".bookshelf__still"), held = document.activeElement === picture;
      shown = true; resize();
      const box = shelf.getBoundingClientRect(), now = performance.now();
      pictureView = calm.matches || (box.bottom > 0 && box.top < screen.h)
        ? { offset: screen.h / 2 - (box.top + box.height / 2), start: now - scrolled < 60 ? now : Infinity } : null;
      if (!pictureView && camera.view?.enabled) { camera.position.z = 6; camera.clearViewOffset(); }
      if (open) all[0].hover = 1; // As it stands in the picture.
      // A waiting click already needs the travelling book. Skip the redundant full drawing just beneath it.
      if (!open || !compact) step(0.001);
      layer.classList.add("is-shown");
      container.classList.add("is-drawn");
      if (held) spines[0].focus({ preventScroll: true });
      if (open) {
        take(all[0], LEAN && !held);
        if (compact) step(0.001);
      }
      else if (all.length === 1) warm(all[0]);
      prime();
      return true;
    },
    hide() { if (current) current.goal = 0; current = closing = warming = settling = null; clearTimeout(settled); placeLinks(); letter(); bar(); hush(false); later = false; all.forEach((b) => { b.p = 0; }); shown = false; layer.classList.remove("is-shown", "is-resting"); container.classList.remove("is-drawn");
      layer.style.height = layer.style.top = ""; // Left where the shelf was, it would make the homepage as long as that.
    },
  };
  return api;
}
