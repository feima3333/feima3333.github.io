// The gramophone in walnut and brass, for the manuscript only. The engraving stays as it is: this puts
// colour under its lines, and gramophone-colour.css shows it inside #manuscript and nowhere else.
const NS = "http://www.w3.org/2000/svg";
const PARTS = 87; // elements in the engraving; the numbers below count them in order
const FILLS = {
  bell: [73], ring: [12, 70, 81], arm: [64, 66], cup: [56], plate: [40, 42], top: [14, 18, 22, 31, 35],
};
const LINES = { brass: [3, 5, 10, 62], walnut: [7], shine: [8] };
// The five boxes of the base, from the plinth up: the edge that runs left, front, right, and its height.
const BOXES = [
  [14, [-76.5, 33.5], [-26.3, 76.9], [76.5, 55.7], 6.9],
  [18, [-71.7, 30.5], [-24.7, 71.3], [71.7, 51.4], 3.7],
  [22, [-65.8, -1.2], [-22.7, 36.1], [65.8, 17.9], 32.6],
  [31, [-69.5, -4.9], [-23.9, 34.6], [69.5, 15.3], 3.2],
  [35, [-74.3, -10.8], [-25.6, 31.4], [74.3, 10.8], 5.2],
];
const BRASS = ["#4a2a0c", "#8f5f20", "#d9a94e", "#fbe7ab", "#c08a35", "#6d4313"];
const url = (name) => `url(#gramophone-${name})`;
const chance = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function group(html, more = "") {
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "g-paint");
  g.innerHTML = more ? `<g ${more}>${html}</g>` : html;
  return g;
}

// Gradients and grain, once for the whole page: every copy of the gramophone uses these.
function paints(horn) {
  const blend = (name, [x1, y1, x2, y2], stops) =>
    `<linearGradient id="gramophone-${name}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join("")}</linearGradient>`;
  const rnd = chance(5), [deep, dark, gold, light, warm, brown] = BRASS;
  let grain = "";
  for (let y = 0; y < 30; y += 0.75 + rnd() * 0.9) {
    const d = (rnd() - 0.5) * 1.6, wide = 0.2 + rnd() * 0.5, pale = rnd() > 0.72, strong = (pale ? 0.3 : 0.5) * (0.5 + rnd() * 0.7);
    const [a, b, c] = [y, y + d, y - d].map((v) => v.toFixed(2));
    grain += `<path d="M0 ${a}C25 ${b} 45 ${b} 60 ${a}S100 ${c} 120 ${a}" fill="none" stroke="${pale ? "#b9793f" : "#2a1206"}" stroke-width="${wide.toFixed(2)}" opacity="${strong.toFixed(2)}"/>`;
  }
  const wood = (name, lie) => `<pattern id="gramophone-${name}" width="120" height="30" patternUnits="userSpaceOnUse" patternTransform="${lie}">${grain}</pattern>`;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "gramophone-paints");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<defs>${wood("grain-right", "skewY(-11.65)")}${wood("grain-left", "skewY(40.9) scale(.6 1)")}${wood("grain-top", "skewY(-11.65) scale(1 1.3)")}
    ${blend("top", [-60, -20, 60, 20], [[0.5, "#8a5229"], [1, "#6b3a1a"]])}
    ${blend("left", [-70, 0, -25, 50], [[0, "#4a2510"], [1, "#33180a"]])}
    ${blend("right", [-20, 50, 70, 30], [[0, "#7c4722"], [1, "#5c3016"]])}
    ${blend("tube", [-31, -92, -8, -76], [[0, brown], [0.16, dark], [0.36, light], [0.52, gold], [0.75, dark], [1, deep]])}
    ${blend("ring", [-34, 0, -16, 0], [[0, brown], [0.25, gold], [0.4, light], [0.6, gold], [1, deep]])}
    ${blend("arm", [0, -1, 0, 10], [[0, light], [0.4, gold], [1, dark]])}
    ${blend("plate", [-42, 0, 43, 0], [[0, deep], [0.25, gold], [0.38, light], [0.55, gold], [1, deep]])}
    ${blend("cup", [37, 0, 47, 0], [[0, dark], [0.35, light], [1, deep]])}
    <radialGradient id="gramophone-bell" gradientUnits="userSpaceOnUse" cx="46" cy="-115" r="68" fx="12" fy="-113">${[[0, "#2e1705"], [0.13, deep], [0.38, dark], [0.64, gold], [0.84, light], [0.93, gold], [1, warm]].map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join("")}</radialGradient>
    <filter id="gramophone-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
    <clipPath id="gramophone-horn"><path d="${horn}"/></clipPath></defs>`;
  return svg;
}

// Puts the colour into the drawing and returns what it is painted with, to be placed in #manuscript.
// Returns null, and leaves the drawing alone, if it is not the one this was made for.
export function gild(svg) {
  const all = [svg, ...svg.querySelectorAll("*")]; // The count starts with the drawing itself.
  if (all.length !== PARTS) return null;
  for (const [name, list] of Object.entries(FILLS)) for (const i of list) all[i].classList.add("p-fill", `p-${name}`);
  for (const [name, list] of Object.entries(LINES)) for (const i of list) all[i].classList.add(`p-${name}`);

  const extra = {
    // The panel is sunk, and the lid throws a shadow on the box.
    22: `<path d="M-15.1 61.8l73.3-15.1 0-22.5-73.3 15.1z" fill="#3d1c0b" opacity=".35"/><path d="M-65.8 -1.2L-22.7 36.1L65.8 17.9V24L-22.7 42.3L-65.8 5z" fill="#1d0c03" opacity=".35"/>`,
    35: `<path d="M-74.3 -10.8L-25.6 31.4L74.3 10.8L25.6 -31.4z" fill="${url("grain-top")}"/><ellipse cx="4" cy="6" rx="46" ry="19" fill="#1d0c03" opacity=".38" filter="${url("soft")}"/><path d="M-73 -10.9L-25.6 30.2L73 10" fill="none" stroke="#e0a468" opacity=".7"/>`,
  };
  for (const [i, left, front, right, tall] of BOXES) {
    const face = (side, a, b) => ["", "grain-"].map((kind) => `<path d="M${a}L${b}v${tall}L${a[0]} ${a[1] + tall}z" fill="${url(kind + side)}"/>`).join("");
    all[i].after(group(face("left", left, front) + face("right", front, right) + (extra[i] || "")));
  }

  // The bell: light and dark run out from the throat, with two highlights near the rim.
  const rnd = chance(977), X = 6, Y = -113, FAR = 100;
  let rays = "";
  for (let k = 0; k < 26; k++) {
    const a = -1.75 + k * 0.135, b = a + 0.05 + rnd() * 0.04, at = (t) => `${(X + FAR * Math.cos(t)).toFixed(1)} ${(Y + FAR * Math.sin(t)).toFixed(1)}`;
    rays += `<path d="M${X} ${Y}L${at(a)}L${at(b)}z" fill="${k % 2 ? "#fff3c4" : "#5a3208"}" opacity="${(0.34 * (0.6 + rnd() * 0.6)).toFixed(2)}"/>`;
  }
  const bell = `<g filter="${url("soft")}">${rays}<ellipse cx="66" cy="-142" rx="13" ry="5" transform="rotate(-38 66 -142)" fill="#fffbe6" opacity=".75"/><ellipse cx="30" cy="-166" rx="9" ry="3.6" transform="rotate(-20 30 -166)" fill="#fffbe6" opacity=".6"/><path d="M30 -56Q62 -52 82 -86" fill="none" stroke="#4a2606" stroke-width="9" opacity=".35"/></g>
    <path d="M4 -132L-14 -124L-40 -80V-50H-16L-14 -72L-2 -88L2 -95L-3 -104L-4 -115L-3 -123L0 -130z" fill="${url("tube")}"/>`;
  all[73].after(group(bell, `clip-path="${url("horn")}"`));
  return paints(all[73].getAttribute("d"));
}

// Paints each piece of colour once and puts the picture in its place. As they are, the grain, the blur and the gradients
// each need a program of their own on the graphics card, and the browser stops for half a second to make them.
// They are painted here by the processor, as fine as the screen. If anything fails, the drawing stays as it is.
export async function flatten(svg, paints, width) {
  const defs = paints.querySelector("defs").outerHTML, grain = (width / svg.viewBox.baseVal.width) * Math.min(3, Math.ceil(devicePixelRatio || 1)) * 1.5;
  const probe = document.createElementNS(NS, "svg");
  probe.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
  document.body.append(probe);
  const fills = [...svg.querySelectorAll(".p-fill")].map((part) => {
    const kind = [...part.classList].find((name) => name.startsWith("p-") && name !== "p-fill").slice(2);
    const copy = part.cloneNode();
    for (const name of ["class", "style", "id"]) copy.removeAttribute(name);
    copy.setAttribute("fill", url(kind));
    copy.setAttribute("stroke", "none");
    return { html: copy.outerHTML, place: (picture) => part.before(picture) };
  });
  const groups = [...svg.querySelectorAll(".g-paint")].map((part) => ({ html: part.innerHTML, clip: part.querySelector("[clip-path]") && svg.querySelector(".p-bell"), place: (picture) => part.replaceWith(picture) }));
  try {
    const pictures = await Promise.all([...fills, ...groups].map(async ({ html, clip }) => {
      probe.innerHTML = clip ? clip.cloneNode().outerHTML : html;
      const box = probe.getBBox(), edge = 2; // Room for what is soft at its edge.
      const x = Math.floor(box.x - edge), y = Math.floor(box.y - edge), w = Math.ceil(box.width + 2 * edge) + 1, h = Math.ceil(box.height + 2 * edge) + 1;
      const image = new Image(), canvas = document.createElement("canvas");
      canvas.width = Math.round(w * grain); canvas.height = Math.round(h * grain);
      image.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="${NS}" width="${canvas.width}" height="${canvas.height}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="none">${defs}${html}</svg>`);
      await image.decode();
      canvas.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0);
      const blob = await new Promise((done) => canvas.toBlob(done));
      const picture = document.createElementNS(NS, "image");
      for (const [name, value] of Object.entries({ x, y, width: w, height: h, preserveAspectRatio: "none", class: "g-paint", href: URL.createObjectURL(blob) })) picture.setAttribute(name, value);
      const loaded = new Image();
      loaded.src = picture.getAttribute("href");
      await loaded.decode();
      return picture;
    }));
    [...fills, ...groups].forEach(({ place }, i) => place(pictures[i]));
    svg.classList.add("is-flat");
    return true;
  } catch (error) {
    console.info("The gramophone stays a drawing.", error);
    return false;
  } finally {
    probe.remove();
  }
}
