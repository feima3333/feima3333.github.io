// Reads a .glb file: the shapes, their colours and the pictures on them, and nothing else (no animation, no compression).
// It stands in for GLTFLoader, which is larger than the models are.
import { BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3 } from "../bookshelf/three.js?v=2";

const KINDS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const Attribute = new PlaneGeometry().attributes.position.constructor; // The trimmed three.js does not name it.

// parts: { position: [numbers, 3], uv: [numbers, 2], … }
export function shape(parts, index) {
  const made = new PlaneGeometry();
  made.deleteAttribute("normal");
  if (!parts.uv) made.deleteAttribute("uv");
  for (const [name, [numbers, width]] of Object.entries(parts)) made.setAttribute(name, new Attribute(numbers, width));
  made.setIndex(Array.from(index));
  return made;
}

// Where the browser can take a picture apart aside, the page is not held up by it. Older Safaris cannot be trusted with the
// clear parts of one, so there it is done the plain way.
const ASIDE = "createImageBitmap" in window && !/^((?!chrome|android).)*safari/i.test(navigator.userAgent);
export async function hand(renderer, map) {
  const image = map.image, bitmap = ASIDE && (await createImageBitmap(image, { premultiplyAlpha: "none", colorSpaceConversion: "none" }).catch(() => null));
  if (bitmap) map.image = bitmap;
  renderer.initTexture(map);
  map.image = image;
  if (bitmap) bitmap.close();
}

// A picture as a texture. Its first row is at v = 0, as in a .glb, unless it is turned over.
export async function paint(source, turned = false) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false;
  if (turned) { map.repeat.set(1, -1); map.offset.set(0, 1); }
  return map;
}

export async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const file = await response.arrayBuffer(), size = new DataView(file).getUint32(12, true);
  const { nodes, meshes, accessors, bufferViews, scenes, materials = [], textures = [], images = [] } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size)));
  const start = 28 + size;

  function numbers(i) {
    const { bufferView, byteOffset = 0, componentType, count, type, normalized } = accessors[i];
    const view = bufferViews[bufferView], Kind = KINDS[componentType], width = WIDTHS[type];
    const from = start + (view.byteOffset || 0) + byteOffset, step = (view.byteStride || 0) / Kind.BYTES_PER_ELEMENT || width;
    const all = new Kind(file, from, step * (count - 1) + width);
    if (step === width && !normalized) return all;
    const most = normalized ? 2 ** (Kind.BYTES_PER_ELEMENT * 8 - (Kind === Int16Array || Kind === Int8Array)) - 1 : 1;
    return Float32Array.from({ length: count * width }, (_, k) => all[Math.floor(k / width) * step + (k % width)] / most);
  }

  const pictures = await Promise.all(images.map(({ bufferView, mimeType }) => {
    const view = bufferViews[bufferView];
    const url = URL.createObjectURL(new Blob([new Uint8Array(file, start + (view.byteOffset || 0), view.byteLength)], { type: mimeType }));
    return paint(url).finally(() => URL.revokeObjectURL(url));
  }));
  // The picture of a material, and whether one sees through it.
  function look(i) {
    const { pbrMetallicRoughness: { baseColorTexture } = {}, alphaMode } = materials[i] || {};
    const texture = baseColorTexture && textures[baseColorTexture.index];
    return { map: texture ? pictures[texture.extensions?.EXT_texture_webp?.source ?? texture.source] : null, transparent: alphaMode === "BLEND" };
  }

  const parts = {}, whole = new Group();
  (function build(list, parent) {
    for (const node of list.map((i) => nodes[i])) {
      const group = new Group();
      group.name = node.name;
      if (node.translation) group.position.fromArray(node.translation);
      if (node.rotation) group.quaternion.copy(new Quaternion(...node.rotation));
      if (node.scale) group.scale.fromArray(node.scale);
      if (node.mesh !== undefined) {
        const { attributes, indices, material } = meshes[node.mesh].primitives[0], form = {};
        form.position = [numbers(attributes.POSITION), 3];
        form.uv = [numbers(attributes.TEXCOORD_0), 2];
        if (attributes.NORMAL !== undefined) form.normal = [numbers(attributes.NORMAL), 3];
        if (attributes.COLOR_0 !== undefined) form.color = [numbers(attributes.COLOR_0), WIDTHS[accessors[attributes.COLOR_0].type]];
        group.add(new Mesh(shape(form, numbers(indices)), new MeshBasicMaterial({ ...look(material), vertexColors: !!form.color })));
      }
      parent.add(group);
      parts[node.name] = group;
      if (node.children) build(node.children, group);
    }
  })(scenes[0].nodes, whole);
  return { whole, parts, maps: pictures };
}

// The firm line round a thing: a slightly larger shape in ink, seen only past the edges. Corners that lie together move
// together, or the line would crack there.
export function outline(mesh, thick, ink) {
  const at = mesh.geometry.attributes.position, index = mesh.geometry.index;
  const key = (i) => [at.getX(i), at.getY(i), at.getZ(i)].map((x) => Math.round(x * 1000)).join();
  const keys = Array.from({ length: at.count }, (_, i) => key(i)), sums = new Map(keys.map((k) => [k, new Vector3()]));
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => index.getX(i + k));
    a.fromBufferAttribute(at, p);
    b.fromBufferAttribute(at, q).sub(a);
    c.fromBufferAttribute(at, r).sub(a);
    b.cross(c); // As long as the face is large, so large faces count for more.
    for (const k of [p, q, r]) sums.get(keys[k]).add(b);
  }
  for (const sum of sums.values()) sum.normalize();
  const out = keys.flatMap((k, i) => { const n = sums.get(k); return [at.getX(i) + n.x * thick, at.getY(i) + n.y * thick, at.getZ(i) + n.z * thick]; });
  mesh.add(new Mesh(shape({ position: [out, 3] }, index.array), ink));
}

// A line drawn with a burin: thin on the side the light comes from (the upper right), swelling away from it. The shape is
// put out in the eye's plane as it is drawn, so the line keeps its weight however the thing turns. nib.width: pixels a unit.
export function burin() {
  const width = { value: 1 };
  const ink = new ShaderMaterial({
    side: BackSide,
    uniforms: { width },
    vertexShader: `attribute vec3 pen;
      uniform float width;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * pen);
        float swell = 0.085 + 0.57 * (1.0 - smoothstep(-0.9, 0.92, dot(n.xy, vec2(0.71, 0.70))));
        at.xy += width * swell * n.xy;
        at.z -= width * 0.27;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `void main() {
        gl_FragColor = vec4(0.0423114, 0.0168074, 0.0069954, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  function line(mesh) {
    const { position: at, normal } = mesh.geometry.attributes, sums = new Map(), one = new Vector3();
    const keys = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)].map((x) => Math.round(x * 1e4)).join());
    keys.forEach((k, i) => {
      if (!sums.has(k)) sums.set(k, new Vector3());
      sums.get(k).add(one.fromBufferAttribute(normal, i));
    });
    for (const sum of sums.values()) sum.normalize();
    mesh.geometry.setAttribute("pen", new Attribute(new Float32Array(keys.flatMap((k) => sums.get(k).toArray())), 3));
    mesh.add(new Mesh(mesh.geometry, ink));
  }
  return { line, width };
}
