// The gramophone of the homepage and the publications page: a white model, engraved like the drawing it stands for,
// that can be seen from more than one side. gramophone.js runs it. This only shows what the button says (data-state,
// data-changing, --label). gramophone-white.css puts a still picture of the same model there from the start; the
// drawing takes its place once the page is at rest. In the manuscript there is another one.
import { sound, unseen } from "./gramophone-sound.js?v=110";
const YAW = 26.03, PITCH = 24.97; // Degrees: how the engraving is seen, from the left and from above. It has no perspective.
// Its box is 208 by 296 units. A centimetre of the model is 2.86 of them, and the middle of its foot stands at 81, 263.5.
const BOX = [208, 296], CM = 2.86, FOOT = [81, 263.5];
export const ROOM = [0.27, 0.08, 0.05, 0.09]; // Beside that box for what sticks out as it turns, in its widths and heights: left, top, right, bottom.
const PARTS = ["body", "horn", "platter", "disc", "lift", "crank"];
const RAD = Math.PI / 180;
export const LIGHT = { paper: "#fffaf0", dusk: "#b9ad99", ink: "#4a4238", vinyl: "#2b2722" };
export const DARK = { paper: "#d8cfbe", dusk: "#7d7364", ink: "#2a251f", vinyl: "#1f1c18" };

// ── The drawing ── its own few lines of WebGL, so that nothing large is fetched for so small a thing.
// model.bin holds whole numbers: a place is in 1/300 cm. burin.webp holds the lines, dark on white.
const PLACE = `* ${(32767 / 300).toFixed(4)}`;
const MODEL = `#version 300 es
  layout(location = 0) in vec3 place; layout(location = 1) in vec2 spot; layout(location = 2) in vec3 side;
  layout(location = 3) in vec3 rim; layout(location = 4) in float tone;
  uniform mat4 part, sun; uniform mat3 eye; uniform vec3 view; uniform vec2 screen; uniform float line;
  out vec2 uv; out vec3 face, lit; out float shade;
  void main() {
    vec4 there = part * vec4(place ${PLACE}, 1);
    vec3 p = eye * there.xyz, r = eye * mat3(part) * rim;
    vec2 wider = line * (length(r.xy) > 0. ? normalize(r.xy) : vec2(0));
    gl_Position = vec4((p.xy * view.x + view.yz + wider) / screen * 2. - 1., (line > 0. ? .006 : 0.) - p.z / 90., 1);
    uv = spot; face = mat3(part) * side; shade = tone; lit = (sun * there).xyz;
  }`;
const INK = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec2 uv; in vec3 face, lit; in float shade;
  uniform sampler2D burin; uniform sampler2DShadow dark; uniform vec3 paper, dusk, ink, vinyl, label; uniform float line, disc, bias;
  out vec4 colour;
  void main() {
    if (line > 0.) { colour = vec4(ink, 1); return; }
    float drawn = min(1., (1. - texture(burin, uv, bias).r) * 1.15), sun = 0., day = dot(normalize(face), vec3(.42, .72, .55));
    for (int k = 0; k < 9; k++) sun += texture(dark, vec3(lit.xy + vec2(k % 3 - 1, k / 3 - 1) * .0035, lit.z - .006)) / 9.;
    // What faces away from the lamp is in the shade already.
    float light = smoothstep(-.25, .75, day) * mix(.55, 1., mix(1., sun, smoothstep(0., .3, day))) * mix(.35, 1., shade);
    vec3 ground = mix(dusk, paper, light), mark = ink;
    if (disc > 0.) { // The label has the colour of the record that is on.
      float r = length(uv * 2048. - vec2(360, 1156)) / 332., on = smoothstep(.352, .34, r) * smoothstep(.02, .035, r);
      mark = mix(vinyl, paper, .5); drawn *= r > .97 ? 0. : .8;
      ground = mix(vinyl, label, on);
      if (on > .5) { mark = paper; drawn *= step(r, .3); }
    }
    colour = vec4(mix(ground, mark, drawn), 1);
  }`;
// The table it stands on is not there, only its shadow, which fades out where the horn's would begin.
const TABLE = `#version 300 es
  uniform mat4 sun; uniform mat3 eye; uniform vec3 view; uniform vec2 screen; out vec3 lit; out vec2 at;
  void main() {
    at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * 60.;
    vec3 p = eye * vec3(at.x, 0, at.y);
    gl_Position = vec4((p.xy * view.x + view.yz) / screen * 2. - 1., .9, 1); lit = (sun * vec4(at.x, 0, at.y, 1)).xyz;
  }`;
const SHADE = `#version 300 es
  precision highp float; precision highp sampler2DShadow;
  in vec3 lit; in vec2 at; uniform sampler2DShadow dark; uniform vec4 fall; out vec4 colour;
  void main() {
    float sun = 0.; for (int k = 0; k < 25; k++) sun += texture(dark, vec3(lit.xy + vec2(k % 5 - 2, k / 5 - 2) * .009, lit.z - .004)) / 25.;
    float a = fall.a * (1. - sun) * smoothstep(44., 20., length(at)); colour = vec4(fall.rgb * a, a);
  }`;
const SHADOW = `#version 300 es
  layout(location = 0) in vec3 place; uniform mat4 part, sun;
  void main() { gl_Position = vec4((sun * part * vec4(place ${PLACE}, 1)).xyz * 2. - 1., 1); }`;
const NOTHING = `#version 300 es
  precision lowp float; void main() {}`;
// It is drawn twice as large and brought down here, not by the browser, so that the lines keep their edge.
const SHEET = `#version 300 es
  out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
const FINE = `#version 300 es
  precision highp float; in vec2 uv; uniform sampler2D large; uniform vec2 step1; uniform float crisp; out vec4 colour;
  void main() {
    vec4 mid = texture(large, uv), round = (texture(large, uv + step1 * vec2(1, 0)) + texture(large, uv - step1 * vec2(1, 0)) + texture(large, uv + step1 * vec2(0, 1)) + texture(large, uv - step1 * vec2(0, 1))) / 4.;
    colour = clamp(mid + (mid - round) * crisp, 0., 1.);
    colour.rgb = min(colour.rgb, colour.a);
  }`;

// Matrices are columns of four. turn: about the axis 0, 1 or 2, in degrees.
const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
function turn(axis, degrees) {
  const m = move(0, 0, 0), a = (axis + 1) % 3, b = (axis + 2) % 3, s = Math.sin(degrees * RAD);
  m[5 * a] = m[5 * b] = Math.cos(degrees * RAD);
  m[4 * a + b] = s;
  m[4 * b + a] = -s;
  return m;
}
const times = (first, ...rest) => rest.reduce((a, b) => {
  const c = new Float32Array(16);
  for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) c[i] += a[4 * k + (i % 4)] * b[(i & 12) + k];
  return c;
}, first);
function seenFrom(yaw, pitch) {
  const c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD), k = Math.cos(pitch * RAD), l = Math.sin(pitch * RAD);
  return [c, s * l, -s * k, 0, k, l, s, -c * l, c * k];
}
// The lamp stands to the right, high and in front. What it sees fits in a square from 0 to 1.
const LAMP = (() => {
  const e = seenFrom(-37, 46), m = move(0.42, 0.27, 0.7);
  for (let i = 0; i < 9; i++) m[4 * Math.floor(i / 3) + (i % 3)] = (e[i] * (i % 3 === 2 ? -1 : 1)) / 112;
  return m;
})();

// pause: called between the pieces of the work, so that none of it holds up the page.
export async function engrave(canvas, numbers, picture, pause = async () => {}, hold = () => {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) throw new Error("No WebGL 2");
  const programs = [[MODEL, INK], [TABLE, SHADE], [SHADOW, NOTHING], [SHEET, FINE]].map((texts) => {
    const program = gl.createProgram();
    texts.forEach((text, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    return program;
  });
  await pause();
  hold(); // The context may already be back, but the old programs will never finish.
  const later = gl.getExtension("KHR_parallel_shader_compile");
  for (const program of programs) while (later && !gl.isContextLost() && !gl.getProgramParameter(program, later.COMPLETION_STATUS_KHR)) {
    await new Promise((go) => setTimeout(go, 16));
    hold();
  }
  const [model, table, shadow, fine] = programs.map((program) => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "The shaders failed");
    const names = {};
    return { use: () => gl.useProgram(program), at: (name) => (names[name] ??= gl.getUniformLocation(program, name)) };
  });
  await pause();
  hold();

  // How many vertices and corners there are, then for each part its first corner and how many it has. Then the runs.
  const [many, corners, ...spans] = new Uint16Array(numbers, 0, 16), shape = gl.createVertexArray();
  let from = 32;
  gl.bindVertexArray(shape);
  const next = (bytes, target) => {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, new Uint8Array(numbers, from, bytes), gl.STATIC_DRAW);
    from += bytes;
  };
  const run = (place, size, type, bytes) => {
    next(many * size * bytes, gl.ARRAY_BUFFER);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, type, true, 0, 0);
  };
  run(0, 3, gl.SHORT, 2);
  run(1, 2, gl.UNSIGNED_SHORT, 2);
  next(corners * 2, gl.ELEMENT_ARRAY_BUFFER);
  run(2, 3, gl.BYTE, 1);
  run(3, 3, gl.BYTE, 1);
  run(4, 1, gl.UNSIGNED_BYTE, 1);

  const texture = (options, fill) => {
    const one = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, one);
    fill?.();
    for (const [key, value] of Object.entries({ WRAP_S: "CLAMP_TO_EDGE", WRAP_T: "CLAMP_TO_EDGE", MIN_FILTER: "LINEAR", ...options })) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], gl[value]);
    return one;
  };
  const burin = texture({ MIN_FILTER: "LINEAR_MIPMAP_LINEAR" }, () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    const slant = gl.getExtension("EXT_texture_filter_anisotropic");
    if (slant) gl.texParameteri(gl.TEXTURE_2D, slant.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  });
  const SQUARE = 1024;
  const dark = texture({ COMPARE_MODE: "COMPARE_REF_TO_TEXTURE", COMPARE_FUNC: "LEQUAL", MAG_FILTER: "LINEAR" }, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, SQUARE, SQUARE));
  const large = texture({});
  const [cast, drawn, gathered] = [1, 2, 3].map(() => gl.createFramebuffer()), colours = gl.createRenderbuffer(), depths = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, cast);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dark, 0);

  let wide = 0, high = 0;
  function room(w, h) {
    if (w === wide && h === high) return;
    canvas.width = wide = w;
    canvas.height = high = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    for (const [buffer, format, place] of [[colours, gl.RGBA8, gl.COLOR_ATTACHMENT0], [depths, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, w * 2, h * 2);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, buffer);
    }
    gl.bindTexture(gl.TEXTURE_2D, large);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w * 2, h * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gathered);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, large, 0);
  }

  let before = "";
  // yaw, pitch: how it is seen. turned, swing, lift, wind: the record, the arm twice and the crank, in degrees.
  // breath: how much larger the horn is. bare: no record on it. width, height: of the engraving's box, ratio: pixels to one of the page.
  function draw({ yaw = YAW, pitch = PITCH, turned = 0, swing = 0, lift = 0, wind = 0, breath = 0, bare = false, fall = 0.25, width, height, ratio, tints }) {
    const still = move(0, 0, 0), record = times(move(0.206, 22.344, 0.276), turn(1, turned));
    const pose = {
      body: still,
      horn: still,
      platter: record,
      disc: record,
      lift: times(move(0, 29.149, -19.843), turn(1, swing - 45.62), turn(2, lift)),
      crank: times(move(24.432, 11.528, 10.48), turn(0, wind)),
    };
    if (breath) {
      const larger = times(move(0, 31.7, -19.8), still);
      larger[0] = larger[5] = larger[10] = 1 + breath;
      pose.horn = times(larger, move(0, -31.7, 19.8));
    }
    const all = (program, each) => PARTS.forEach((name, i) => {
      if (bare && name === "disc") return;
      gl.uniformMatrix4fv(program.at("part"), false, pose[name]);
      each?.(name);
      gl.drawElements(gl.TRIANGLES, spans[2 * i + 1], gl.UNSIGNED_SHORT, spans[2 * i] * 2);
    });
    room(Math.round(width * (1 + ROOM[0] + ROOM[2]) * ratio), Math.round(height * (1 + ROOM[1] + ROOM[3]) * ratio));
    gl.bindVertexArray(shape);
    gl.enable(gl.DEPTH_TEST);

    // The shadows stay while nothing that throws one has moved.
    const now = [swing, lift, wind, bare].join();
    if (now !== before) {
      before = now;
      gl.bindFramebuffer(gl.FRAMEBUFFER, cast);
      gl.viewport(0, 0, SQUARE, SQUARE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      shadow.use();
      gl.uniformMatrix4fv(shadow.at("sun"), false, LAMP);
      all(shadow);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    gl.viewport(0, 0, wide * 2, high * 2);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // As the engraving stands in its box: whole, and in the middle.
    const dot = ratio * 2, unit = Math.min(width / BOX[0], height / BOX[1]) * dot, coarse = ratio < 1.5;
    const view = [unit * CM, (0.5 + ROOM[0]) * width * dot + (FOOT[0] - BOX[0] / 2) * unit, high * 2 - (0.5 + ROOM[1]) * height * dot - (FOOT[1] - BOX[1] / 2) * unit];
    [burin, dark].forEach((one, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, one);
    });
    for (const program of [table, model]) {
      program.use();
      gl.uniformMatrix3fv(program.at("eye"), false, seenFrom(yaw, pitch));
      gl.uniformMatrix4fv(program.at("sun"), false, LAMP);
      gl.uniform3fv(program.at("view"), view);
      gl.uniform2f(program.at("screen"), wide * 2, high * 2);
      gl.uniform1i(program.at("dark"), 1);
      if (program === model || !fall) continue;
      gl.uniform4f(table.at("fall"), ...tints.ink.map((x) => x * 0.6), fall);
      gl.disable(gl.DEPTH_TEST);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.uniform1i(model.at("burin"), 0);
    for (const [name, tint] of Object.entries(tints)) gl.uniform3fv(model.at(name), tint);
    gl.uniform1f(model.at("bias"), coarse ? 0 : -0.5);
    // First the outline: everything a little larger, and only its far side. Then the thing itself.
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.uniform1f(model.at("line"), 0.55 * Math.min(1, 0.4 + width / 170) * dot);
    all(model);
    gl.cullFace(gl.BACK);
    gl.uniform1f(model.at("line"), 0);
    all(model, (name) => gl.uniform1f(model.at("disc"), name === "disc" ? 1 : 0));
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, gathered);
    gl.blitFramebuffer(0, 0, wide * 2, high * 2, 0, 0, wide * 2, high * 2, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, wide, high);
    fine.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, large);
    gl.uniform1i(fine.at("large"), 0);
    gl.uniform2f(fine.at("step1"), 1 / wide, 1 / high);
    gl.uniform1f(fine.at("crisp"), coarse ? 0.15 : 0.35);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Until the card has done what it was asked to. It puts work off for a canvas that nobody sees.
  async function done() {
    const sign = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    do {
      await new Promise((go) => setTimeout(go, 16));
      hold();
    } while (sign && gl.clientWaitSync(sign, 0, 0) === gl.TIMEOUT_EXPIRED);
    gl.deleteSync(sign);
  }
  return { draw, done, lost: () => gl.isContextLost() };
}

// A colour of the page as three numbers from 0 to 1.
export function tint(colour) {
  const c = (tint.pen ||= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true }));
  c.fillStyle = colour;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((x) => x / 255);
}

const button = document.querySelector("[data-gramophone]");
if (button) stand(button);

function stand(button) {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "gramophone__model";
  canvas.setAttribute("aria-hidden", "true");
  let drawing = null, frame = 0, last = 0;
  const here = () => !!drawing && !calm.matches && !button.closest("#manuscript");

  // ── What moves ── in the order and the times of the engraving (gramophone.css)
  const UP = 4.8, CUPPED = 0, DOWN = -1.11, OVER = -18.4; // Degrees: the arm lifted, in its rest, with the needle down; and over the record.
  const SPEED = -360 / 7; // Degrees a second.
  const moves = Object.fromEntries(["lift", "swing", "speed", "wind", "hint", "breath"].map((name) => [name, { at: 0, to: 0, from: 0, start: 0, time: 1 }]));
  function send(name, to, wait, time) {
    const one = moves[name];
    if (one.to !== to) Object.assign(one, { from: one.at, to, start: performance.now() + wait, time });
  }
  let state = "idle", landing = 0, turned = 0, sighs = 0;
  function heed() {
    const changing = "changing" in button.dataset, now = changing ? "changing" : button.dataset.state || "idle";
    if (now === state) return;
    const before = state, on = now === "loading" || now === "playing";
    state = now;
    clearTimeout(landing);
    send("speed", on || changing ? 1 : 0, 0, 1500);
    send("breath", now === "playing" ? 1 : 0, 0, 600);
    if (on || changing) {
      if (now !== "playing" || moves.swing.to !== OVER) send("lift", UP, 0, 140);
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
  }

  // ── From where it is seen ── The eye is in front of the window. Carried to the left it shows its other side, and higher
  // up it is seen less from above. As the page goes down, it turns towards the reader, by as much on a page with little to
  // scroll. There a single notch of the wheel is a large part of the way, so it follows more slowly.
  const eye = { yaw: YAW, pitch: PITCH }, goal = { yaw: YAW, pitch: PITCH };
  let size = null, left = 0, far = 0, read = 0, reached = 0;
  // Where the points of the model are seen, from the corner of the button. The sound asks for it (gramophone-sound.js). In
  // the manuscript it is the ledge that answers, once it is there.
  button.sight = () => {
    if (button.closest("#manuscript")) return null;
    const [a, b, , , d, , g, h] = seenFrom(eye.yaw, eye.pitch), { clientWidth: w, clientHeight: t } = button, one = Math.min(w / BOX[0], t / BOX[1]);
    return ([x, y, z]) => [w / 2 + (FOOT[0] - BOX[0] / 2 + CM * (a * x + g * z)) * one, t / 2 + (FOOT[1] - BOX[1] / 2 - CM * (b * x + d * y + h * z)) * one];
  };
  sound(button);
  function look() {
    const box = button.getBoundingClientRect(), up = Math.max(0, innerHeight - box.bottom - 40) / innerHeight;
    left = Math.max(0, innerWidth - box.right - 40) / innerWidth;
    far = root.scrollHeight - innerHeight;
    read = far > 0 ? Math.max(0, Math.min(1, scrollY / far)) * Math.min(1, far / 60) : 0;
    goal.pitch = PITCH - 13 * up;
    if (!size || size.width !== button.clientWidth || size.ratio !== devicePixelRatio) dirty = true;
    size = { width: button.clientWidth, height: button.clientHeight, ratio: devicePixelRatio };
  }

  let tints = null, dirty = true, moved = true;
  function dye() {
    const colours = { ...(root.dataset.theme === "dark" ? DARK : LIGHT), label: getComputedStyle(button.querySelector(".ga") || button).fill };
    tints = Object.fromEntries(Object.entries(colours).map(([name, colour]) => [name, tint(colour)]));
    dirty = true;
  }
  function show() {
    const at = (name) => moves[name].at;
    drawing.draw({
      ...eye, ...size, tints, turned, swing: at("swing"), lift: at("lift"), wind: at("wind") + at("hint"),
      breath: at("breath") * 0.006 * (1 - Math.cos(sighs * 2 * Math.PI / 1.5)), bare: "changing" in button.dataset,
    });
  }
  let checked = 0, away = false;
  function gone(now) {
    if (now - checked < 250) return away;
    checked = now;
    return (away = unseen(button.getBoundingClientRect()));
  }
  function tick(now) {
    frame = 0;
    if (!here()) return;
    const passed = Math.max(0, Math.min(50, now - last)) / 1000;
    last = now;
    if (moved) { moved = false; look(); }
    let more = dirty;
    dirty = false;
    for (const one of Object.values(moves)) {
      if (one.at === one.to) continue;
      const x = Math.max(0, Math.min(1, (performance.now() - one.start) / one.time));
      one.at = x === 1 ? one.to : one.from + (one.to - one.from) * x * x * (3 - 2 * x);
      more = true;
    }
    if (moves.speed.at) {
      turned = (turned + SPEED * moves.speed.at * passed) % 360;
      more = true;
    }
    if (moves.breath.at) sighs += passed; else sighs = 0;
    const short = 1 - far / 500;
    reached = short <= 0 || Math.abs(read - reached) < 0.001 ? read : reached + (read - reached) * (1 - Math.exp(-4 * passed / short));
    goal.yaw = YAW - 15 * reached * (1 - left) - 42 * left;
    if (reached !== read) more = true;
    for (const key of ["yaw", "pitch"]) {
      const gap = goal[key] - eye[key];
      if (!gap) continue;
      eye[key] = Math.abs(gap) < 0.02 ? goal[key] : eye[key] + gap * (1 - Math.exp(-9 * passed));
      more = true;
    }
    if (!more) return; // It is at rest.
    if (gone(now)) {
      dirty = true; // Drawn as it then is, when it comes back.
      waiting = setTimeout(wake, 250);
      return;
    }
    show();
    frame = requestAnimationFrame(tick);
  }
  let waiting = 0;
  function wake() {
    if (frame || !here()) return;
    clearTimeout(waiting);
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  new MutationObserver((changes) => {
    heed();
    if (changes.some((one) => one.attributeName === "style")) { moved = true; dye(); }
    dirty = true;
    wake();
  }).observe(button, { attributes: true, attributeFilter: ["data-state", "data-changing", "style"] });
  new MutationObserver(() => { dye(); wake(); expect(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  button.addEventListener("engraving", () => { dye(); wake(); retryModel(); });
  for (const type of ["scroll", "resize"]) addEventListener(type, () => { moved = true; wake(); }, { passive: true });
  // The crank gives a little under a pointer.
  for (const type of ["pointerenter", "pointerleave"]) button.addEventListener(type, (event) => {
    if (event.pointerType !== "mouse") return;
    send("hint", type === "pointerenter" && ["idle", "paused", "error"].includes(state) ? -14 : 0, 0, 260);
    wake();
  });
  calm.addEventListener("change", () => { button.classList.toggle("is-modelled", here()); dirty = true; wake(); });

  // The still picture is in the style sheet, which cannot say that it did not come. Each theme has its own.
  const picture = new Image();
  for (const type of ["load", "error"]) picture.addEventListener(type, () => button.classList.toggle("is-pictureless", type === "error"));
  function expect() {
    const src = new URL(`../gramophone/still${root.dataset.theme === "dark" ? "-dark" : ""}.webp`, import.meta.url).href;
    if (picture.src !== src) picture.src = src;
  }
  expect();

  // ── When it starts ── after the page, while nothing on it moves, a piece at a time, and not before the homepage shows
  let stirred = performance.now();
  for (const type of ["pointerdown", "touchmove", "wheel", "scroll", "keydown"]) addEventListener(type, () => { stirred = performance.now(); }, { passive: true, capture: true });
  const pause = async () => {
    do {
      if (calm.matches) await new Promise((go) => calm.addEventListener("change", go, { once: true }));
      await new Promise((go) => setTimeout(go, document.hidden || button.closest("#manuscript") ? 400 : 40));
    } while (performance.now() - stirred < 400 || document.hidden || document.body.className || calm.matches || button.hidden || button.closest("#manuscript"));
    await new Promise((go) => { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 300 }); else go(); });
  };
  function near(job, name, read) {
    const address = new URL(`../gramophone/${name}${new URL(import.meta.url).search}`, import.meta.url).href;
    return window.yyRetry(job, async (url) => {
      const answer = await fetch(url);
      if (!answer.ok) throw new Error(name);
      return read(answer);
    }, address);
  }
  async function numbers(file) {
    const data = await file.arrayBuffer();
    if (data.byteLength < 32) throw new Error("No gramophone model");
    const [many, corners] = new Uint16Array(data, 0, 2);
    if (!many || !corners || data.byteLength < 32 + 17 * many + 2 * corners) throw new Error("Incomplete gramophone model");
    return data;
  }
  const modelFile = {}, burinFile = {};
  let starting = null, waitingForFiles = false, reconnected = false;
  function rememberOnline() {
    reconnected = true;
    retryModel();
  }
  function retryModel() {
    if (waitingForFiles && navigator.onLine) start();
  }
  function start() {
    if (starting) return;
    waitingForFiles = reconnected = false;
    starting = build().finally(() => {
      starting = null;
      if (reconnected) retryModel();
    });
  }
  let made = null, dropped = 0; // How often the card has dropped it.
  async function build() {
    const before = dropped;
    let engraved = null;
    const hold = () => { if (before !== dropped || engraved?.lost()) throw new Error("The graphics card has dropped it."); };
    try {
      await pause();
      if (!made) {
        // The line can come back before either file has said whether it arrived.
        addEventListener("online", rememberOnline);
        const files = await Promise.allSettled([
          near(modelFile, "model.bin", numbers),
          near(burinFile, "burin.webp", async (file) => createImageBitmap(await file.blob(), { colorSpaceConversion: "none" })),
        ]);
        const failed = files.find((file) => file.status === "rejected");
        if (failed) {
          waitingForFiles = true;
          throw failed.reason;
        }
        removeEventListener("online", rememberOnline);
        made = files.map((file) => file.value);
      }
      await pause();
      hold();
      engraved = await engrave(canvas, ...made, pause, hold);
      await pause();
      hold();
      drawing = engraved;
      button.prepend(canvas);
      look();
      dye();
      heed();
      show();
      await engraved.done();
      hold();
      button.classList.add("is-modelled");
      moved = true;
      wake();
    } catch (error) {
      if (before !== dropped) return; // It begins again when the card is back.
      drawing = null;
      canvas.remove();
      console.info("The gramophone stays a picture.", error);
    }
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    dropped++;
    drawing = null;
    button.classList.remove("is-modelled");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (starting) starting.then(start);
    else start();
  });
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}
