// The files of the ledge. They can be sent for before anything is made of them: bring() is cheap enough for the moment
// the roll comes down, and ledge.js then finds them here.
const kept = new Map();
export const PHONE = matchMedia("(max-width: 520px)"); // No box of records there (ledge.css), and the gramophone with its drawings at half the size.
export const NEEDED = ["stone.webp", "wall.webp", "ends.webp", "cup-in.webp", "cup-out.webp", "cup-dish.webp", "cup-spoon.webp", "gramophone-shadow.webp", "crate-labels.webp", "cup.glb", "pen.glb"];
export const gramophone = () => (PHONE.matches ? "gramophone-small.glb" : "gramophone.glb");

async function send(name) {
  const response = await fetch(new URL(`${name}?v=102`, import.meta.url));
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.blob();
}
export function bring() {
  for (const name of [gramophone(), ...NEEDED]) {
    if (kept.has(name)) continue;
    const file = send(name);
    file.catch(() => kept.delete(name)); // It is asked for once more when it is needed.
    kept.set(name, file);
  }
}
export async function file(name) {
  const early = kept.get(name);
  kept.delete(name);
  return (early && (await early.catch(() => null))) || send(name);
}
// The picture that stands there first. A phone has its own, with the drawings and the places that its 3D has.
export const still = (name) => (PHONE.matches ? `assets/ledge/stills/phone-${name}.webp?v=102` : `assets/ledge/still-${name}.webp?v=102`);
