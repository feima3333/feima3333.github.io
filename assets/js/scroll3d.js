// A vellum scroll that is really rolled: the sheet is one strip wound on two rods.
// Text stays in HTML; the strip and the text read the same offset in the same frame.
import * as THREE from "./vendor/three.js?v=0.187.0";

const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const mix = (a, b, k) => a + (b - a) * k;

export const HIT = 0.94; // the clash in unseal.mp3 lands here
export const END = 3.0;

const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=mod(i,per),b=mod(i+1.,per);
  return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y);}
float fbm(vec2 p,float per){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p,per);p*=2.;per*=2.;a*=.5;}return s;}`;

// Bake one tileable skin texture on the GPU: rgb = colour, a = height.
function bakeSkin(renderer, size) {
  const target = new THREE.WebGLRenderTarget(size, size, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
  });
  target.texture.anisotropy = 8;
  const material = new THREE.ShaderMaterial({
    vertexShader: "varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `varying vec2 q;${NOISE}
      void main(){
        float cloud=fbm(q*4.,4.);
        float wrinkle=1.-abs(2.*fbm(q*5.+cloud*.0+17.,5.)-1.);
        wrinkle=pow(wrinkle,7.);
        float fibre=vn(q*vec2(70.,420.),420.)*.5+vn(q*vec2(380.,90.)+9.,380.)*.5;
        float pore=pow(vn(q*260.+3.,260.),9.);
        float grain=fbm(q*48.+5.,48.);
        float h=.42*cloud+.22*wrinkle+.10*fibre+.20*grain-.10*pore;
        float tone=.80+.30*(cloud-.5)+.10*(grain-.5)+.05*(fibre-.5)-.07*wrinkle-.10*pore;
        gl_FragColor=vec4(vec3(tone),h);
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return target.texture;
}

function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x120d09);
  const strip = (w, h, x, y, z, color, power) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  strip(1.1, 7, -4, 1, 3, 0xffe2b8, 9);
  strip(0.7, 6, 3.6, 0, 3.4, 0xffc890, 5);
  strip(5, 1, 0, 5, 1, 0xffe7c6, 5);
  strip(0.35, 5, 1, -1, 5, 0xffe9d6, 4);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  return env;
}

// ── swords ────────────────────────────────────────────────────────────────
function bladeGeometry() {
  // Eight-sided section: bright edges, a ridge, and a sunken fuller.
  const L = 1.18, rows = 40, pos = [];
  const ring = (k) => {
    const y = k * L;
    const tip = k > 0.86 ? Math.sqrt(1 - ((k - 0.86) / 0.14) ** 1.5) : 1;
    const w = mix(0.052, 0.036, k) * tip, d = mix(0.013, 0.008, k) * Math.max(tip, 0.02);
    const groove = k < 0.72 ? smooth(ramp(0.72 - k, 0, 0.1)) : 0;
    const fw = w * 0.3, fd = d * (1 - 0.62 * groove);
    return [[w, 0], [fw * 1.25, d], [fw * 0.8, fd], [-fw * 0.8, fd], [-fw * 1.25, d], [-w, 0], [-fw * 1.25, -d], [-fw * 0.8, -fd], [fw * 0.8, -fd], [fw * 1.25, -d]]
      .map(([x, z]) => [x, y, z]);
  };
  for (let i = 0; i < rows; i++) {
    const a = ring(i / rows), b = ring((i + 1) / rows);
    for (let j = 0; j < a.length; j++) {
      const n = (j + 1) % a.length;
      pos.push(...a[j], ...b[j], ...a[n], ...a[n], ...b[j], ...b[n]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function sweep(points, radius, flat, sides = 14, steps = 40) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, steps, 1, sides, false);
  const p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, c);
    const r = radius(i / steps);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r * flat);
    }
  }
  g.computeVertexNormals();
  return g;
}

function makeSword(mats) {
  const s = new THREE.Group();
  const add = (g, m, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    s.add(mesh);
    return mesh;
  };
  add(bladeGeometry(), mats.steel);
  for (const z of [-1, 1]) {
    // gilt line down the fuller, both faces
    const line = new THREE.PlaneGeometry(0.0032, 0.78);
    if (z < 0) line.rotateY(PI);
    add(line, mats.gold, 0, 0.42, z * 0.0062).castShadow = false;
  }
  for (const q of [-1, 1])
    add(sweep([[0, 0, 0], [q * 0.08, 0.004, 0], [q * 0.165, -0.022, 0], [q * 0.222, -0.088, 0]], (k) => mix(0.028, 0.006, k ** 0.8), 0.75), mats.brass);
  add(new THREE.SphereGeometry(0.036, 24, 16).scale(1.15, 1, 0.8), mats.brass);
  for (const z of [-1, 1]) {
    const rays = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.0052, i % 2 ? 0.026 : 0.036, 4), mats.gold);
      const a = (i / 12) * PI * 2;
      ray.position.set(Math.sin(a) * 0.031, Math.cos(a) * 0.031, 0);
      ray.rotation.z = -a;
      rays.add(ray);
    }
    rays.position.z = z * 0.026;
    s.add(rays);
    add(new THREE.IcosahedronGeometry(0.0185, 1).scale(1, 1, 0.62), mats.garnet, 0, 0, z * 0.027);
  }
  const grip = new THREE.CylinderGeometry(0.0195, 0.0225, 0.25, 40, 90);
  const p = grip.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const w = Math.sin(a + y * 95), k = 1 + 0.11 * (Math.abs(w) ** 0.6) - 0.05;
    p.setXYZ(i, x * k, y, z * k);
  }
  grip.computeVertexNormals();
  add(grip, mats.leather, 0, -0.16, 0);
  for (const y of [-0.036, -0.286]) add(new THREE.TorusGeometry(0.0235, 0.0055, 10, 32).rotateX(PI / 2), mats.gold, 0, y, 0);
  add(new THREE.IcosahedronGeometry(0.042, 0).scale(1, 1.12, 1), mats.brass, 0, -0.325, 0);
  add(new THREE.ConeGeometry(0.012, 0.03, 8).rotateX(PI), mats.gold, 0, -0.378, 0);
  return s;
}

// ── wax seal, pre-cut into shards ─────────────────────────────────────────
function sealHeight(x, y) {
  const r = Math.hypot(x, y);
  let h = 0.03 + 0.012 * smooth(ramp(r, 0.72, 0.84)) * (1 - smooth(ramp(r, 0.9, 1.0)));
  h -= 0.03 * smooth(ramp(r, 0.93, 1.0));
  // The site's own mark, an asterism, pressed into the wax.
  for (const [cx, cy] of [[0, 0.27], [-0.29, -0.2], [0.29, -0.2]]) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    const a = Math.atan2(dx, dy), k = PI / 3, m = Math.abs(((a % k) + k * 1.5) % k - k / 2);
    const across = d * Math.sin(m), width = 0.018 + 0.09 * d;
    h -= 0.013 * (1 - smooth(ramp(across, width * 0.6, width * 1.15))) * (1 - smooth(ramp(d, 0.2, 0.235)));
  }
  h += 0.005 * Math.exp(-(((r - 0.63) / 0.018) ** 2));
  return h;
}

function makeSeal(material, R) {
  const cuts = [0.15, 1.35, 2.5, 3.75, 5.1, 0.15 + PI * 2], shards = [];
  const wobble = (a) => 1 + 0.045 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7) + 0.018 * Math.sin(a * 13 + 2);
  const jag = (i, k) => 0.1 * Math.sin(k * 19 + i * 5) * k * (1 - k) * 4;
  for (let i = 0; i < 5; i++) {
    const nr = 64, na = 64, pos = [], idx = [];
    for (let r = 0; r <= nr + 1; r++)
      for (let a = -1; a <= na + 1; a++) {
        const k = Math.min(r, nr) / nr, f = clamp(a / na);
        const from = cuts[i] + jag(i, k), to = cuts[i + 1] + jag((i + 1) % 5, k);
        const ang = mix(from, to, f), x = Math.cos(ang) * k, y = Math.sin(ang) * k;
        const skirt = r > nr || a < 0 || a > na;
        pos.push(x * wobble(ang) * R, y * wobble(ang) * R, (skirt ? -0.012 : sealHeight(x, y)) * R * 5.2);
      }
    const w = na + 3;
    for (let r = 0; r <= nr; r++)
      for (let a = 0; a < w - 1; a++) {
        const p = r * w + a;
        idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    const mid = (cuts[i] + cuts[i + 1]) / 2;
    mesh.userData = { x: Math.cos(mid), y: Math.sin(mid), spin: [2 + i, 3.4 - i * 1.7, i - 2] };
    shards.push(mesh);
  }
  return shards;
}

// ── main ──────────────────────────────────────────────────────────────────
export function createScroll({ canvas, onFrame }) {
  // Ask for the context here so that a missing or software-only GPU fails quietly.
  const context = canvas.getContext("webgl2", {
    alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true,
    preserveDrawingBuffer: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true,
  });
  if (!context) throw new Error("WebGL 2 unavailable");
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0807);
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  const DIST = 1 / Math.tan((14 * PI) / 180); // z = 0 shows exactly two units of height
  camera.position.z = DIST;

  const skin = bakeSkin(renderer, 1024);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.75);
  key.position.set(-1.9, 2.5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0022;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const candle = new THREE.PointLight(0xffb272, 0.55, 0, 1.7);
  candle.position.set(0.5, 0.5, 1.1);
  const flash = new THREE.PointLight(0xffb060, 0, 0, 1.6);
  scene.add(candle, flash);

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {
    steel: std({ color: 0xd3d8df, metalness: 1, roughness: 0.2, envMapIntensity: 2.1 }),
    gold: std({ color: 0xe6b25a, metalness: 1, roughness: 0.28, envMapIntensity: 2 }),
    brass: std({ color: 0xa97a35, metalness: 1, roughness: 0.36, envMapIntensity: 2 }),
    leather: std({ color: 0x5a1c1c, roughness: 0.55 }),
    garnet: new THREE.MeshPhysicalMaterial({ color: 0xa00718, roughness: 0.06, clearcoat: 1, emissive: 0x52000a, flatShading: true, envMapIntensity: 2.4 }),
    wax: new THREE.MeshPhysicalMaterial({ color: 0x8d1713, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35 }),
    ribbon: std({ color: 0x74130f, roughness: 0.6, side: THREE.DoubleSide }),
    wood: std({ color: 0x4a2814, roughness: 0.42, envMapIntensity: 1.3 }),
  };

  // desk
  const deskMap = skin.clone();
  deskMap.repeat.set(1.1, 9);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), std({ color: 0x7a3f26, roughness: 0.62, map: deskMap, bumpMap: deskMap, bumpScale: 2, envMapIntensity: 0.5 }));
  desk.position.z = -0.03;
  desk.receiveShadow = true;
  scene.add(desk);

  // sheet
  const FLAT = 48, COIL = 220, COLS = FLAT + 1 + 2 * COIL;
  const rig = new THREE.Group();
  scene.add(rig);
  const sheetGeo = new THREE.BufferGeometry();
  const P = new Float32Array(COLS * 6), N = new Float32Array(COLS * 6), T = new Float32Array(COLS * 4), A = new Float32Array(COLS * 2);
  sheetGeo.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  sheetGeo.setAttribute("normal", new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage));
  sheetGeo.setAttribute("uv", new THREE.BufferAttribute(T, 2).setUsage(THREE.DynamicDrawUsage));
  sheetGeo.setAttribute("shade", new THREE.BufferAttribute(A, 1).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let i = 0; i < COLS - 1; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  sheetGeo.setIndex(index);
  const half = { value: 0.78 };
  const sheetMat = std({ color: 0xffffff, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  sheetMat.onBeforeCompile = (sh) => {
    sh.uniforms.skin = { value: skin };
    sh.uniforms.halfC = half;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float shade;varying float vShade;varying vec2 vS;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade=shade;vS=uv;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D skin;uniform float halfC;varying float vShade;varying vec2 vS;float gBurn;
        vec2 skinUv(vec2 p){return p*vec2(.62,.62)+vec2(.13,.41);}`)
      .replace("#include <map_fragment>", `
        float side=sign(vS.y);
        float n1=texture2D(skin,vec2(vS.x*.11,.21+side*.17)).a,n2=texture2D(skin,vec2(vS.x*.53,.63+side*.09)).a,n3=texture2D(skin,vec2(vS.x*2.7,.4+side*.23)).a;
        float d=halfC-abs(vS.y)-(.012+n1*.085+n2*.045+n3*.022-.045);
        if(d<0.)discard;
        vec4 t=texture2D(skin,skinUv(vS));
        float stain=texture2D(skin,vS*.13+.37).a;
        gBurn=smoothstep(0.,.17,d+(stain-.35)*.12);
        vec3 col=mix(vec3(.60,.37,.165),vec3(.875,.735,.515),gBurn);
        col*=mix(.80,1.10,smoothstep(.2,.55,stain));
        col*=t.r*1.22;
        col=mix(col*vec3(.50,.36,.26),col,smoothstep(.0,.020,d));
        col=mix(col*1.9,col,smoothstep(.0,.006,d));
        if(!gl_FrontFacing)col*=vec3(.93,.885,.82);
        diffuseColor.rgb=col*mix(.18,1.,vShade);`)
      .replace("#include <normal_fragment_maps>", `{
        vec2 e=vec2(.0035,0.),q=skinUv(vS);
        float h0=texture2D(skin,q).a;
        vec2 g=vec2(texture2D(skin,q+e.xy).a-h0,texture2D(skin,q+e.yx).a-h0)/e.x*.034;
        vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition);vec2 ux=dFdx(vS),uy=dFdy(vS);
        vec3 r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);
        vec2 slope=vec2(dot(g,ux),dot(g,uy));
        normal=normalize(abs(det)*normal+sign(det)*(slope.x*r1+slope.y*r2)*.19);
      }`);
  };
  const sheet = new THREE.Mesh(sheetGeo, sheetMat);
  sheet.frustumCulled = false;
  sheet.castShadow = sheet.receiveShadow = true;
  rig.add(sheet);

  // rods
  function makeRod() {
    const g = new THREE.Group(), u = 0.043;
    const knob = [[0, 0.2], [0.012, 0.198], [0.026, 0.185], [0.036, 0.162], [0.038, 0.14], [0.03, 0.118], [0.018, 0.106], [0.018, 0.1], [0.03, 0.094], [0.034, 0.082], [0.03, 0.07], [0.02, 0.064], [0.02, 0.03], [u, 0.022], [u, 0]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(u, u, 1, 24), mats.wood);
    g.add(stick);
    const caps = [];
    for (let c = 0; c < 2; c++) {
      const cap = new THREE.Group();
      const body = new THREE.Mesh(new THREE.LatheGeometry(knob, 36), mats.wood);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0045, 8, 32).rotateX(PI / 2), mats.gold);
      ring.position.y = 0.045;
      cap.add(body, ring);
      for (let i = 0; i < 6; i++) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), mats.gold), a = (i / 6) * PI * 2;
        stud.position.set(Math.cos(a) * 0.0375, 0.146, Math.sin(a) * 0.0375);
        cap.add(stud);
      }
      caps.push(cap);
      g.add(cap);
    }
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    rig.add(g);
    return { g, stick, caps };
  }
  const rods = [makeRod(), makeRod()];

  // ribbon and seal
  const ribbons = [-1, 1].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.075, 40, 1), mats.ribbon);
    m.castShadow = true;
    rig.add(m);
    return m;
  });
  const SEAL_R = 0.135;
  const shards = makeSeal(mats.wax, SEAL_R);
  const seal = new THREE.Group();
  seal.add(...shards);
  scene.add(seal);

  const swords = [makeSword(mats), makeSword(mats)];
  scene.add(...swords);

  // sparks: motion is solved in the shader, the CPU only sends the time
  const COUNT = 190;
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  let seed = 7339;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const dir = [], life = [];
  for (let i = 0; i < COUNT; i++) {
    const a = (rnd() < 0.5 ? -0.35 : PI + 0.35) + (rnd() - 0.5) * (i % 4 ? 1.3 : 5), sp = 0.5 + rnd() ** 2 * 3.4;
    dir.push(Math.cos(a) * sp, Math.sin(a) * sp + 0.35, (rnd() - 0.25) * 1.5);
    life.push(0.25 + rnd() * 0.75, 0.6 + rnd() * 1.3);
  }
  quad.setAttribute("dir", new THREE.InstancedBufferAttribute(new Float32Array(dir), 3));
  quad.setAttribute("life", new THREE.InstancedBufferAttribute(new Float32Array(life), 2));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: -1 }, k: { value: 1 } },
    vertexShader: `attribute vec3 dir;attribute vec2 life;uniform float t,k;varying float a;varying vec2 q;
      vec3 at(float s){return k*(dir*(1.-exp(-3.2*s))/3.2+vec3(0.,-1.15*s*s,0.));}
      void main(){q=position.xy;float age=t/life.x;a=(t<0.||age>1.)?0.:pow(1.-age,1.4);
        vec4 h=modelViewMatrix*vec4(at(max(t,0.)),1.),b=modelViewMatrix*vec4(at(max(t-.028,0.)),1.);
        vec2 d=h.xy-b.xy;float l=length(d);vec2 n=l>1e-5?d/l:vec2(0.,1.);
        h.xy+=(-n*(1.-position.y)*(l+.004)+vec2(-n.y,n.x)*position.x*.0021*life.y);
        gl_Position=a>0.?projectionMatrix*h:vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying float a;varying vec2 q;void main(){float e=(1.-q.x*q.x)*q.y;
      gl_FragColor=vec4(mix(vec3(1.,.28,.03),vec3(1.,.88,.6),q.y*a)*2.4,e*a);}`,
  });
  const sparks = new THREE.Mesh(quad, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { p: { value: 0 } },
    vertexShader: "varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 q;uniform float p;void main(){float r=length(q);float s=exp(-abs(q.y)*46.)*exp(-abs(q.x)*3.2)*.8;
      float g=(exp(-r*r*34.)*1.6+exp(-r*5.)*.42+s)*smoothstep(1.,.55,r);gl_FragColor=vec4(vec3(1.,.63,.28)*g*p,1.);}`,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), glowMat);
  scene.add(glow);

  // ── layout ──
  let W = 1, C = 1.56, u = 1, vertical = false, vw = 1, vh = 1, ppu = 1, extra = 0, maxDpr = 1;
  let off = 0, spin = [0, 0], lastS = null;
  const THICK = 0.0062, ROD = 0.043, LEAD = 0.5;
  const radius = (len) => Math.sqrt(ROD * ROD + (THICK * Math.max(0, len)) / PI) * u;

  function resize(w, h, dpr, upright) {
    vw = w; vh = h; ppu = h / 2;
    maxDpr = Math.min(dpr, 2, Math.sqrt(8.3e6 / (w * h)));
    renderer.setPixelRatio(maxDpr * quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const a = w / h;
    vertical = upright || a < 1.12 || h < 540;
    if (vertical) {
      C = Math.min(2 * a * 0.79, 1.75);
      u = clamp(C / 1.56, 0.5, 0.8);
      W = 2 * (1 - (a > 1.12 ? 44 : 136) / h) - 2.4 * radius(3);
    } else {
      u = 1;
      C = 1.52;
      W = Math.min(2 * a * 0.93 - 2 * radius(6), C * 1.95);
    }
    half.value = C / 2;
    rig.rotation.z = vertical ? -PI / 2 : 0;
    const s = Math.max(a, 1) * 1.15;
    Object.assign(key.shadow.camera, { left: -s, right: s, top: 1.3, bottom: -1.3, near: 1, far: 9 });
    key.shadow.camera.updateProjectionMatrix();
    for (const r of rods) {
      r.stick.scale.set(u, C + 0.02, u);
      r.caps.forEach((c, i) => {
        c.position.y = (i ? -1 : 1) * (C / 2 + 0.005);
        c.rotation.x = i ? PI : 0;
        c.scale.setScalar(u * 1.02);
      });
    }
    lastS = null;
    return layout();
  }

  const layout = () => ({ vertical, width: W * ppu, cross: C * ppu, ppu });
  // How much more sheet there is beyond the first view, in CSS pixels.
  const setExtra = (px) => { extra = px / ppu; };
  const setOffset = (px) => { off = px / ppu; };

  function writeSheet(w, Rl, Rr) {
    const mid = off + W / 2;
    let v = 0;
    const put = (x, z, nx, nz, s, ao) => {
      for (const q of [0, 1]) {
        const i = v * 2 + q;
        P[i * 3] = x; P[i * 3 + 1] = (q ? 1 : -1) * C / 2; P[i * 3 + 2] = z;
        N[i * 3] = nx; N[i * 3 + 1] = 0; N[i * 3 + 2] = nz;
        T[i * 2] = s; T[i * 2 + 1] = (q ? 1 : -1) * C / 2;
        A[i] = ao;
      }
      v++;
    };
    const gap = 0.0085 * u;
    const coil = (q, R, i) => {
      const turns = Math.min(3.6, Math.max(1.05, (R - ROD * u) / gap));
      // Spend most vertices on the visible outer turn.
      const f = i / COIL, th = f * turns * 2 * PI, r = R - (gap * th) / (2 * PI);
      const arc = R * th - (gap * th * th) / (4 * PI);
      const depth = th < 2 * PI ? 1 : Math.exp(-(th - 2 * PI) * 0.35);
      const cup = th < PI ? mix(0.35, 1, smooth(clamp(th / 2.6))) : 1;
      put(q * (w / 2 + r * Math.sin(th)), R - r * Math.cos(th), -q * Math.sin(th), Math.cos(th), mid + q * (w / 2 + arc), depth * cup);
    };
    for (let i = COIL; i > 0; i--) coil(-1, Rl, i);
    for (let i = 0; i <= FLAT; i++) {
      // cluster columns at both ends, where the contact shade falls
      const f = i / FLAT, e = 0.5 - 0.5 * Math.cos(f * PI), x = (e - 0.5) * w;
      const dl = (x + w / 2) / Rl, dr = (w / 2 - x) / Rr;
      put(x, 0, 0, 1, mid + x, mix(0.35, 1, smooth(clamp(dl / 2.1))) * mix(0.35, 1, smooth(clamp(dr / 2.1))));
    }
    for (let i = 1; i <= COIL; i++) coil(1, Rr, i);
    for (const k of ["position", "normal", "uv", "shade"]) sheetGeo.attributes[k].needsUpdate = true;
  }

  // One pure function of time and reading offset, so skip, scrub and resize all agree.
  function pose(t) {
    const total = extra + 2 * LEAD + W;
    const o = ramp(t, 1.12, 2.82);
    const open = o >= 1 ? 1 : 1 - (1 - o) ** 3.2 * (1 + 0.6 * o);
    const lens = (w) => [LEAD + off + (W - w) / 2, total - W - off + (W - w) / 2];
    let [l, r] = lens(0);
    const w0 = radius(l) + radius(r);
    const w = mix(w0 * 1.004, W, open);
    [l, r] = lens(w);
    const Rl = radius(l), Rr = radius(r);
    const shift = ((Rl - Rr) / 2) * (1 - open);
    rig.position.set(vertical ? 0 : shift, vertical ? -shift : 0, 0);
    writeSheet(w, Rl, Rr);
    // rods turn by exactly the length that passes over them
    const s = [off - w / 2, off + w / 2];
    if (lastS) { spin[0] += (s[0] - lastS[0]) / Rl; spin[1] += (s[1] - lastS[1]) / Rr; }
    lastS = s;
    rods[0].g.position.set(-w / 2, 0, Rl);
    rods[1].g.position.set(w / 2, 0, Rr);
    rods[0].g.rotation.y = -spin[0];
    rods[1].g.rotation.y = -spin[1];

    const front = 2 * Math.max(Rl, Rr);
    const dt = t - HIT;
    // ribbon: two halves parted by the blow, then they slip off with the first turn
    ribbons.forEach((m, i) => {
      const q = i ? 1 : -1, R = (i ? Rr : Rl) + 0.004, fall = clamp((dt - 0.08) / 0.75);
      m.visible = fall < 1;
      if (!m.visible) return;
      const p = m.geometry.attributes.position, h = 0.036 * u * (1 - fall * 0.4);
      for (let k = 0; k <= 40; k++) {
        const a = mix(-PI / 2, PI * 0.75, k / 40), lift = fall * fall * 0.25 * (1 - k / 40);
        const x = q * (w / 2 + R * Math.sin(a) + 0) , z = R - 0.004 + R * Math.cos(a) + lift + 0.002;
        for (const j of [0, 1]) p.setXYZ(j * 41 + k, x, (j ? -h : h) - fall * fall * 1.5 + 0.02 * Math.sin(k * 0.3) * fall, z);
      }
      p.needsUpdate = true;
      m.geometry.computeVertexNormals();
    });

    seal.position.set(0, 0, front - 0.012 * u);
    seal.scale.setScalar(u);
    shards.forEach((m, i) => {
      const d = m.userData, s = Math.max(0, dt), k = (1 - Math.exp(-2.6 * s)) / 2.6;
      m.visible = s < 1.1;
      m.position.set(d.x * k * (1.5 + i * 0.22), d.y * k * 1.5 + 0.55 * k - 1.9 * s * s, k * 0.75);
      m.rotation.set(d.spin[0] * k * 1.7, d.spin[1] * k * 1.7, d.spin[2] * k);
    });

    const size = Math.min(1, (vw / vh) * 1.02) * 1.22;
    const arrive = ramp(t, 0.16, HIT), a = arrive ** 2.1, leave = smooth(ramp(t, 1.12, 1.95));
    const ring = dt > 0 ? Math.sin(dt * 46) * Math.exp(-dt * 9) * 0.045 : 0;
    const wide = vw / vh;
    swords.forEach((g, i) => {
      const q = i ? 1 : -1;
      g.visible = t > 0.16 && t < 1.97;
      const ang = mix(-1.25, 0.66, a) - leave * 1.0 + ring;
      const x = mix(wide * 1.25 + 0.4, 0, a) + leave * (wide + 0.75), y = mix(0.55, 0, a) - leave * 0.25;
      // The crossing point sits 0.42 up the blade.
      g.rotation.set(0, 0, 0);
      g.rotation.order = "ZYX";
      g.rotation.z = q * ang;
      g.rotation.y = q * (1 - a) * 1.15 - q * leave * 1.5;
      g.rotation.x = -(1 - a) * 0.5;
      g.scale.setScalar(size);
      const c = 0.46 * size;
      g.position.set(q * x + Math.sin(q * ang) * c, y - Math.cos(ang) * c + 0.02, front + 0.11 + q * 0.017 + (1 - a) * 0.6 + leave * 0.35);
    });

    const f = dt >= 0 ? Math.exp(-dt * 9) : 0;
    flash.intensity = f * 9 * size * size;
    flash.position.set(0, 0.02, front + 0.32);
    glow.visible = f > 0.01;
    glow.position.set(0, 0.02, front + 0.2);
    glowMat.uniforms.p.value = f * 1.25;
    glow.scale.setScalar(Math.min(1, size));
    sparks.visible = dt > 0 && dt < 1.05;
    sparks.position.set(0, 0.02, front + 0.16);
    sparkMat.uniforms.t.value = dt;
    sparkMat.uniforms.k.value = Math.min(1, wide);
    const shake = dt > 0 ? Math.exp(-dt * 11) * 0.011 : 0;
    // A slow push-in that lands on the exact plane the HTML text is measured for.
    const far = 1 - smooth(ramp(t, 0, 2.7));
    camera.position.set(Math.sin(dt * 91) * shake, Math.cos(dt * 77) * shake - far * 0.28, DIST * (1 + far * 0.1));
    camera.lookAt(camera.position.x * 0.2, 0, 0);
    if (t >= 2.7) { camera.position.set(0, 0, DIST); camera.rotation.set(0, 0, 0); }

    // Inner edge of each roll as seen on screen, so text can slide under it.
    const lip = (R) => ((w / 2 - R) * DIST) / (DIST - R);
    const zoom = DIST / camera.position.z;
    return { open, start: (lip(Rl) - shift) * ppu * zoom, end: (lip(Rr) + shift) * ppu * zoom, zoom, shift: shift * ppu * zoom };
  }

  let quality = 1;
  function setQuality(q) {
    if (q === quality) return;
    quality = q;
    renderer.setPixelRatio(maxDpr * quality);
    renderer.setSize(vw, vh, false);
  }
  function setLight(x, y) { candle.position.set(x * (vw / vh), y, 0.95); }
  function draw(t) {
    const info = pose(t);
    renderer.render(scene, camera);
    onFrame && onFrame(info, t);
    return info;
  }
  // Where the rolls stand at a reading offset, without drawing.
  function measure(px) {
    const keep = off;
    off = px / ppu;
    lastS = null;
    const info = pose(END);
    off = keep;
    lastS = null;
    return info;
  }
  function release() {
    renderer.setPixelRatio(1);
    renderer.setSize(1, 1, false);
  }
  async function warm() {
    // Compile every material before the clock starts, including those seen only at the hit.
    const vis = [];
    scene.traverse((o) => { vis.push([o, o.visible]); });
    draw(HIT + 0.05);
    vis.forEach(([o]) => { o.visible = true; });
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    vis.forEach(([o, v]) => { o.visible = v; });
    lastS = null;
    spin = [0, 0];
  }
  return { resize, measure, setExtra, setOffset, setLight, setQuality, draw, warm, release, dispose: () => renderer.dispose(), get quality() { return quality; } };
}
