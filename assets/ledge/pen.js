// The pen on the ledge, on the sheet it was drawing on, or alone where there is less room. A click on it takes the nib in
// and lets the button out, and the next one the other way round. ledge.js draws it and says when.
import { CanvasTexture, Group } from "../bookshelf/three.js?v=2";
import { burin } from "./glb.js?v=100";

const SIZE = 0.66, MIDDLE = 30; // Units to a millimetre: a little larger than life beside the cup. And how far the middle of the pen is from that of the sheet.
const TRAVEL = 9, SHUT = 8.6; // Millimetres: how far the nib and the button go, and when the nose closes behind the nib.
// The way of the button in thousandths of a second. It is pressed past the click both times, and springs back.
const PRESS = 110, BACK = 170, PAST = 1.6;
// Units, from the middle of the sheet or of the pen: how far they reach to either side, and the air they need.
export const ROOM = { sheet: 73, pen: 46, air: 12 };

export async function createPen({ got, drawn, over, calm, rest, wake }) {
  const group = new Group(), { pen, body, nib, button, shutter, note, penShade, noteShade } = got.pen.parts, line = burin();
  group.add(got.pen.whole);
  group.scale.setScalar(SIZE);
  // Its colours are in its corners. A white picture lets it be drawn by the program of the gramophone, so that the
  // graphics card has none to make for the pen alone.
  const white = document.createElement("canvas");
  white.width = white.height = 1;
  const pencil = white.getContext("2d");
  pencil.fillStyle = "#fff";
  pencil.fillRect(0, 0, 1, 1);
  const plain = new CanvasTexture(white), paint = drawn(plain, { vertexColors: true });
  got.pen.maps.push(plain); // It goes to the graphics card with the others, before the first drawing.
  for (const part of [body, nib, button, shutter]) {
    const mesh = part.children[0];
    mesh.material = paint;
    line.line(mesh);
    await rest();
  }
  for (const [part, order] of [[noteShade, 1], [penShade, 2]]) {
    const mesh = part.children[0];
    mesh.material = drawn(mesh.material.map, over);
    mesh.renderOrder = order;
  }
  note.children[0].material = drawn(note.children[0].material.map);

  const root = document.createElement("button");
  root.type = "button";
  root.className = "ms-pen";
  root.setAttribute("aria-label", "Fountain pen");

  // from, to: how far the nib is in, 0 or 1.
  let inside = 0, from = 0, start = 0, moving = false;
  function click() {
    from = inside;
    inside = 1 - inside;
    start = performance.now();
    moving = true;
    root.setAttribute("aria-pressed", String(!inside));
    wake();
  }
  root.setAttribute("aria-pressed", "true");
  root.addEventListener("click", click);

  function step(now) {
    const drawing = moving; // Also the frame in which it comes to rest.
    let at = inside * TRAVEL, push = at;
    if (moving) {
      const t = calm.matches ? Infinity : Math.max(0, now - start), low = -PAST;
      if (t < PRESS) {
        const k = t / PRESS;
        push = from * TRAVEL + (low - from * TRAVEL) * k * k;
      } else if (t < PRESS + BACK) {
        const k = 1 - (t - PRESS) / BACK;
        push = at + (low - at) * k ** 3;
      } else moving = false;
      at = push; // The nib goes with the button.
    }
    button.position.x = push - TRAVEL;
    nib.position.x = at;
    nib.visible = at < SHUT;
    shutter.visible = !nib.visible;
    return drawing;
  }
  step(0);

  return {
    group, root, step, line,
    // sheet: whether there is room for it. size: 1, or less where the pen itself has to be smaller.
    fit(sheet, size, scale) {
      note.visible = noteShade.visible = sheet;
      group.scale.setScalar(SIZE * size);
      group.position.x = sheet ? 0 : -MIDDLE * size;
      line.width.value = scale * size * 0.55;
    },
    // Where the button of the page lies. spot() turns a place on the ledge into one on the page.
    touch(spot) {
      const ends = [[-7, 0, 0], [140, 0, 0]].map((at) => spot(pen, ...at)), xs = ends.map(([x]) => x), ys = ends.map(([, y]) => y);
      const left = Math.min(...xs) - 4, high = Math.max(40, Math.max(...ys) - Math.min(...ys) + 16), middle = (Math.min(...ys) + Math.max(...ys)) / 2;
      root.style.cssText = `left: ${left}px; top: ${middle - high / 2}px; width: ${Math.max(...xs) + 4 - left}px; height: ${high}px`;
    },
  };
}
