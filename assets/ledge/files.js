// The files of the ledge. They can be sent for before anything is made of them: bring() is cheap enough for the moment
// the roll comes down, and ledge.js then finds them here.
const kept = new Map();
let round = {};
export const PHONE = matchMedia("(max-width: 520px)"); // No box of records there (ledge.css), and the gramophone with its drawings at half the size.
export const NEEDED = ["stone.webp", "wall.webp", "ends.webp", "cup-in.webp", "cup-out.webp", "cup-dish.webp", "cup-spoon.webp", "gramophone-shadow.webp", "crate-labels.webp", "cup.glb", "pen.glb"];
export const BOX = ["crate-wood.webp", "crate-sleeves.webp", "crate-shadow.webp"];
export const gramophone = (phone = PHONE.matches) => (phone ? "gramophone-small.glb" : "gramophone.glb");

async function send(name, priority) {
  const response = await fetch(new URL(`${name}?v=106`, import.meta.url), { priority });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.blob();
}
// What makes them: asked for in one go, not one after another.
let called = false;
const SCRIPTS = ["ledge.js?v=106", "glb.js?v=106", "crate.js?v=106", "pen.js?v=106", "../bookshelf/three.js?v=2"];
function call() {
  if (called) return;
  called = true;
  for (const name of SCRIPTS)
    document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: new URL(name, import.meta.url).href }));
}
// With a mouse they are sent for on the homepage, long before anything runs: the scripts go to the browser's cache only,
// where a preloaded module would be read at once.
function store(priority) {
  for (const name of [...SCRIPTS, "wash.js?v=106"])
    fetch(new URL(name, import.meta.url), { priority }).then((response) => response.blob()).catch(() => {});
}
export function bring(priority) {
  if (priority) store(priority);
  else call();
  round = {};
  for (const name of [gramophone(), ...NEEDED, ...(PHONE.matches ? [] : BOX)]) {
    if (kept.has(name)) continue;
    const file = send(name, priority);
    file.catch(() => {}); // It is asked for once more when it is needed.
    kept.set(name, file);
  }
}
export async function file(name) {
  const early = kept.get(name), mine = round;
  kept.delete(name);
  if (!early) return send(name);
  try {
    return await early;
  } catch (error) {
    // One goes ahead. If the site is down, or the line, the others need not ask it again.
    if (mine !== round) throw error;
    if (!mine.second) {
      const retry = send(name);
      mine.second = retry.then(() => true, () => false);
      return retry;
    }
    if (!(await mine.second) || mine !== round) throw error;
    return send(name);
  }
}
// The picture that stands there first. A phone has its own, with the drawings and the places that its 3D has.
export const still = (name) => (PHONE.matches ? `assets/ledge/stills/phone-${name}.webp?v=106` : `assets/ledge/still-${name}.webp?v=106`);
PHONE.addEventListener("change", () => {
  // It may turn back while the file is still coming.
  const spare = gramophone(!PHONE.matches), file = kept.get(spare);
  const drop = () => { if (spare !== gramophone() && kept.get(spare) === file) kept.delete(spare); };
  file?.then(drop, drop);
  for (const name of ["cup", "pen", "gramophone", "gramophone-on"]) {
    const picture = document.querySelector(`.ms-ledge img[src*="-${name}.webp"]`), src = still(name);
    if (!picture || picture.getAttribute("src") === src) continue;
    const old = picture.src, next = new Image();
    next.src = src;
    next.decode().then(() => {
      if (picture.src === old && still(name) === src) picture.src = src;
    }).catch(() => {});
  }
});
