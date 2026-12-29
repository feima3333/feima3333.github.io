// The box of records beside the gramophone. A click lifts one out in its sleeve; the arrows, a swipe or the wheel leaf
// through them; a click on the one that is out puts it on the gramophone. ledge.js draws it and says when.
import { DoubleSide, Euler, Group, Mesh, PlaneGeometry, Quaternion, Vector3 } from "../bookshelf/three.js?v=2";
import { outline, shape } from "./glb.js?v=113";

const RAD = Math.PI / 180;
// Centimetres: the box, a sleeve, the disc and its label, and the first and the last place in the box.
const BOX = { wide: 26, high: 11.5, deep: 15.5, thick: 0.9 }, SIDE = 21.5, DISC = 13.97, LABEL = 5.45, FIRST = 5.2, LAST = -5.2;
const OUT = { grown: 1.9, x: -2.5, y: 16, z: 15 }; // The one that is lifted out: how much larger it looks, and where its lower edge is.
const HOME = { from: 0.86, time: 750 }; // The empty sleeve goes back into the box as its record comes down: from this part of its way on, in milliseconds.
const CLIMB = 0.3; // The part of a record's way in which it leaves its sleeve.
const mix = (a, b, k) => a + (b - a) * k, clamp = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };

// Flat pieces cut from one picture: corners (from the lower left, anticlockwise), and left, top, right and bottom in it.
function pieces(list, wide, high) {
  const position = [], uv = [], index = [];
  for (const [corners, [l, t, r, b]] of list) {
    const n = position.length / 3;
    position.push(...corners.flat());
    for (const [x, y] of [[l, b], [r, b], [r, t], [l, t]]) uv.push(x / wide, 1 - y / high);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return shape({ position: [position, 3], uv: [uv, 2] }, index);
}
// A board. looks: the part of the picture on its front, back, left, right, top and foot.
function board([x0, x1], [y0, y1], [z0, z1], looks, wide, high) {
  const p = (x, y, z) => [x, y, z];
  return pieces([
    [[p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], looks[0]],
    [[p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0)], looks[1]],
    [[p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0)], looks[2]],
    [[p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1)], looks[3]],
    [[p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0)], looks[4]],
    [[p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], looks[5]],
  ], wide, high);
}

// music: what the gramophone lets others do with its records (gramophone.js). record: the one on the turntable.
export function createCrate(place, { got, drawn, over, ink, unit, music, record, calm, signal, wake }) {
  const { list, current } = music, last = list.length - 1;
  const group = new Group(), box = new Group(), slides = new Group(), flies = new Group();
  group.add(box);

  // ── The box ── four boards and a floor, dovetailed
  const W = 1160, H = 1080, FRONT = [0, 0, 1160, 520], FLANK = [0, 520, 680, 1040], EDGE = [0, 1042, 1160, 1078], EDGE2 = [1078, 60, 1118, 500];
  const { wide, high, deep, thick } = BOX, w = wide / 2, d = deep / 2;
  for (const [tone, ...sizes] of [
    [0.5, [-w, w], [0, high], [-d, -d + thick]],
    [0.45, [-w + thick, w - thick], [0, thick], [-d + thick, d - thick]],
    [1, [-w, -w + thick], [0, high], [-d + 0.01, d - 0.01]],
    [0.62, [w - thick, w], [0, high], [-d + 0.01, d - 0.01]],
    [1, [-w, w], [0, high], [d - thick, d]],
  ]) {
    const side = sizes[0][1] - sizes[0][0] < 2;
    const mesh = new Mesh(board(...sizes, [FRONT, FRONT, side ? FLANK : EDGE2, side ? FLANK : EDGE2, side ? [700, 560, 736, 1000] : EDGE, EDGE], W, H), drawn(got.wood));
    mesh.material.color.setScalar(tone);
    outline(mesh, 0.17, ink);
    box.add(mesh);
  }
  const shade = new Mesh(new PlaneGeometry(190 / unit, 120 / unit), drawn(got.crateShade, over));
  shade.rotation.x = -90 * RAD;
  shade.position.set(-35 / unit, 0.1, 0);
  group.add(shade);

  // ── The sleeves ── and in each its record, seen through the hole
  const PW = 2560, PH = 1536, PAPER = [1800, 1032, 2040, 1528], DARK = [2060, 1036, 2540, 1520];
  const cell = (i) => { const x = (i % 5) * 256, y = 1024 + Math.floor(i / 5) * 256; return [x, y, x + 256, y + 256]; };
  const quad = (r, z, look) => [[[-r, SIDE / 2 - r, z], [r, SIDE / 2 - r, z], [r, SIDE / 2 + r, z], [-r, SIDE / 2 + r, z]], look];
  const sleeves = list.map((_, i) => {
    const x = (i % 5) * 512, y = Math.floor(i / 5) * 512, half = SIDE / 2;
    const paper = board([-half, half], [0, SIDE], [-0.2, 0.2], [[x + 1, y + 1, x + 511, y + 511], PAPER, PAPER, PAPER, PAPER, PAPER], PW, PH);
    const mesh = new Mesh(paper, drawn(got.sleeves, { alphaTest: 0.5 }));
    outline(mesh, 0.13, ink);
    const back = new Mesh(pieces([quad(5, -0.1, DARK)], PW, PH), drawn(got.sleeves));
    const disc = new Mesh(pieces([quad((0.47 * SIDE * LABEL * 1.28) / DISC, 0, cell(i))], PW, PH), drawn(got.sleeves));
    const one = new Group();
    one.add(mesh, back, disc);
    box.add(one);
    return { one, mesh, disc, out: 0, lean: 6, nod: 0, way: 0, home: 0, flight: null, flying: null, slot: mix(FIRST, LAST, i / last) };
  });

  // A round piece, lying down.
  function round(r, y, [l, t, right, b], look, map = got.sleeves, wide = PW, high = PH) {
    const position = [0, y, 0], uv = [(l + right) / 2 / wide, 1 - (t + b) / 2 / high], index = [], N = 72;
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * 2 * Math.PI, x = Math.cos(a), z = Math.sin(a);
      position.push(x * r, y, z * r);
      uv.push(mix(l, right, 0.5 + x * look) / wide, 1 - mix(t, b, 0.5 + z * look) / high);
      if (k) index.push(0, k + 1, k);
    }
    return new Mesh(shape({ position: [position, 3], uv: [uv, 2] }, index), drawn(map, { side: DoubleSide }));
  }
  // The labels lie on the turntable where there is no box, too, so they have a picture of their own.
  const label = (i) => { const x = (i % 5) * 256, y = Math.floor(i / 5) * 256; return round(LABEL, 0.05, [x, y, x + 256, y + 256], 0.39, got.labels, 1280, 512); };
  // Change the face of the label, keeping its pencil and the way it turns.
  const onTable = label(current()), labels = { [current()]: onTable.geometry };
  record.add(onTable);
  function name(i) {
    onTable.geometry = labels[i] ||= label(i).geometry;
  }
  function lifted(i) {
    const disc = new Group();
    disc.add(round(DISC, 0, [1280, 1024, 1792, 1536], 331 / 670), label(i));
    return disc;
  }

  // ── What one touches ──
  const root = document.createElement("div");
  root.className = "ms-crate";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Box of records");
  root.innerHTML = `<button type="button" class="ms-crate__box" aria-expanded="false" aria-label="Look through the records"></button>
    <button type="button" class="ms-crate__pick" hidden></button>
    <p class="ms-crate__line"><button type="button" aria-label="Previous record"><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M9 3 3 10l6 7"/></svg></button><span aria-live="polite"><b></b><small></small></span><button type="button" aria-label="Next record"><svg viewBox="0 0 12 20" aria-hidden="true"><path d="m3 3 6 7-6 7"/></svg></button></p>`;
  const [lid, pick] = root.children, line = root.lastElementChild, [before, after] = line.querySelectorAll("button");
  let open = false, at = 0, near = false, swiped = false, shut = -Infinity, wraps = false;

  function say() {
    const { title, by } = list[at];
    line.querySelector("b").textContent = title;
    line.querySelector("small").textContent = by;
    pick.setAttribute("aria-label", `Play ${title}, ${by}`);
  }
  // After the last one comes the first.
  function leaf(by) {
    const to = at + by, { length } = list;
    if (to < 0 || to > last) wraps = true;
    at = ((to % length) + length) % length;
    say();
    wake();
  }
  function turn(on, focus) {
    if (open === on) return;
    open = on;
    if (on) { at = current(); say(); }
    lid.setAttribute("aria-expanded", String(on));
    root.classList.toggle("is-open", on);
    pick.hidden = !on;
    if (on || focus) (on ? pick : lid).focus({ preventScroll: true });
    // The name under the sleeve may lie below the window.
    const under = on ? line.getBoundingClientRect().bottom + 16 - innerHeight : 0;
    if (under > 0) scrollBy({ top: under, behavior: calm.matches ? "instant" : "smooth" });
    wake();
  }
  lid.addEventListener("click", (event) => { if (!swiped || !event.detail) turn(!open, !event.detail); });
  pick.addEventListener("click", (event) => {
    if (swiped && event.detail) return; // The end of a swipe. A press of Enter is none.
    const from = current(), to = at;
    const other = music.pick(to);
    if (other && !calm.matches) return fly(from, to);
    putAway(to);
    if (other) music.landed(); // Otherwise it lies there already, and only plays.
  });
  // One has been chosen. If one leafs on meanwhile, the box stays open.
  function putAway(i) {
    if (!open || at !== i) return;
    sleeves[i].home = performance.now();
    turn(false, root.contains(document.activeElement));
    shut = performance.now();
  }
  before.addEventListener("click", () => leaf(-1));
  after.addEventListener("click", () => leaf(1));
  lid.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") { near = true; wake(); } });
  lid.addEventListener("pointerleave", () => { near = false; wake(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Tab") root.classList.add("is-keyed"); }, { signal });
  root.addEventListener("pointerdown", () => root.classList.remove("is-keyed"));
  // Before the page, which rolls the manuscript up at Escape.
  document.addEventListener("keydown", (event) => {
    // One may reach for Escape just as the box shuts by itself.
    const late = !open && event.key === "Escape" && performance.now() - shut < 1000;
    if ((!open && !late) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape" && (late || !root.contains(document.activeElement)) &&
        document.querySelector('[data-gramophone][aria-expanded="true"]')) return; // Escape belongs to the list now.
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const at = document.activeElement;
    if (by && (at === document.body || root.contains(at))) leaf(by);
    else if (event.key === "Escape") turn(false, root.contains(document.activeElement));
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, signal });
  document.addEventListener("pointerdown", (event) => { if (open && !root.contains(event.target)) turn(false); }, { capture: true, signal });
  // A swipe or a drag: a sleeve for every 44 pixels.
  let hand = null;
  root.addEventListener("pointerdown", (event) => {
    swiped = false;
    if (open && event.isPrimary && !event.button) hand = { x: event.clientX, id: event.pointerId };
  });
  addEventListener("pointermove", (event) => {
    if (!hand || event.pointerId !== hand.id) return;
    const by = Math.trunc((hand.x - event.clientX) / 44);
    if (!by) return;
    swiped = true;
    hand.x -= by * 44;
    leaf(by);
  }, { signal });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => (hand = null), { signal });
  // The wheel, and two fingers on a trackpad: one sleeve at a time, however hard it is thrown.
  let rolled = 0, rolledAt = 0, held = 0;
  root.addEventListener("wheel", (event) => {
    if (!open || event.ctrlKey) return;
    event.preventDefault();
    const now = performance.now(), step = (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) * (event.deltaMode ? 30 : 1);
    if (now - rolledAt > 200 || step * rolled < 0) rolled = 0;
    rolledAt = now;
    rolled += step;
    if (Math.abs(rolled) < 50 || now < held) return;
    leaf(Math.sign(rolled));
    rolled = 0;
    held = now + 130;
  }, { passive: false });

  // ── A record changes ── the old one goes back into its sleeve while the new one comes
  function send(i, to, wait, time) {
    const thing = sleeves[i];
    thing.flight = { from: thing.way, to, start: performance.now() + wait, time: time * (0.45 + 0.55 * Math.abs(to - thing.way)), high: to ? 15 : 27 };
    if (!thing.flying) thing.flying = lifted(i);
  }
  function fly(from, to) {
    if (!sleeves[from].flight) sleeves[from].way = 1;
    sleeves.forEach((thing, i) => { if (i !== to && (i === from || thing.flight)) send(i, 0, thing.flight ? 0 : 260, 1200); });
    send(to, 1, 330, 1350);
    wake();
  }

  // ── Frame by frame ──
  const face = new Quaternion(), tilt = new Quaternion(), flat = new Quaternion(), up = new Quaternion().setFromEuler(new Euler(90 * RAD, 0, 0));
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), e = new Vector3(), size = new Vector3(), turned = new Quaternion();
  // passed: seconds. True while something moves.
  function step(now, passed) {
    let moving = false;
    const pull = calm.matches ? 1 : 1 - Math.exp(-passed * 11), playing = current();
    const near_ = (value, to, small) => {
      if (Math.abs(to - value) < small) return to;
      moving = true;
      return mix(value, to, pull);
    };
    // From one end to the other, all of them would fall over at once. They wait until the one that comes stands before them.
    if (!open || sleeves[at].out > 0.9) wraps = false;
    sleeves.forEach((thing, i) => {
      if (open || calm.matches) thing.home = 0;
      if (thing.home) {
        const k = clamp((now - thing.home) / HOME.time);
        thing.out = 1 - smooth(k);
        if (k === 1) thing.home = 0;
        moving = true;
      } else thing.out = near_(thing.out, open && i === at ? 1 : 0, 0.001);
      if (!wraps) thing.lean = near_(thing.lean, open ? (i < at ? -8 : 9) : 6, 0.02);
      thing.nod = near_(thing.nod, near && !open && i === playing ? 1 : 0, 0.002);
      const { flight } = thing;
      if (flight) {
        const k = clamp((now - flight.start) / flight.time);
        thing.way = mix(flight.from, flight.to, smooth(k));
        moving = true;
        if (flight.to && k > HOME.from && !flight.down) {
          flight.down = true;
          putAway(i);
        }
        if (k === 1) {
          thing.flight = null;
          if (flight.to) music.landed();
        }
      } else if (thing.way && i !== playing) thing.way = 0; // The music went on to another.
    });
    if (!sleeves.some((thing) => thing.flight)) {
      // It is on the turntable, whoever put it there.
      sleeves.forEach((thing, i) => { thing.way = i === playing ? 1 : 0; });
      name(playing);
    }
    return moving;
  }
  // Puts everything in its place. all: the ledge. lenses: the middle of the view on the box and on the gramophone. far: from the eye.
  function pose(all, table, lenses, far) {
    all.updateMatrixWorld(true);
    box.getWorldQuaternion(face).invert(); // From here on, square to the reader.
    for (const thing of sleeves) {
      const { one, out, slot } = thing, rise = smooth(out / 0.62), come = smooth((out - 0.3) / 0.7);
      one.position.set(come * OUT.x, thick + 0.1 + rise * 21 - come * (21 + thick - OUT.y) + thing.nod * 2.2, slot + come * (OUT.z - slot * 0.8));
      tilt.setFromEuler(new Euler(-thing.lean * RAD, 0, 0));
      one.quaternion.copy(tilt).slerp(face, come);
      one.scale.setScalar(mix(1, OUT.grown, come));
      thing.mesh.material.color.setScalar(mix(mix(0.94, 0.8, (FIRST - slot) / (FIRST - LAST)), 1, rise));
      thing.disc.visible = !thing.way && !thing.flight;
    }
    box.updateMatrixWorld(true);
    const scale = all.scale.x;
    for (const thing of sleeves) {
      const { flying, flight, way, one, out } = thing;
      if (!flying) continue;
      if (!flight) { flying.removeFromParent(); continue; }
      const grown = one.scale.x * unit * scale, side = SIDE * grown, free = clamp(way / CLIMB);
      one.localToWorld(a.set(0, SIDE / 2, 0));
      one.getWorldQuaternion(turned);
      // Out of its side when it is held up, out of the top when it stands in the box.
      const how = smooth(out) * 90 * RAD;
      e.set(Math.sin(how), Math.cos(how), 0).applyQuaternion(turned);
      b.copy(a).addScaledVector(e, side * 1.02);
      const quarter = turned.multiply(up), small = (0.47 * SIDE * grown) / DISC;
      if (way <= CLIMB) {
        flying.position.lerpVectors(a, b, free);
        flying.quaternion.copy(quarter);
        size.setScalar(small);
        if (flying.parent !== slides) slides.add(flying);
      } else {
        const t = (way - CLIMB) / (1 - CLIMB), lay = smooth(t * 1.5), whole = unit * scale;
        table.localToWorld(c.set(0, 0.12, 0));
        table.getWorldQuaternion(flat);
        e.multiplyScalar(side * 0.2).add(b);
        e.y += side * 0.26;
        a.set(0, flight.high, 0).applyQuaternion(flat).multiplyScalar(whole).add(c); // Above the turntable.
        const u = 1 - t, z = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
        flying.position.set(0, 0, 0).addScaledVector(b, z[0]).addScaledVector(e, z[1]).addScaledVector(a, z[2]).addScaledVector(c, z[3]);
        flying.quaternion.copy(quarter).slerp(flat, lay);
        size.setScalar(mix(small, whole, lay));
        // The gramophone is seen through a lens of its own. Coming from the box, a record goes over to it little by little.
        const [from, to] = lenses, lens = mix(from, to, lay), p = flying.position, deepness = far / (far - p.z);
        p.x = to + (lens + (p.x - lens) * deepness - to) / deepness;
        if (flying.parent !== flies) flies.add(flying);
      }
      // All that was in the window's measure. It is drawn as a part of the ledge.
      all.worldToLocal(flying.position);
      flying.quaternion.premultiply(all.getWorldQuaternion(tilt).invert());
      flying.scale.copy(size).divideScalar(scale);
    }
  }
  // Where the buttons lie. spot() turns a place on the ledge into one on the page.
  function touch(spot) {
    const corners = [[-w, 0, d], [w, 0, d], [-w, SIDE, 0], [w, SIDE, 0]].map(([x, y, z]) => spot(box, x, y, z)), xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)], width = Math.max(...xs) - left, foot = Math.max(...ys);
    lid.style.cssText = `left: ${left}px; top: ${top}px; width: ${width}px; height: ${foot - top}px`;
    // Not the sleeve that is on its way, but the place it goes to.
    const [x, y] = spot(box, OUT.x, OUT.y, OUT.z), whole = SIDE * OUT.grown * unit * spot.scale;
    pick.style.cssText = `left: ${x - whole / 2}px; top: ${y - whole}px; width: ${whole}px; height: ${whole}px`;
    line.style.left = `${left + width / 2}px`;
  }

  return {
    group, slides, flies, root, step, pose, touch, close: () => turn(false),
    // There is nothing to see of it any more. A record on its way has arrived.
    settle() {
      shut = -Infinity; // A late Escape belongs to this visit only.
      const coming = sleeves.some((thing) => thing.flight?.to);
      for (const thing of sleeves) { thing.flight = null; thing.flying?.removeFromParent(); }
      if (coming) music.landed();
    },
  };
}
