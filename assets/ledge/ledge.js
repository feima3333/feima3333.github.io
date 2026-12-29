// The stone ledge under the introduction, with the cup of coffee, the pen and the gramophone on it, in 3D. Its angle follows the
// scroll, like the bookshelf's. ledge.css says where everything stands; the pictures there keep its place until this is
// ready, or for good where it cannot run.
// Nothing here is lit. Each thing wears the pencil drawing that was made of it, and its outline is a slightly larger
// shape in ink behind it.
import { BackSide, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer } from "../bookshelf/three.js?v=2";
import { createCrate } from "./crate.js?v=111";
import { createPen, ROOM as SHEET } from "./pen.js?v=111";
import { gramophone as player, PHONE } from "./files.js?v=111";
import { burin, fine, hand, later, outline, paint, read, shape } from "./glb.js?v=111";

const RAD = Math.PI / 180, INK = 0x3a2314;
const FOV = 28; // The bookshelf's lens, so that both turn alike.
const REST = 20, LINE = 0.78; // One looks down on it by 20 degrees where it stands 78% of the way down the window.
const ROOM = { side: 24, above: 3.3, below: 1.1 }; // Around it on the canvas: pixels, and --u above and below its front edge.
const MIDDLE = { cup: 0.559, music: 0.4324 }, RIM = 0.35; // Where the axis of each stands in its box, and the rim of the cup.
const ASIDE = { music: 138, base: 78, half: 42, dish: 60, room: 95 }; // The box of records: from the axis of the gramophone, half its width, half the saucer, and the least room between the two.

// Lengths from here on are in units, of which --u has 100. A gramophone 40 cm wide is 114.5 of them.
const CM = 114.5 / 40, CUP = 4.11;
// The moulding: out from its middle, down, and how far along the drawing (stone.webp), which is folded round it.
const PROFILE = [
  [80, 0, 0], [80.6, -0.7, 0.9], [80.6, -6.6, 6.8], [80, -7.2, 7.7], [77.6, -7.2, 10.1], [77.6, -8.6, 11.5],
  [77.5, -10, 12.8], [77.1, -11.3, 14.2], [76.4, -12.5, 15.6], [75.5, -13.5, 17], [74.4, -14.4, 18.4],
  [73.2, -15.1, 19.7], [71.9, -15.5, 21.1], [70.5, -15.6, 22.5], [70.5, -17.4, 24.3], [69.2, -17.4, 25.6],
  [67.2, -17.6, 27.6], [65.3, -18.1, 29.6], [63.6, -19, 31.5], [62.2, -20.1, 33.3], [61.1, -21.5, 35.1],
  [60.4, -23, 36.7], [60.2, -24.6, 38.4], [60.2, -26.4, 40.2], [59.4, -27, 41.2], [-80, -27, 180.6],
];
const STONE = { long: 1130, deep: 160, under: 50, front: 41.16, high: 251.16, end: 64, lip: 80.6 };

// A canvas that is to be given back has to be held on to, and nothing else of its ledge.
const waiting = new Set();
function wait(canvas, again) {
  waiting.add(canvas);
  canvas.addEventListener("webglcontextrestored", () => { waiting.delete(canvas); canvas.width = canvas.height = 1; again(); }, { once: true });
}

// busy() says when something else needs the screen to itself. again() is called when the graphics card, having dropped the
// ledge, can make another: ask for a new one then.
export async function createLedge(place, given) {
  const hold = { end() {}, lose() { made = null; } };
  let made = null;
  try {
    made = await make(place, given, hold);
  } catch (error) {
    hold.end();
    throw error;
  }
  hold.end = null;
  return { show: (unseen) => made?.show(unseen), hide: () => made?.hide(), get stands() { return !!made?.stands; }, get wash() { return made?.wash; } };
}

async function make(place, { cup, music, disc, button, rest, busy, again = () => {}, keep = () => false, pencil, heat, download }, hold) {
  const canvas = document.createElement("canvas"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  canvas.className = "ms-ledge__view";
  canvas.setAttribute("aria-hidden", "true");
  const steam = cup.querySelector("canvas");
  await rest();
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  // A slow or missing wash never holds up the ledge.
  let prepare, wash;
  if (pencil?.()) import("./wash.js?v=111").then((module) => { prepare = module.prepare; }).catch(() => {});
  // Ask while the card has nothing to finish, or the first picture may have to wait for every shader.
  renderer.capabilities.getMaxAnisotropy();
  renderer.extensions.has("KHR_parallel_shader_compile");
  renderer.setClearColor(0, 0);
  renderer.autoClear = false;
  // The graphics card may drop it at any time. The pictures then stay, or come back.
  let lost = false, drop = () => {}, stop;
  const dropped = new Promise((go, no) => { stop = () => no(new Error("the graphics card dropped it")); });
  dropped.catch(() => {});
  const heard = new AbortController(), { signal } = heard; // What listens to the page goes with it.
  const end = (hold.end = () => {
    lost = true;
    stop();
    drop();
    heard.abort();
    renderer.dispose(); // Stop compileAsync waiting for programs that are gone.
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // Or it is never given back.
    end();
    hold.lose();
    wait(canvas, again);
  }, { once: true, signal });
  const pause = () => Promise.race([dropped, rest()]); // While it is made. Nothing is begun once the card has dropped it.
  const scene = new Scene(), camera = new PerspectiveCamera(FOV), all = new Group();
  const stone = new Group(), coffee = new Group(), gramophone = new Group(), records = new Group(), writing = new Group();
  scene.add(all);
  all.add(stone, coffee, writing, gramophone, records);

  // Pictures shown smaller than they were drawn go soft; this keeps the pencil a little crisper.
  function drawn(map, more) {
    const made = new MeshBasicMaterial({ map, ...more });
    made.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "diffuseColor *= texture2D(map, vMapUv, -0.7);");
    };
    return made;
  }
  const over = { transparent: true, depthWrite: false };
  const ink = new MeshBasicMaterial({ color: INK, side: BackSide });

  // ── Everything is fetched at once, and made a piece at a time ──
  const files = {
    stone: paint("stone.webp", true), wall: paint("wall.webp", true), ends: paint("ends.webp", true),
    in: paint("cup-in.webp"), out: paint("cup-out.webp"), dish: paint("cup-dish.webp"), spoon: paint("cup-spoon.webp"),
    shade: paint("gramophone-shadow.webp", true),
    labels: paint("crate-labels.webp", true), cup: read("cup.glb"), pen: read("pen.glb"), gramophone: read(player()),
  };
  // What only the box of records wears. It is fetched where there is a box.
  const own = { wood: later("crate-wood.webp", true, download), sleeves: later("crate-sleeves.webp", true, download), crateShade: later("crate-shadow.webp", true, download) };
  const crateMaps = Object.values(own), onCard = new Set();
  let furnished = false, wantsCrate = !PHONE.matches;
  const furnish = () => Promise.all(crateMaps.map((map) => map.fetch()));
  const [made] = await Promise.race([dropped, Promise.all([Promise.all(Object.entries(files).map(async ([name, file]) => [name, await file])), wantsCrate && furnish().then(() => { furnished = true; }, () => {})])]);
  const got = { ...own, ...Object.fromEntries(made) };

  // The stone. Its length follows the page, and the drawing is cut to it, not stretched.
  const slab = new Mesh(new PlaneGeometry(), drawn(got.stone, { side: DoubleSide }));
  const wall = new Mesh(new PlaneGeometry(1, 75), drawn(got.wall, over));
  const turns = new Mesh(new PlaneGeometry(), drawn(got.ends, { ...over, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const edges = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ color: INK, side: DoubleSide }));
  stone.add(slab, wall, turns, edges);
  // Down, out, along the drawing, and how far it stands in at either end: the mouldings turn the corner.
  const rows = [[-80, 0, -STONE.deep, 0], ...PROFILE.map(([out, y, s]) => (out < 0 ? [out, y, STONE.front + STONE.under, 80 - PROFILE.at(-2)[0]] : [out, y, s, Math.max(0, 80 - out)]))];
  function carve(long) {
    const v = (s) => 1 - (s + STONE.deep) / STONE.high;
    // Strips across the profile, each between two lines that x() and u() give.
    const strip = (pairs, list) => {
      const position = [], uv = [], index = [];
      for (const [from, to, u0, u1] of pairs) list.forEach(([out, y, s, inset], i) => {
        const n = position.length / 3, half = long / 2 - inset;
        position.push(from(half), y, out, to(half), y, out);
        uv.push(u0(half), v(s), u1(half), v(s));
        if (i) index.push(n - 2, n, n - 1, n - 1, n, n + 1);
      });
      return shape({ position: [position, 3], uv: [uv, 2] }, index);
    };
    const seen = rows.slice(0, -1), across = (x) => 0.5 + x / Math.max(long, STONE.long);
    const ends = [-1, 1];
    for (const [mesh, made] of [
      [slab, strip([[(h) => -h, (h) => h, (h) => across(-h), across]], rows)],
      [turns, strip(ends.map((e) => [(h) => e * h, (h) => e * (h - STONE.end), () => (e < 0 ? 0 : 1), () => 0.5]), seen)],
      [edges, strip(ends.map((e) => [(h) => e * (h - 0.35), (h) => e * (h + 0.45), () => 0, () => 0]), seen)],
    ]) {
      mesh.geometry.dispose();
      mesh.geometry = made;
    }
    wall.scale.x = long - 30;
    wall.position.set(-8, -64.5, -79);
  }

  // The cup: every piece has a drawing of its own.
  await pause();
  const WEARS = { inside: "in", coffee: "in", outside: "out", dish: "dish", shadow: "dish", bowl: "spoon" }, LINES = { outside: 0.085, dish: 0.085, bowl: 0.05 };
  for (const [name, part] of Object.entries(got.cup.parts)) {
    const mesh = part.children[0], flat = name === "shadow";
    mesh.material = drawn(got[WEARS[name]], { ...((flat || name === "coffee") && { side: DoubleSide }), ...(flat && over) });
    if (LINES[name]) outline(mesh, LINES[name] / part.scale.x, ink);
  }
  // One looks a little further into the cup than onto the stone, or the flower in the coffee would hardly be seen. The
  // saucer goes some of the way with it, and the shadow stays where it lies.
  function lean(names, degrees, foot, up) {
    const turn = new Group(), held = new Group();
    turn.position.y = foot + up;
    turn.rotation.x = degrees * RAD;
    held.position.y = -foot;
    held.add(...names.map((name) => got.cup.parts[name]));
    got.cup.whole.add(turn.add(held));
    return held;
  }
  const mug = lean(["inside", "coffee", "outside"], 9, 1, 0);
  lean(["dish", "bowl"], 3, 0, 0.1);
  coffee.add(got.cup.whole);

  await pause();
  const pen = await createPen({ got, drawn, over, calm, rest: pause, wake: () => wake() });
  writing.add(pen.group);
  writing.position.z = 4;

  // The gramophone, in centimetres. Its shadow was drawn for this turn of it.
  await pause();
  const { record, platter, sheen, arm, armShade, lift, crank } = got.gramophone.parts, nib = burin();
  for (const part of Object.values(got.gramophone.parts)) {
    const mesh = part.children.find((o) => o.isMesh);
    if (!mesh) continue;
    const { map, transparent } = mesh.material; // Glints and shadows are clear, and have no outline.
    mesh.material = drawn(map, { vertexColors: true, ...(transparent && over) });
    if (transparent) mesh.renderOrder = part === armShade ? 3 : 2;
    else nib.line(mesh);
    await pause();
  }
  got.gramophone.whole.rotation.y = 26 * RAD;
  const shade = new Mesh(new PlaneGeometry(460 / CM, 160 / CM), drawn(got.shade, over));
  shade.rotation.x = -90 * RAD;
  shade.position.set(-100 / CM, 0.1, 0);
  gramophone.add(shade, got.gramophone.whole);
  coffee.scale.setScalar(CUP * 1.35); // A little larger than life beside the gramophone.
  coffee.position.z = 6;
  gramophone.scale.setScalar(CM);

  // The box of records, where there is room for it.
  await pause();
  const crate = createCrate(place, { got, drawn, over, ink, unit: CM, music: button.records, record, calm, signal, wake: () => wake() });
  crate.group.scale.setScalar(CM);
  crate.group.position.z = 8;
  records.add(crate.group);
  all.add(crate.slides, crate.flies);
  let roomy = false, drawnCrate = false;

  // The gramophone is drawn finer than the rest. On a phone the lines are fine enough, and there is less to spare.
  const close = fine(renderer, devicePixelRatio > 2 ? 2 : 4), closer = fine(renderer, devicePixelRatio > 2 ? 2 : 4); // The second is for the pen.
  close.box = [250, 380]; // What each has to hold, in the ledge's own measure.
  closer.box = [180, 120];
  const finer = new Map([[gramophone, close], [writing, closer]]);
  const used = (one) => one && !(PHONE.matches && one === close);
  const detail = (one, k) => one.box.map((side) => Math.ceil(side * k));
  // The light on the brass goes a little with the music, from the throat of the horn to the petals.
  const hum = { value: [0, 0, 0, 0] };
  const brass = got.gramophone.parts.horn.children[0].material;
  brass.onBeforeCompile = (shader) => {
    shader.uniforms.hum = hum;
    shader.vertexShader = `varying vec3 on;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\non = position;");
    shader.fragmentShader = `varying vec3 on; uniform float hum[4];\n${shader.fragmentShader}`.replace("#include <map_fragment>", `
      diffuseColor *= texture2D(map, vMapUv, -0.7);
      float way = 1.0 + dot(on - vec3(16.14, 68.76, 11.03), vec3(0.3229, 0.439, 0.8385)) / 34.0, third = clamp(way, 0.0, 1.0) * 3.0;
      float loud = mix(mix(hum[0], hum[1], min(third, 1.0)), mix(hum[2], hum[3], max(third - 2.0, 0.0)), clamp(third - 1.0, 0.0, 1.0));
      diffuseColor.rgb *= 1.0 + 0.2 * loud * smoothstep(-0.3, 0.1, way) * smoothstep(0.1, 0.5, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));`);
  };

  const nextFrame = () => new Promise(requestAnimationFrame);
  let fitted = null, fitAgain = false;
  async function upload(map, needed, wait) {
    if (onCard.has(map)) return true;
    const mine = turn;
    if (!(await hand(renderer, map, needed, wait)) || lost || mine !== turn) return false;
    onCard.add(map);
    return true;
  }
  async function fit() {
    const mine = turn, needed = () => !lost && mine === turn && wanted && wantsCrate;
    await furnish();
    if (!needed()) return;
    // The reader is looking already. Give the sleeves a frame per strip without waiting for a lull.
    const handed = await Promise.allSettled(crateMaps.map((map) => upload(map, needed, nextFrame)));
    if (!needed() || handed.some((one) => one.status !== "fulfilled" || !one.value)) return;
    furnished = true;
    if (layout()) wake();
  }
  function fitCrate() {
    if (fitted) { fitAgain = true; return; }
    const mine = (fitted = fit().catch(() => {}));
    mine.then(() => {
      if (fitted !== mine) return;
      fitted = null;
      const again = fitAgain;
      fitAgain = false;
      // Room may have come back before the last strip of the old attempt was done.
      if (again && !lost && wanted && wantsCrate && !roomy) fitCrate();
    });
  }

  // ── Where things are ──
  let u = 0, box = null, width = 0, height = 0, ratio = 0, axes = [], dirty = true, sized = "";
  function layout() {
    const wide = place.clientWidth;
    if (!wide) return false;
    width = innerWidth;
    height = innerHeight;
    ratio = devicePixelRatio;
    u = music.getBoundingClientRect().width / 1.85;
    // To a part of a pixel, as the pictures lie: a whole one is seen when the 3D takes their place.
    const from = place.getBoundingClientRect(), front = place.querySelector(".ms-ledge__front").getBoundingClientRect().top - from.top;
    box = { w: wide + 2 * ROOM.side, h: Math.round((ROOM.above + ROOM.below) * u), top: Math.round(front - ROOM.above * u) };
    box.front = front - box.top;
    canvas.style.cssText = `left: ${-ROOM.side}px; top: ${box.top}px; width: ${box.w}px; height: ${box.h}px`;
    const sharp = Math.min(ratio || 1, 3), size = [box.w, box.h, sharp].join();
    if (size !== sized) {
      sized = size;
      renderer.setDrawingBufferSize(box.w, box.h, sharp);
    }
    const scale = u / 100;
    all.scale.setScalar(scale);
    nib.width.value = scale;
    carve(wide / scale);
    axes = [[cup, MIDDLE.cup], [music, MIDDLE.music]].map(([one, x]) => { const { left, width } = one.getBoundingClientRect(); return left - from.left + width * x - wide / 2; });
    axes.push(axes[1] - ASIDE.music * scale);
    const room = !PHONE.matches && (axes[2] - axes[0]) / scale - ASIDE.half - ASIDE.dish >= ASIDE.room;
    const gained = room && !wantsCrate;
    wantsCrate = room;
    roomy = room && onCard.size === crateMaps.length;
    if (gained && !roomy) fitCrate();
    // The pen lies to the right of the cup, on its sheet where there is room for that.
    const free = (axes[1] - axes[0]) / scale - ASIDE.dish - (room ? ASIDE.music + ASIDE.half : ASIDE.base);
    // On a phone the two are smaller, and halfway to the gramophone.
    const phone = PHONE.matches, most = phone ? 0.78 : 1, least = phone ? 0.62 : 1, { air } = SHEET;
    const sheet = free >= 2 * (SHEET.sheet * least + air), half = sheet ? SHEET.sheet : SHEET.pen;
    const smaller = Math.min(most, (free / 2 - (sheet ? air : air / 2)) / half);
    axes.push(axes[0] + (ASIDE.dish + (sheet && !phone ? half + air : free / 2)) * scale);
    pen.fit(sheet, smaller, scale);
    crate.root.hidden = !roomy;
    if (!roomy) { crate.close(); crate.settle(); }
    return (dirty = true);
  }

  const point = new Vector3(), lens = camera.projectionMatrix.clone(), plain = button.sight;
  // Where the points of the gramophone are seen, from the corner of its button: its sound leaves the horn (gramophone-sound.js).
  function sight() {
    const left = ROOM.side + music.offsetLeft, top = box.top - music.offsetTop;
    const see = (at) => {
      point.set(...at).applyMatrix4(lens);
      return [((point.x + 1) / 2) * box.w - left, ((1 - point.y) / 2) * box.h + top];
    };
    return busy() ? null : see;
  }
  // The pictures fit a window 8.65 measures of --u tall, with the front edge 85.5% of the way down it.
  let after = 0, start = 0, opening = 1, from = 0;
  function draw() {
    const scale = u / 100;
    const picture = calm.matches ? 1 : 1 - ease(opening), tall = height + (8.65 * u - height) * picture;
    const far = tall / 2 / Math.tan((FOV / 2) * RAD);
    camera.near = far / 4;
    camera.far = far * 3;
    const here = place.getBoundingClientRect().top + box.top, line = (here + box.front) / height;
    // Give back the difference alone: the scroll itself goes with the reader from the first step.
    if (calm.matches || (!opening && (!start || start === after))) from = line;
    // It never turns past either of the two: after a long jump it would be seen from below.
    const between = Math.min(Math.max(line + (0.855 - from) * picture, Math.min(line, 0.855)), Math.max(line, 0.855));
    const top = picture ? between * tall - box.front : here;
    // The lens stays with the window and the ledge rides past it: that alone turns it. It is square to the thing it
    // looks at, or round things at the side would look crooked from the middle.
    const aim = (x) => {
      camera.aspect = box.w / tall;
      camera.position.set(x, 0, far);
      camera.setViewOffset(box.w, tall, -x, top, box.w, box.h);
      camera.updateMatrixWorld();
    };
    all.rotation.x = REST * RAD - Math.atan(((LINE - 0.5) * tall) / far);
    // The front edge keeps its place on the page, and everything turns about it.
    all.position.set(0, tall / 2 - top - box.front, 0).sub(point.set(0, 0, STONE.lip).applyEuler(all.rotation).multiplyScalar(scale));
    const WITH = new Map([[crate.slides, records], [crate.flies, gramophone]]);
    const show = (one) => { for (const o of all.children) o.visible = (WITH.get(o) || o) === one; };
    [coffee, gramophone, records, writing].forEach((one, i) => { one.position.x = axes[i] / scale; });
    if (roomy) crate.pose(all, record, [axes[2], axes[1]], far);
    if (!scene.matrixWorldAutoUpdate) {
      all.updateMatrixWorld(true); // One pose for all the views.
      wash.lay?.(scale, top + box.front - tall / 2);
    }
    // Where a point of a thing is seen on the canvas.
    const seen = (thing, x, y, z) => {
      thing.localToWorld(point.set(x, y, z)).project(camera);
      return [((point.x + 1) / 2) * box.w, ((1 - point.y) / 2) * box.h];
    };
    hum.value = [0, 1, 2, 3].map((i) => button.hum?.((i / 3) * 0.4) || 0);
    renderer.clear();
    show(stone);
    aim(0);
    renderer.render(scene, camera);
    [coffee, writing, gramophone, records].forEach((one) => {
      const i = [coffee, gramophone, records, writing].indexOf(one);
      if (one === records && !roomy) return;
      show(one);
      renderer.clearDepth();
      aim(axes[i]);
      // A record on its way goes past the edges of the part that is drawn finer.
      if (one === gramophone && !PHONE.matches && !crate.flies.children.length) {
        const sharp = renderer.getPixelRatio(), k = scale * sharp, [x, y] = seen(got.gramophone.whole, 0, 0, 0);
        got.gramophone.whole.visible = false;
        renderer.render(scene, camera);
        got.gramophone.whole.visible = true;
        shade.visible = false;
        const drawn = close.draw(scene, camera, [Math.floor(x * sharp - 112 * k), Math.floor(y * sharp - 330 * k), ...detail(close, k)], [box.w, box.h]);
        if (!drawn) renderer.render(scene, camera);
        shade.visible = true;
      } else if (one === writing) {
        const sharp = renderer.getPixelRatio(), k = scale * sharp, [x, y] = seen(writing, 0, 0, 0);
        if (!closer.draw(scene, camera, [Math.floor(x * sharp - 90 * k), Math.floor(y * sharp - 72 * k), ...detail(closer, k)], [box.w, box.h])) renderer.render(scene, camera);
      } else renderer.render(scene, camera);
      // What the page puts over the drawing follows it: the steam over the rim, and where a record lands.
      const place = (...to) => { const [x, y] = seen(...to); return [x - ROOM.side, y + box.top]; };
      const spot = (...to) => place(one === coffee ? mug : got.gramophone.whole, ...to);
      if (one === records) crate.touch(Object.assign(place, { scale }));
      else if (one === writing) pen.touch(place);
      else if (one === coffee) {
        const [x, y] = spot(0, 6.3, 0);
        steam.style.translate = `${x - (cup.offsetLeft + cup.offsetWidth * MIDDLE.cup)}px ${y - (cup.offsetTop + cup.offsetHeight * RIM)}px`;
      } else {
        lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(got.gramophone.whole.matrixWorld);
      }
      if (one === gramophone && disc.isConnected) {
        const { x: a, y: b, z: c } = record.position, [x, y] = spot(a, b, c), r = 14.7 * CM * scale;
        const [, back] = spot(a, b, c - 14.7), [, near] = spot(a, b, c + 14.7), h = Math.max(2, Math.abs(near - back) / Math.cos(26 * RAD));
        disc.style.cssText = `left: ${x - r - disc.offsetParent.offsetLeft}px; top: ${y - h / 2 - disc.offsetParent.offsetTop}px; width: ${2 * r}px; height: ${h}px`;
      }
    });
    // The still box stands there until the first frame that has its drawing.
    if (drawnCrate !== roomy) {
      drawnCrate = roomy;
      place.classList.toggle("crate-joined", roomy && place.classList.contains("is-live"));
      place.classList.toggle("has-crate", roomy);
    }
  }

  // ── What moves ── the same order and times as the drawing on the homepage (gramophone.css)
  // Each has a value, where it is going, when it sets off and how long it takes.
  const moves = {};
  const ease = (x) => x * x * (3 - 2 * x);
  function send(name, to, wait = 0, time = 300) {
    const move = moves[name];
    if (move.to === to) return;
    Object.assign(move, { from: move.at, to, start: performance.now() + wait, time });
  }
  const UP = 4.8, CUPPED = 0, DOWN = -1.11, OVER = -18.4; // Degrees: the arm lifted, in its rest, and with the needle on the record.
  for (const [name, value] of [["lift", CUPPED], ["swing", 0], ["speed", 0], ["wind", 0], ["hint", 0]]) moves[name] = { at: value, to: value, from: value, start: 0, time: 1 };
  const SPEED = -360 / 7; // Degrees a second, as on the homepage.
  let state = "", turned = 0, bare = false, landing = 0;
  function heed(jump = false) {
    const changing = "changing" in button.dataset, now = changing ? "changing" : button.dataset.state || "idle";
    if (bare !== changing) { bare = changing; dirty = true; }
    if (now === state && !jump) return;
    const before = state;
    state = now;
    clearTimeout(landing);
    const on = now === "loading" || now === "playing";
    send("speed", on || changing ? 1 : 0, 0, 1500);
    if (on || changing) {
      const swinging = moves.swing.to !== (changing ? 0 : OVER);
      if (now !== "playing" || swinging) send("lift", UP, 0, 140);
      send("swing", changing ? 0 : OVER, changing ? 60 : 50, changing ? 300 : 420);
      // The needle goes down once the arm is over the record.
      const left = moves.swing.at === OVER ? 0 : moves.swing.start + moves.swing.time - performance.now();
      if (now === "playing") landing = setTimeout(() => { send("lift", DOWN, 0, 200); wake(); }, Math.max(0, left));
      if (before === "idle") send("wind", moves.wind.to - 360, 0, 1100);
    } else if (moves.swing.to) {
      send("lift", UP, 0, 200);
      send("swing", 0, 160, 700);
      landing = setTimeout(() => { send("lift", CUPPED, 0, 220); wake(); }, 880);
    } else send("lift", CUPPED, 0, 220);
    if (jump || calm.matches) {
      clearTimeout(landing);
      const end = { lift: now === "playing" ? DOWN : on || changing ? UP : CUPPED, swing: on ? OVER : 0, speed: on ? 1 : 0, wind: moves.wind.to };
      for (const [name, at] of Object.entries(end)) Object.assign(moves[name], { at, to: at, from: at });
      dirty = true;
    }
    wake();
  }
  function step(now, passed) {
    let moving = false;
    for (const move of Object.values(moves)) {
      if (move.at === move.to) continue;
      const x = Math.min(1, Math.max(0, (now - move.start) / move.time));
      move.at = x === 1 ? move.to : move.from + (move.to - move.from) * ease(x);
      moving = true;
    }
    if (moves.speed.at && !calm.matches) {
      turned = (turned + SPEED * moves.speed.at * passed) % 360;
      moving = true;
    }
    record.rotation.y = turned * RAD;
    platter.rotation.y = record.rotation.y;
    arm.rotation.y = moves.swing.at * RAD;
    lift.rotation.set(0, -45.62 * RAD, moves.lift.at * RAD, "YXZ");
    // The arm's shadow gathers on the record as the needle comes down.
    armShade.scale.x = armShade.scale.z = Math.max(0.0001, (moves.swing.at / OVER) * Math.min(1, (UP - moves.lift.at) / (UP - DOWN)));
    crank.rotation.x = (moves.wind.at + moves.hint.at) * RAD;
    if (crate.step(now, passed)) moving = true;
    if (pen.step(now)) moving = true;
    // Only now: a record may just have landed. The light on the grooves does not turn with them.
    record.visible = sheen.visible = !("changing" in button.dataset);
    return moving;
  }
  const watch = new MutationObserver(() => heed());
  watch.observe(button, { attributes: true, attributeFilter: ["data-state", "data-changing"] });
  // The crank gives a little under a pointer.
  const hint = (event) => {
    if (event.pointerType !== "mouse" || calm.matches) return;
    send("hint", event.type === "pointerenter" && ["idle", "paused", "error"].includes(state) ? -14 : 0, 0, 260);
    wake();
  };
  button.addEventListener("pointerenter", hint, { signal });
  button.addEventListener("pointerleave", hint, { signal });

  // ── When it draws ── only while it can be seen and something has changed
  let shown = false, rolling = false, seen = false, frame = 0, last = 0, was = NaN;
  function tick(now) {
    frame = 0;
    if (!shown || !seen) return;
    if (busy()) {
      last = now;
      frame = requestAnimationFrame(tick);
      return;
    }
    const moving = step(now, Math.min(now - last, 50) / 1000), place = calm.matches ? 0 : scrollY;
    // Only the first scroll sets it off, and only once the pictures have gone.
    if (!opening && !start && !rolling && place !== was) start = Math.max(after, now);
    if (start && opening < 1) {
      if (now < start) frame ||= requestAnimationFrame(tick);
      else {
        opening = Math.min(1, (now - start) / 900);
        dirty = true;
      }
    }
    last = now;
    if (moving || dirty || place !== was) {
      dirty = false;
      was = place;
      draw();
      frame ||= requestAnimationFrame(tick); // One more, to see whether that was all. A step may have asked for it already.
    }
  }
  function wake() {
    if (!shown || !seen || frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function redraw() { dirty = true; wake(); }
  function finish(now = false) {
    if (!wash) return;
    wash.end();
    wash = null;
    if (lost || scene.matrixWorldAutoUpdate) return;
    scene.matrixWorldAutoUpdate = true;
    // If it is put away, the last picture stays on the canvas until it is seen again.
    if (now || !seen) draw();
    else redraw();
  }
  addEventListener("scroll", wake, { passive: true, signal });
  calm.addEventListener("change", () => { opening = 1; dirty = true; wake(); }, { signal });
  const view = new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; if (!seen) crate.close(); wake(); }, { rootMargin: "80px" });
  view.observe(place);
  // The bars of a phone come and go while it scrolls. A change of height alone does not count there.
  const measure = () => {
    if (!shown || (innerWidth === width && devicePixelRatio === ratio && matchMedia("(pointer: coarse)").matches)) return;
    if (layout()) wake();
  };
  addEventListener("resize", measure, { signal });

  drop = () => {
    finish();
    watch.disconnect();
    view.disconnect();
    clearTimeout(landing);
    clearTimeout(leaving);
    crate.close();
    crate.settle();
    shown = false;
    button.sight = plain;
    canvas.remove();
    crate.root.remove();
    pen.root.remove();
    place.classList.remove("is-live", "has-crate", "crate-joined");
    steam.style.translate = disc.style.cssText = "";
  };

  // The drawings take much of the memory of the graphics card, so they leave it a while after the reader has gone.
  const maps = () => [...["stone", "wall", "ends", "in", "out", "dish", "spoon", "shade", "labels"].map((name) => got[name]), ...got.gramophone.maps, ...got.pen.maps, ...(furnished ? crateMaps : [])];
  let away = false, wanted = false, leaving = 0, coming = null, turn = 0;
  // True once they are all there; not if it has left again meanwhile.
  async function load(already) {
    const mine = turn;
    for (const map of maps()) {
      if (map === already) continue;
      await rest();
      if (lost || mine !== turn) return false;
      try {
        const needed = () => !lost && mine === turn;
        if (crateMaps.includes(map)) await upload(map, needed, rest);
        else await hand(renderer, map, needed, rest);
      } catch (error) {
        if (!map.badFile || map.file || map.image) throw error;
        if (lost || mine !== turn) return false;
        furnished = false;
      }
    }
    if (lost || mine !== turn) return false; // It may have left during the last one.
    away = false;
    await rest();
    return mine === turn;
  }
  function leave() {
    if (lost) return;
    away = true;
    turn++;
    coming = null;
    for (const map of maps()) map.dispose();
    if (!furnished) for (const map of crateMaps) map.dispose();
    onCard.clear();
    fitted = null;
    fitAgain = false;
    close.leave();
    closer.leave();
    renderer.setSize(1, 1, false);
    sized = "";
    drawnCrate = false;
    crate.root.remove();
    pen.root.remove();
    place.classList.remove("is-live", "has-crate", "crate-joined"); // The pictures stand there again when it is opened.
  }
  // Asking about a program or a framebuffer would also wait for earlier work from the bookshelf.
  async function ready() {
    const gl = renderer.getContext(), mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 2000;
    gl.flush();
    if (!mark) return;
    do await new Promise((go) => setTimeout(go, 1)); while (!lost && performance.now() < end && gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED);
    gl.deleteSync(mark);
  }
  // Even a compiled program can keep the page waiting on its first draw. Try each on the unseen canvas.
  async function rehearse() {
    // The reader may have pressed the seal while we waited for the card.
    const pressed = () => wash && document.querySelector("[data-skin-toggle][aria-busy]");
    if (pressed()) await rest();
    if (lost) return;
    const first = [], known = new Set();
    for (const part of [writing, ...all.children]) { // The pen first, so that its shaders are tried where it is drawn.
      part.traverse((mesh) => {
        if (!mesh.isMesh) return;
        // What is clear and has two faces has a program for each.
        for (const material of [mesh.material].flat()) {
          const programs = [...renderer.properties.get(material).programs.values()];
          if (programs.some((one) => !known.has(one))) first.push([{ geometry: mesh.geometry, material }, finer.get(part)]);
          for (const one of programs) known.add(one);
        }
      });
    }
    // Both faces, with the brass's colours and the burin's direction. A shader must actually colour a pixel.
    const square = shape({
      position: [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3], uv: [[0, 0, 1, 0, 1, 1, 0, 1], 2],
      color: [new Float32Array(16).fill(1), 4], pen: [[1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3],
    }, [0, 1, 2, 2, 3, 0, 2, 1, 0, 0, 3, 2]);
    const gl = renderer.getContext();
    camera.position.z = 5;
    camera.setViewOffset(128, 128, 0, 0, 128, 128);
    for (const [{ geometry, material }, aside] of first) {
      await rest();
      if (lost) break;
      await ready();
      if (pressed()) await rest();
      if (lost) break;
      // The presence of normals selects a different program, even on the unlit brass.
      if (geometry.attributes.normal) square.setAttribute("normal", square.attributes.pen);
      else square.deleteAttribute("normal");
      const one = new Mesh(square, material), map = material.map;
      if (map) material.map = got.labels; // The others are still going over, or not needed on a phone.
      renderer.clear();
      if (!used(aside) || !aside.draw(one, camera, [0, 0, 128, 128], [128, 128])) renderer.render(one, camera);
      material.map = map;
      gl.flush();
    }
    square.dispose();
  }
  // The pen itself too, once its pictures are there: its corners are packed in a way of their own, which the first drawing
  // would have to learn. It is seen from above.
  async function dip() {
    await rest();
    if (lost) return;
    camera.position.set(0, 300, 300);
    camera.lookAt(0, 0, 0);
    closer.draw(writing, camera, [0, 0, 128, 128], [128, 128]);
    camera.quaternion.identity();
    await ready(); // Or the first drawing would wait for it.
  }
  carve(STONE.long); // The shaders depend on what the stone is made of.
  await pause();
  if (!lost) {
    if (prepare && pencil()) wash = prepare([coffee, writing, records, gramophone], PHONE.matches);
    const sheets = Array.from(finer.values(), (one) => one.sheet);
    const compiled = Promise.all([renderer.compileAsync(scene, camera), ...sheets.map((sheet) => renderer.compileAsync(sheet, camera))]);
    await hand(renderer, got.labels, () => !lost);
    if (!lost) await Promise.all([load(got.labels), compiled.then(() => !lost && rehearse())]);
    wash?.colour();
    if (!lost) await dip();
  }
  await pause();

  return {
    // All of it is here, and can be shown at once.
    get stands() { return !lost && !away; },
    get wash() { return shown ? wash : null; },
    // The manuscript lies open; or it is being unrolled, and unseen() says whether the roll has yet to come past here.
    // Then the pictures are never seen, and it has its own angle from the start.
    async show(unseen) {
      const early = !!unseen;
      wanted = true;
      clearTimeout(leaving);
      if (shown && rolling && !early) {
        rolling = false;
        wash?.open(music, calm, heat, redraw, finish, busy);
        was = scrollY; // It has gone from the homepage's to the manuscript's.
        dirty = true;
        wake();
        return;
      }
      if (away && !(await (coming ||= load()))) return;
      coming = null;
      if (!sized) await ready(); // Sizing the canvas would wait for what the card still has to do.
      if (lost || !wanted || renderer.getContext().isContextLost()) return;
      const resize = !sized;
      if (!layout()) return;
      if (resize) {
        for (const one of finer.values()) if (used(one)) one.reserve(...detail(one, u / 100 * renderer.getPixelRatio()));
        const gone = () => lost || !wanted || shown || renderer.getContext().isContextLost();
        await ready();
        if (gone()) return;
        for (const one of finer.values()) if (used(one)) one.check();
        await nextFrame(); // Leave the first drawing a frame to itself.
        if (gone()) return;
        if (width !== innerWidth || height !== innerHeight || ratio !== devicePixelRatio) layout();
      }
      shown = true;
      rolling = early;
      if (!canvas.isConnected) place.prepend(canvas);
      if (!crate.root.isConnected) place.append(crate.root);
      if (!pen.root.isConnected) canvas.after(pen.root); // Under the lists that open over the ledge.
      heed(true);
      step(performance.now(), 0);
      const first = early && unseen();
      if (wash) {
        if (!first || !pencil()) finish();
        else {
          scene.matrixWorldAutoUpdate = false;
          document.addEventListener("visibilitychange", finish, { once: true, signal });
          calm.addEventListener("change", finish, { once: true, signal });
        }
      }
      opening = resize && !first && !calm.matches ? 0 : 1;
      was = scrollY;
      start = 0;
      draw();
      place.classList.toggle("is-early", first);
      place.classList.add("is-live"); // It comes up over the pictures (ledge.css).
      after = performance.now() + 400;
      button.sight = sight;
      wake();
    },
    hide() {
      finish(true);
      shown = wanted = rolling = false;
      wantsCrate = false;
      button.sight = plain;
      clearTimeout(leaving);
      if (!keep()) leaving = setTimeout(leave, 20000);
      crate.close();
      crate.settle();
    },
  };
}
