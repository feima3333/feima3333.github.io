// Project each surface into the drawing's original view, once. The real lens
// can then turn freely. Neither the wash nor the fibres use screen coordinates.
const TIME = 2600; // Milliseconds from the first colour to the last.

const vertex = `
  uniform mat4 drawing;
  varying vec3 paper;
`;

const fragment = `
  varying vec3 paper;
  uniform vec4 crop;
  uniform float wash;
  uniform float part;
  uniform bool phone;

  float salt(vec2 p) {
    uvec2 v = uvec2(ivec2(p));
    uint n = v.x * 1597334677u ^ v.y * 3812015801u;
    n = (n ^ (n >> 16u)) * 2246822519u;
    return float(n ^ (n >> 13u)) / 4294967296.0 - 0.5;
  }
  float grain(vec2 p) {
    vec2 i = floor(p), t = smoothstep(0.0, 1.0, fract(p));
    return mix(mix(salt(i), salt(i + vec2(1,0)), t.x),
               mix(salt(i + vec2(0,1)), salt(i + 1.0), t.x), t.y);
  }
  float arrival(float x, float y) {
    if (part == 0.0) return .038 + (phone ? .30 : .25) * (x + .25*y - .13*sin(3.7*y));
    if (part == 1.0) return (phone ? .28 : .22) + (phone ? .32 : .23) * (x + .12*(y-.5));
    if (part == 2.0) return .40 + .23 * (x + .19*y + .1*sin(y*4.0 + 1.0));
    float sweep = x + .28*(y-.58) - .10*sin(5.9*y-.7);
    return (phone ? .54 : .575) + (phone ? .43 : .385) * (sweep + .075 - .10*y);
  }

  vec3 pencil(vec3 colour, vec3 soft) {
    // In the still camera the front lies 0.355 x 865 below centre, fov 28°.
    vec2 point = vec2(paper.x, .17702*paper.z-paper.y) / (1.0-paper.z/1734.66);
    vec2 uv = (point-crop.xy)/crop.zw, p = (point-crop.xy)*3.18;
    float base = arrival(uv.x,uv.y);
    // Bring the next object into the feathered edge of the one before it.
    base -= part == 3.0 ? (phone ? .047 : .042) : part == 2.0 ? .062 : part == 1.0 && phone ? .023 : 0.0;
    if (wash >= clamp(base+.054,.09,.91)+.09) return colour;
    float pool = grain(p/vec2(47,40)), fibres = grain(p/vec2(12,9));
    float tooth = grain(p*.72);
    float brush = grain(vec2(p.x/61.0, (p.y+.13*p.x+14.0*sin(p.x/62.0))/11.0));
    float at = base + .047*pool + .025*fibres + .012*tooth + .023*brush;
    float ink = 1.0-smoothstep(-.09, .09, wash-clamp(at,.09,.91));
    const vec3 weights = vec3(.26,.64,.10);
    float shade = 1.0 - dot(colour, weights);
    float line = max(0.0, dot(soft-colour,weights));
    float graphite = clamp(.045 + .425*shade*shade + 2.35*line + .112*tooth + .043*fibres + .049*pool, 0.0, 1.0);
    vec3 sepia = mix(vec3(245,233,205), vec3(64,43,29), graphite)/255.0;
    float edge = 1.0 - .42*ink*(1.0-ink);
    return mix(colour, sepia*edge, ink);
  }
`;

// Use the mipmaps of the same drawing to pick out the dark side of a line.
// Leave alpha, depth, the burin outlines and the shadows alone.
function graphite(original, uniforms) {
  const material = original.clone();
  material.color = original.color;
  material.customProgramCacheKey = () => "pencil:" + original.customProgramCacheKey();
  material.onBeforeCompile = shader => {
    original.onBeforeCompile(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = vertex + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      paper = (drawing * vec4(position,1.0)).xyz;`);
    shader.fragmentShader = fragment + shader.fragmentShader.replace("#include <colorspace_fragment>", `
      #include <colorspace_fragment>
      vec4 nearBy = texture2D(map, vMapUv, 2.35) * vec4(diffuse, 1.0);
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        nearBy.rgb *= vColor.rgb;
      #endif
      gl_FragColor.rgb = pencil(gl_FragColor.rgb, linearToOutputTexel(nearBy).rgb);`);
  };
  return material;
}

// One stroke across the ledge. Less time for the bare stone and more for the bell.
// A phone has no box of records. The numbers are the edge at tenths of the way.
const ledge = [0, .132, .265, .427, .598, .685, .742, .790, .838, .894, 1];
const narrow = [0, .142, .293, .532, .633, .694, .745, .792, .839, .894, 1];
function sweep(t, path) {
  const end = Math.min(t, 1-t);
  const x = 10 * (t + Math.sign(t-.5) * end * Math.max(0, 1-20*end)**3);
  const i = Math.min(9, Math.floor(x)), f = x-i;
  const a = path[i], b = path[i+1];
  const left = i ? (b-path[i-1])/2 : b-a;
  const right = i < 9 ? (path[i+2]-a)/2 : b-a;
  return a + (b-a)*f*f*(3-2*f) + f*(1-f)*((1-f)*left - f*right);
}

export function prepare(groups, phone) {
  const wash = { value: 0 }, pieces = [];
  // Bounds of each drawing from its own axis, in the measure of the ledge.
  const crops = [[-43.9,-75.94,88.06,65.98], phone ? [-71.4,-51.64,113.4,37.33] : [-73.8,-58.33,145.8,48.03],
    [-50,-95.76,81,80.26], [-91.2,-295.96,202.4,302.37]];
  groups.forEach((group, i) => group.traverse((mesh) => {
    const original = mesh.material;
    if (!original?.map || original.transparent) return;
    const matrix = mesh.matrixWorld.clone();
    const pencil = graphite(original, {
      drawing: { value: matrix }, part: { value: i }, crop: { value: crops[i] }, wash, phone: { value: phone },
    });
    pieces.push({ mesh, group, original, pencil, matrix });
    mesh.material = [original, pencil]; // Both are tried while the canvas is out of sight.
  }));

  let frame, timer, view, warm, began = 0;
  const events = new AbortController();
  return {
    get moving() { return !!began; },
    colour() { for (const p of pieces) p.mesh.material = p.original; },
    lay(scale, shift) {
      this.lay = null;
      for (const { mesh, group, matrix, pencil } of pieces) {
        matrix.copy(mesh.matrixWorld);
        matrix.elements[12] -= group.position.x * scale;
        matrix.elements[13] += shift;
        matrix.multiplyScalar(1 / scale);
        mesh.material = pencil;
      }
    },
    // Only after the roll has gone. Count from the bell to the foot of the
    // stone, or as much of that height as fits in a short window.
    open(music, calm, heat, redraw, finish, busy) {
      warm = heat;
      let paused = 0;
      function paint(now) {
        if (document.hidden || calm.matches) return finish(true);
        // The ledge stops drawing while a book is out. Resume at the same stroke.
        if (busy()) {
          paused ||= now;
          frame = requestAnimationFrame(paint);
          return;
        }
        if (paused && began) began += now - paused;
        paused = 0;
        began ||= now;
        const t = (now - began) / TIME;
        if (t >= 1) return finish();
        wash.value = sweep(t, phone ? narrow : ledge);
        if (warm && wash.value >= .49) { warm(); warm = null; }
        redraw();
        frame = requestAnimationFrame(paint);
      }
      function half(ahead = 0) {
        const r = music.getBoundingClientRect(), foot = r.bottom + .15*r.height;
        const visible = Math.min(innerHeight, foot - ahead) - Math.max(0, r.top - ahead);
        return visible >= .5*Math.min(innerHeight, foot - r.top);
      }
      function begin() {
        if (document.hidden || calm.matches) return finish(true);
        timer = 0;
        if (!half()) return;
        events.abort();
        frame = requestAnimationFrame(paint);
      }
      // Judge a flick by its second tenth or so. A finger may have all but
      // stopped after a long first sweep. Leave time for the first pale wash.
      function sample() {
        const from = scrollY;
        timer = setTimeout(() => {
          if (!half((scrollY - from) / 2)) timer = setTimeout(begin, 50);
          else begin();
        }, 120);
      }
      function look() {
        // Part of it may still be in sight after a flick, or when the reader turns back.
        // It stays a drawing then and waits, rather than turning to colour at a stroke.
        if (!half()) {
          clearTimeout(timer);
          timer = 0;
        } else timer ||= setTimeout(sample, 120);
      }
      view = new IntersectionObserver(([entry]) => {
        // A jump to the shelf can cross the entire drawing before its first stroke.
        if (began && !entry.isIntersecting) finish(true);
      });
      view.observe(music);
      for (const type of ["scroll", "resize"]) addEventListener(type, look, { passive: true, signal: events.signal });
      look();
    },
    end() {
      events.abort();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      view?.disconnect();
      this.colour();
      for (const p of pieces) p.pencil.dispose();
      warm?.();
    },
  };
}
