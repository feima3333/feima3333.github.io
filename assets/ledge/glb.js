// Reads a .glb file: the shapes, their colours and the pictures on them, and nothing else (no animation, no compression).
// It stands in for GLTFLoader, which is larger than the models are.
import { BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderTarget } from "../bookshelf/three.js?v=2";
import { file as fetched } from "./files.js?v=109";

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
// wanted() is asked again just before, as taking it apart needs a while.
export async function hand(renderer, map, wanted, rest) {
  const { file } = map, bitmap = file && (await createImageBitmap(file, { premultiplyAlpha: "none", colorSpaceConversion: "none" }).catch(() => null));
  if (file && !bitmap) {
    let image;
    try {
      image = await unpack(file);
    } catch (error) {
      map.badFile?.(file);
      throw error;
    }
    if (!wanted()) return false;
    map.image = image;
    map.file = null;
  }
  try {
    if (!wanted()) return false;
    if (bitmap) map.image = bitmap;
    const { width, height } = map.image, rows = Math.floor(1024 * 1024 / width);
    if (!rest || height <= rows || Math.max(width, height) > renderer.capabilities.maxTextureSize) {
      renderer.initTexture(map);
      return true;
    }

    // Let three.js reserve all the levels in the usual colours, but fill the first one a strip at a time.
    map.source.dataReady = map.mipmapsAutoUpdate = false;
    renderer.initTexture(map);
    map.source.dataReady = map.mipmapsAutoUpdate = true;
    const gl = renderer.getContext(), { state } = renderer, { __webglTexture } = renderer.properties.get(map);
    for (let y = 0; y < height; y += rows) {
      if (y) await rest();
      if (!wanted()) return false;
      state.bindTexture(gl.TEXTURE_2D, __webglTexture);
      // Another picture may have gone over since the last strip.
      state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, map.flipY);
      state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, map.premultiplyAlpha);
      state.pixelStorei(gl.UNPACK_ALIGNMENT, map.unpackAlignment);
      state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, Math.min(rows, height - y), gl.RGBA, gl.UNSIGNED_BYTE, map.image);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      if (y + rows >= height) gl.generateMipmap(gl.TEXTURE_2D);
      state.unbindTexture();
      gl.flush(); // Otherwise the driver can still take them all at once.
    }
    return true;
  } finally {
    if (bitmap && map.image === bitmap) map.image = null;
    bitmap?.close();
  }
}

// Handed over as a file, a picture is taken apart aside; an <img> would be done on the spot.
async function unpack(source) {
  const image = new Image(), url = URL.createObjectURL(source);
  image.src = url;
  try { await image.decode(); }
  finally { URL.revokeObjectURL(url); }
  return image;
}
async function fill(map, source) {
  if (!ASIDE) map.image = await unpack(source instanceof Blob ? source : await fetched(source));
  else if (source instanceof Blob) map.file = source;
  else map.file = await fetched(source);
  map.needsUpdate = true;
  return map;
}

// source: a file, or the name of one. A picture as a texture. Its first row is at v = 0, as in a .glb, unless it is turned over.
export const paint = (source, turned) => fill(cover(turned), source);
// One that is only fetched when map.fetch() is called.
export function later(source, turned, download) {
  const map = cover(turned), job = {};
  const address = new URL(source, import.meta.url);
  address.search = new URL(import.meta.url).search;
  map.fetch = () => download(job, async (url) => {
    const file = await fetched(url === address.href ? source : url);
    if (!file.size || (file.type && file.type !== "application/octet-stream" && !file.type.startsWith("image/"))) throw new Error(`No picture for ${source}`);
    return fill(map, file);
  }, address.href);
  // A picture held as a file is only decoded when it goes to the card.
  map.badFile = (file) => {
    if (map.file !== file) return;
    map.file = job.work = null;
    job.missed = (job.missed || 0) + 1;
  };
  return map;
}
function cover(turned = false) {
  const map = new CanvasTexture(null);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false;
  if (turned) { map.repeat.set(1, -1); map.offset.set(0, 1); }
  return map;
}

export async function read(name) {
  const file = await (await fetched(name)).arrayBuffer(), size = new DataView(file).getUint32(12, true);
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
    return paint(new Blob([new Uint8Array(file, start + (view.byteOffset || 0), view.byteLength)], { type: mimeType }));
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
        if (attributes.TEXCOORD_0 !== undefined) form.uv = [numbers(attributes.TEXCOORD_0), 2];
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

// Fine drawing flickers while it turns, where a line is thinner than a pixel. This draws a part of the view twice as large
// aside and puts it down at half the size, so that every pixel is the mean of four.
export function fine(renderer, samples = 4) {
  const target = new WebGLRenderTarget(1, 1, { samples, resolveDepthBuffer: false });
  target.texture.colorSpace = SRGBColorSpace;
  target.texture.internalFormat = "RGBA8"; // As they are, for all its parts.
  target.isXRRenderTarget = true; // It holds the same colours as the page's own canvas, and is drawn by the same programs.
  const eye = new PerspectiveCamera(), sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { drawn: { value: target.texture } },
    transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D drawn; varying vec2 at; void main() { gl_FragColor = texture2D(drawn, at); }",
  }));
  sheet.frustumCulled = false;
  const gl = renderer.getContext();
  let fresh = true, poor = false; // The graphics card had no room for it.
  function whole() {
    const { __webglFramebuffer, __webglMultisampledFramebuffer } = renderer.properties.get(target);
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const good = [__webglFramebuffer, __webglMultisampledFramebuffer].every((one) => {
      if (!one) return true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, one);
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    return good;
  }
  function size(w, h) {
    if (target.width !== 2 * w || target.height !== 2 * h) { target.setSize(2 * w, 2 * h); fresh = true; }
  }
  function check() {
    if (fresh && !poor && !whole()) {
      poor = true;
      renderer.setRenderTarget(null);
      target.dispose();
    }
    fresh = false;
    return !poor;
  }
  return {
    sheet,
    // Both ahead of the first draw, which would wait for them: the buffers, and once the card has had time, the check.
    reserve(w, h) {
      if (poor) return;
      size(w, h);
      renderer.initRenderTarget(target);
    },
    check,
    // part: left, top, width and height, in pixels of the canvas, which has a size of [wide, high] before its sharpness.
    // False where it cannot: then it has to be drawn the plain way.
    draw(scene, camera, [left, top, w, h], [wide, high]) {
      if (poor) return false;
      const { view } = camera, sharp = renderer.getPixelRatio(), k = 1 / sharp, W = Math.round(wide * sharp), H = Math.round(high * sharp);
      size(w, h);
      eye.copy(camera);
      eye.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX + (left / W) * wide, view.offsetY + (top / H) * high, (w / W) * wide, (h / H) * high);
      renderer.setRenderTarget(target);
      if (!check()) return false;
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      renderer.setViewport(left * k, (H - top - h) * k, w * k, h * k);
      renderer.render(sheet, eye);
      renderer.setViewport(0, 0, wide, high);
      return true;
    },
    leave() { target.dispose(); fresh = true; },
  };
}
