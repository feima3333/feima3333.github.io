// The files of the ledge. They can be sent for before anything is made of them: bring() is cheap enough for the moment
// the roll comes down, and ledge.js then finds them here.
const kept = new Map();
let round = {};
export const PHONE = matchMedia("(max-width: 520px)"); // No box of records there (ledge.css), and the gramophone with its drawings at half the size.
export const NEEDED = ["stone.webp", "wall.webp", "ends.webp", "cup-in.webp", "cup-out.webp", "cup-dish.webp", "cup-spoon.webp", "gramophone-shadow.webp", "crate-labels.webp", "cup.glb", "pen.glb"];
export const BOX = ["crate-wood.webp", "crate-sleeves.webp", "crate-shadow.webp"];
export const gramophone = (phone = PHONE.matches) => (phone ? "gramophone-small.glb" : "gramophone.glb");

// An error page can have the same cache lifetime as a good file. Bypass it once on demand.
const missed = new Set();
async function send(name, priority) {
  const url = new URL(name.includes("?") ? name : `${name}?v=109`, import.meta.url);
  const response = await fetch(url, missed.delete(name) ? { cache: "reload" } : { priority });
  if (!response.ok) {
    if (priority && !/\bno-store\b/i.test(response.headers.get("Cache-Control"))) missed.add(name);
    throw new Error(`${name}: ${response.status}`);
  }
  return response.blob();
}
// What makes them: asked for in one go, not one after another.
let called = false;
const THREE = "../bookshelf/three.js?v=2";
const SCRIPTS = ["ledge.js?v=109", "glb.js?v=109", "crate.js?v=109", "pen.js?v=109", THREE];
function call() {
  if (called) return;
  called = true;
  for (const name of SCRIPTS)
    document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: new URL(name, import.meta.url).href }));
}
// With a mouse they are sent for on the homepage, long before anything runs: the scripts go to the browser's cache only,
// where a preloaded module would be read at once.
const stored = [...SCRIPTS, "wash.js?v=109"];
// What the pointer on the seal asks for. It goes ahead of all these.
const SLEEVES = "../sleeves/sleeves.js?v=109";
const SOON = ["../bookshelf/bookshelf.js?v=109", SLEEVES];
export const soon = () => Promise.allSettled(SOON.map((name) => send(name, "low")));
function store(priority) {
  for (const name of stored) send(name, priority).catch(() => {});
}
// The record sleeves can import three.js first, even before a press. Never hold up the roll for a retry.
export function retryScripts(sleevesOnly = false) {
  for (const name of sleevesOnly ? [SLEEVES, THREE] : [...SOON, ...stored]) if (missed.has(name)) send(name).catch(() => {});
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
export const still = (name) => (PHONE.matches ? `assets/ledge/stills/phone-${name}.webp?v=109` : `assets/ledge/still-${name}.webp?v=109`);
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
