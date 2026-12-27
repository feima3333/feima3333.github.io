// The steam over the cup of coffee. coffee.js says when it moves.
// Positions are measured in coffee diameters, upwards from the liquid.
const {sin, cos, floor, max, min, abs, round} = Math;
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
// Linear interpolation keeps the pleats moving smoothly.
const sine = Float32Array.from({length:1025}, (_,i)=>sin(i*Math.PI/512));
function ripple(x) {
  const s = x*(512/Math.PI), i = floor(s), f = s-i, k = i&1023;
  return sine[k]*(1-f)+sine[k+1]*f;
}
function gust(t) {
  const i = floor(t), k = ease(t-i);
  const a = 43758.5453*sin(31.13*i), b = 43758.5453*sin(31.13*(i+1));
  return 2*((1-k)*(a-floor(a))+k*(b-floor(b)))-1;
}

// A continuous surface parameterized by age and position across the source.
// Each little patch scatters light. Folds brighten naturally in projection.
// Lays down the part of the sheet between two heights, as fractions of all its rows.
function sheet(d, n, time, depth, from=0, to=1) {
  const t = time + 120.1;
  const w = n*2, cols = round(n*.82), rows = round(n*1.54);
  const mass = 1.57*n*n/(rows*cols);
  const wind = gust(.21*t), current = gust(.37*t+45);
  // A fresh curl rises through the gathered edge as the previous one fades.
  const whorls = [];
  for (let k=floor(t/3.7)-3; k<=floor(t/3.7); k++) {
    const a = t-3.7*k-.86*gust(k+64);
    if (a<3.1 || a>11) continue;
    whorls.push({
      x:.224+.102*wind+.074*gust(k+8), y:.162*a+.044*current,
      spin:(gust(k-56)<-.45 ? -1 : 1)*(3.28+.95*gust(k+53))
        *ease((a-3.1)/4.24)*(1-ease((a-7.4)/3.6))
    });
  }
  for (let j=round(from*rows), end=round(to*rows); j<end; j++) {
    const age = 9.7*(j+.5)/rows, born = t-age;
    const h = age*.162, lift = ease((age-.85)/4.22), air = ease((age-1.2)/5.4);
    const swell = gust(.41*born), roll = gust(.66*born+51);
    const lean = .06*swell+.017*roll+.11*wind;
    const wave = sin(born*1.08+.47*swell+.23*age);
    // Gather under the travelling curl.
    const mid = lift*(.124+lean*.89+.091*wave)+air*.095;
    const width = .47-lift*.152-air*.117+air*.04*swell;
    const phase = .77*born+.3*age+1.02*roll;
    const fold = .81*gust(.45*born+77)+1.11*sin(.88*born+.33*age);
    const flutter = .88*born+.17*age+1.74*swell;
    const warm = .99+.26*gust(.68*born-35)+.14*sin(1.72*born);
    const fade = 1-ease((age-5.75)/3.95);
    const height = h+.037*air*roll;
    const amp = mass*warm*fade*ease(age/.58)*(width/.43)**.52;
    const eddy = 1.31*born+1.23*gust(.53*born+28);
    const shear = 1.66*gust(.6*born+42)+.74*born;
    for (let k=0; k<cols; k++) {
      const u = 2*(k+.5)/cols-1;
      const pleat = ripple(7.6*u+phase+fold*ripple(3*u+flutter));
      const small = ripple(13.7*u+flutter+1.69*pleat+1.03*roll);
      const billow = ripple(3.6*u+flutter+.78*pleat);
      const turn = 4.4*u+eddy+.98*billow+.74*ripple(6.9*u+shear);
      const curl = ripple(turn), tuck = ripple(turn+Math.PI/2);
      let x = mid+width*(u+(.12+.046*lift)*pleat+.036*small+.139*lift*billow)
        +(.009+.039*lift)*curl;
      let y = height+depth*(.26*billow-.13)+.015*lift*small+.056*lift*tuck+.061*air*u*wave;
      for (let m=0; m<whorls.length; m++) {
        const v = whorls[m];
        const dx = x-v.x, dy = y-v.y;
        const q = 1-(dx*dx+.64*dy*dy)*9.6;
        if (q<=0) continue;
        const angle = q*q*v.spin;
        const a = sin(angle), b = cos(angle)-1;
        x += b*dx-a*dy;
        y += a*dx+b*dy;
      }
      // Small eddies travel with the fold and shear its leading edge.
      const drift = y-.154*t;
      const crest = ripple(12.1*x+8.2*drift+.27*t+1.64*ripple(5.9*x-5.1*drift));
      const edge = ripple(24*x-17.2*drift+.33*t+1.12*crest);
      x += (.005+.013*lift)*crest+.006*lift*edge;
      y += .013*lift*ripple(16*x+14.7*drift-.24*t+edge);
      const opacity = amp*ease((1-abs(u))/.22)*(.95+.37*billow+.15*small+.31*tuck)
        *(1+.13*crest+.075*edge);
      const X = (1+x)*n, Y = (1.79-y)*n;
      const i = floor(X), l = floor(Y), f = X-i, g = Y-l, p = i+l*w;
      if (i<0 || i>=w-1 || l<0 || l>=w-1) continue;
      d[p] += opacity*(1-f)*(1-g);
      d[p+1] += opacity*f*(1-g);
      d[p+w] += opacity*(1-f)*g;
      d[p+w+1] += opacity*f*g;
    }
  }
}

// Diffuse and transpose. Two passes per axis approximate a soft lens.
function soften(a,b,w,r) {
  const scale = 1/(2*r+1);
  for (let j=0; j<w; j++) {
    const base = j*w;
    let sum = 0;
    for (let i=-r; i<w; i++) {
      if (i+r<w) sum += a[base+i+r];
      if (i>r) sum -= a[base+i-r-1];
      if (i>=0) b[i*w+j] = sum*scale;
    }
  }
}

function field(n,depth,crisp) {
  const w = n*2, temp = new Float32Array(w*w);
  // Moments of the steam, each a twentieth of a second after the one before: two to blend, one in the making.
  const moments = [0,1,2].map(()=>({at:NaN, done:0, d:new Float32Array(w*w)}));
  const tile = document.createElement('canvas');
  tile.width = tile.height = w;
  const ctx = tile.getContext('2d'), image = ctx.createImageData(w,w), px = image.data;
  // A miniature gets a tighter lens, or its curl fills in.
  const r = crisp ? 1 : max(1,round(n*.018)), offset = round(n*.026);
  // A moment of the steam costs too much for one frame, so it is made in four parts of about equal weight.
  const PARTS = 4;
  function part(d,t,i) {
    if (!i) d.fill(0);
    if (i<3) return sheet(d,n,t,depth,i/3,(i+1)/3);
    for (let i=0; i<2; i++) {
      soften(d,temp,w,i ? 1 : r);
      soften(temp,d,w,i ? 1 : r);
    }
    // A little diffuse light around each turning face.
    soften(d,temp,w,round(.071*n));
    for (let j=0; j<w; j++) for (let i=0; i<w; i++) {
      d[j*w+i] = .73*d[j*w+i]+.32*temp[i*w+j];
    }
  }
  // Blend optical depth before lighting.
  const phase = 2/3, index = t => floor(20*t+phase);
  // The moment with this number, if need be in place of one that is over.
  function moment(at, now) {
    let m = moments.find(m=>m.at===at);
    if (!m) {
      m = moments.find(m=>!(m.at>=now && m.at<now+3));
      m.at = at;
      m.done = 0;
    }
    return m;
  }
  const add = m => part(m.d,(m.at-phase)/20,m.done++);
  // Does one part of what the pictures from t on will need. False when there was nothing left to do.
  function work(t) {
    const now = index(t);
    for (let at=now; at<now+3; at++) {
      const m = moment(at,now);
      if (m.done<PARTS) {add(m); return true;}
    }
    return false;
  }
  const ready = t => [0,1].every(i=>moment(index(t)+i,index(t)).done===PARTS);
  // Into the tile, or straight into the canvas of a view of that size, then with the second, thinner coat that a small
  // view gets.
  function draw(t, to=ctx, coat=0) {
    const now = index(t), f = 20*t+phase-now;
    const [left,right] = [0,1].map(i=>{
      const m = moment(now+i,now);
      while (m.done<PARTS) add(m);
      return m.d;
    });
    for (let i=0; i<temp.length; i++) temp[i] = left[i]*(1-f)+right[i]*f;
    for (let j=0; j<w; j++) {
      const y = 1.79-j/n, up = ease((y-.19)/.25);
      const gain = (.91+.145*up)*(1-ease((y-1.44)/.31))*ease((y+.14)/.175);
      for (let i=0; i<w-offset; i++) {
        const p = j*w+i, k = p*4;
        const x = i/n-1, z = min(0,y)/depth;
        let a = temp[p];
        if (y<.49 && abs(x)<.5) {
          // Broader evaporation between pleats, following the curved pool.
          const heave = ripple(15*x+4.2*y-.76*t+.84*ripple(7*x+1.15*t-7*y));
          a += (.31+.16*heave)*ease((.46-y)/.39)*ease((1-4*x*x)/.43);
        }
        const shade = max(0,temp[p+offset]-.95*a);
        if (!(a+shade>.001)) {px[k+3]=0; continue;}
        const gate = 1-(1-ease(y/.26))*ease((4*x*x+z*z-.62)/.37);
        const light = .83*a/(2.57+a), dark = .238*shade/(2+shade);
        const alpha = light+dark, shadow = dark/alpha;
        px[k] = 255-158*shadow;
        px[k+1] = 254-198*shadow;
        px[k+2] = 248-218*shadow;
        const cover = alpha*gain*gate*ease((.98-abs(x))/.18);
        px[k+3] = 255*cover*(1+coat*(1-cover));
      }
    }
    to.putImageData(image,0,0);
    return tile;
  }
  return {draw, work, ready, w};
}

/**
 * V3 steam at its chosen pace: about nine seconds from the cup to nothing.
 * Put the canvas in a positioned wrapper with the cup image's dimensions.
 * surface = [cx, cy, rx, ry] of the liquid, in source pixels of the image.
 * wait: draw nothing until render() is called. work(t) then does a part of the coming pictures, for frames
 * with time to spare, and ready(t) says when render(t) has only the drawing left to do.
 * plain: the canvas has the pixels of the steam itself and the browser fits them to its box, in one step where the
 * others need three.
 * The canvas rises 37% of the image's width above the wrapper, so don't clip it.
 */
export function veil(target, {surface=[895,448,289,126], size=[1600,1280],
  play=true, wait=false, plain=false}={}) {
  const [cx,cy,rx,ry] = surface, [iw,ih] = size, D = 2*rx;
  if (!(min(rx,ry,iw,ih)>0)) throw new RangeError('Invalid veil or dimensions');
  const views = [target].flat().map(canvas => {
    Object.assign(canvas.style, {
      position:'absolute', pointerEvents:'none', left:100*(cx-D)/iw+'%',
      top:100*(cy-1.79*D)/ih+'%', width:200*D/iw+'%', height:200*D/ih+'%'
    });
    return {canvas, ctx:canvas.getContext('2d', {willReadFrequently:plain}), seen:!window.IntersectionObserver};
  });
  if (!views.some(v=>v.ctx)) return {play(){},pause(){},render(){},work:()=>false,ready:()=>true,stop(){}};
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let seconds=0, last=null, frame=0, stopped=false, steam, resolution, dpr;
  let playing = play;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    let largest = 0;
    const fit = (c,w,h) => {if (w!==c.width || h!==c.height) {c.width=w; c.height=h;}};
    for (const view of views) {
      const c = view.canvas, box = c.getBoundingClientRect();
      view.width = box.width/2;
      largest = max(largest,view.width);
      if (!plain) fit(c,round(box.width*dpr),round(box.height*dpr));
    }
    const crisp = largest<85;
    if (crisp!==resolution) {
      steam = field(92,ry/D,crisp);
      resolution = crisp;
    }
    if (plain) for (const {canvas} of views) fit(canvas,steam.w,steam.w);
  }
  function render(t=seconds, all=true) {
    if (stopped) return;
    if (dpr!==(window.devicePixelRatio||1)) resize();
    seconds = t;
    wait = false;
    const coat = width => width<90 ? .29*ease((90-width)/46) : 0;
    if (plain) {
      for (const {ctx,seen,width} of views) if ((all||seen) && width && ctx) steam.draw(t,ctx,coat(width));
      return;
    }
    const tile = steam.draw(t);
    for (const {canvas,ctx,seen,width} of views) {
      if (!(all||seen) || !width || !ctx) continue;
      ctx.globalCompositeOperation='copy';
      ctx.drawImage(tile,0,0,canvas.width,canvas.height);
      if (width<90) {
        ctx.globalCompositeOperation='source-over';
        ctx.globalAlpha=coat(width);
        ctx.drawImage(tile,0,0,canvas.width,canvas.height);
        ctx.globalAlpha=1;
      }
    }
  }
  function tick(now) {
    if (last!==null) seconds += min(100,now-last)*.001;
    last = now;
    render(seconds,false);
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const run = !stopped && playing && !calm.matches && !document.hidden &&
      views.some(v=>v.seen && v.width && v.ctx);
    if (run && !frame) frame=requestAnimationFrame(tick);
    if (!run && frame) {cancelAnimationFrame(frame); frame=0; last=null;}
  }
  function layout() {
    if (stopped) return;
    resize();
    if (!wait) render();
    sync();
  }
  const io = window.IntersectionObserver && new IntersectionObserver(entries=>{
    for (const e of entries) views.find(v=>v.canvas===e.target).seen=e.isIntersecting;
    sync();
  });
  const ro = window.ResizeObserver && new ResizeObserver(layout);
  for (const {canvas} of views) {io?.observe(canvas); ro?.observe(canvas);}
  document.addEventListener('visibilitychange',sync);
  calm.addEventListener('change',sync);
  window.addEventListener('resize',layout);
  layout();
  return {play() {playing=true; sync();}, pause() {playing=false; sync();}, render,
    work: (t=seconds) => steam.work(t), ready: (t=seconds) => steam.ready(t), stop() {
    stopped=true;
    sync();
    io?.disconnect();
    ro?.disconnect();
    document.removeEventListener('visibilitychange',sync);
    calm.removeEventListener('change',sync);
    window.removeEventListener('resize',layout);
  }};
}
