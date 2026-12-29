// Put at the top of every page while measuring (measure.py does it; nothing of this is on the live site).
// The page does the fixed steps by itself and sends what it saw to the Mac. ?visit= says which steps:
//   still  open the manuscript, then touch nothing until the shelf is 3D and the coffee steams
//   use    open it, go to the ledge, take a book at once, put it back, click the pen, change a record, turn the screen, roll it up
//   again  like still, with everything in the browser's cache
(() => {
  const wanted = new URLSearchParams(location.search), what = wanted.get("visit");
  if (!what) return;
  const phone = wanted.get("phone") === "1", slow = +wanted.get("slow") || 0;
  const now = () => performance.now(), $ = (s) => document.querySelector(s), sleep = (n) => new Promise((go) => setTimeout(go, n));
  const frames = [], marks = [], said = [], seen = [], problems = [];
  window.__steps = []; window.__wash = [];
  const say = (body) => fetch(`/say/${location.pathname.match(/^\/r-(\w+)-/)[1]}`, { method: "POST", body: JSON.stringify({ id: wanted.get("id"), ...body }) });
  for (const k of ["info", "warn", "error"]) { const old = console[k]; console[k] = (...a) => { said.push([k, a.map((x) => x?.message || String(x)).join(" ")]); old.apply(console, a); }; }
  addEventListener("error", (e) => said.push(["error", e.message || `could not load ${(e.target.src || e.target.href || "").split("?")[0]}`]), true);
  addEventListener("unhandledrejection", (e) => said.push(["error", String(e.reason)]));
  const play = HTMLMediaElement.prototype.play; // Without a sound.
  HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };

  const layer = (c) => !!$(".bookshelf--layer")?.classList.contains(c);
  const phase = () => !document.body ? "home" : document.body.classList.contains("archive-entering") ? "unroll" : layer("is-ready") ? "open" : layer("is-open") ? "out" : layer("is-away") ? "back" : document.body.dataset.skin === "manuscript" ? "rest" : "home";
  const mark = (name, ...more) => marks.push([name, now(), ...more]);
  let was = "";
  const tick = (t) => {
    const p = phase(), box = $(".ms-music")?.getBoundingClientRect(), view = $(".ms-ledge__view");
    if (p !== was) { mark("phase", p); was = p; }
    frames.push(t);
    seen.push([now(), $(".ms-ledge.is-live") && view && getComputedStyle(view).opacity === "1" ? 1 : 0, $(".ms-shelf.is-drawn") ? 1 : 0, $(".is-steaming") ? 1 : 0, box && box.bottom > 0 && box.top < innerHeight ? 1 : 0, p]);
    if (slow) for (const a = now(); now() - a < slow;); // measure.py --slow: a version made slow on purpose.
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const until = async (ready, ms, name) => {
    for (const a = now(); !ready();) { if (now() - a > ms) { if (name) throw new Error(name); return false; } await new Promise(requestAnimationFrame); }
    return true;
  };
  const glide = async (to, ms) => {
    const from = scrollY, a = now();
    for (let p = 0; p < 1;) { p = Math.min(1, (now() - a) / ms); scrollTo({ top: from + (to - from) * p, behavior: "instant" }); await new Promise(requestAnimationFrame); }
  };
  const to = (e, part = 0.5) => { const r = e.getBoundingClientRect(); return Math.max(0, scrollY + r.top + r.height / 2 - innerHeight * part); };
  const kind = phone ? "touch" : "mouse", size = phone ? { width: 60, height: 60 } : {};
  const send = (e, type, x, y, C = PointerEvent, more = {}) => e.dispatchEvent(new C(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: kind, isPrimary: true, pointerId: 7, ...more }));
  const press = async (name, e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(innerHeight - 40, r.top + r.height / 2), hit = document.elementFromPoint(x, y);
    const at = hit && (e.contains(hit) || hit.contains(e)) ? hit : e;
    if (at !== hit) problems.push(`${name}: something lies over it`);
    if (!phone) for (const [C, n] of [[PointerEvent, "pointerover"], [PointerEvent, "pointerenter"], [MouseEvent, "mouseover"], [MouseEvent, "mouseenter"], [PointerEvent, "pointermove"]]) send(e, n, x, y, C);
    if (!phone) await sleep(250);
    send(at, "pointerdown", x, y, PointerEvent, size); await sleep(60);
    mark(name); send(at, "pointerup", x, y); send(at, "click", x, y, MouseEvent);
  };
  const fits = (name) => { const over = document.documentElement.scrollWidth - innerWidth; mark("fits", name, over); if (over > 1) problems.push(`${name}: the page is ${over} px too wide`); };
  // The Mac takes the picture or turns the screen, then answers.
  const ask = async (wish) => (await (await say(wish)).json()).done;

  let tall = 0; // The height of the homepage before the manuscript was opened.
  async function open() {
    if (document.readyState !== "complete") await new Promise((go) => addEventListener("load", go, { once: true }));
    fits("homepage"); await ask({ picture: "homepage" });
    const seal = $("[data-skin-toggle]");
    await glide(to(seal), 500); await sleep(3000);
    mark("home"); tall = document.documentElement.scrollHeight;
    // The seal stops being busy in the very frame in which the roll sets off. Before that the manuscript is only being laid out behind the page.
    new MutationObserver((_, me) => { if (document.body.classList.contains("archive-entering") && !seal.hasAttribute("aria-busy")) { mark("moves"); me.disconnect(); } }).observe(seal, { attributes: true });
    await press("seal", seal);
    await until(() => phase() === "rest", 15000, "the manuscript did not open");
    mark("landed");
  }
  const bothStand = () => $(".ms-shelf.is-drawn") && $(".is-steaming");
  async function still() {
    await glide(to($(".ms-music"), 0.75), 400);
    await until(bothStand, 25000, "the shelf or the steam did not come");
    await until(() => !window.__wash.length || now() - window.__wash.at(-1)[0] > 1300, 8000); // The second after the colouring counts too.
    if (window.__wash.length && window.__wash.at(-1)[1] < 0.98) problems.push("the colouring did not finish");
    await sleep(700); mark("end");
  }
  async function use() {
    const shelf = $(".ms-shelf"), top = shelf.getBoundingClientRect().top + scrollY;
    await glide(Math.max(0, top - innerHeight + 130), 400); // The ledge above, and the head of the shelf.
    await sleep(500);
    await press("book", shelf); await until(() => layer("is-ready"), 25000, "the book did not open"); mark("book open");
    fits("book"); await ask({ picture: "book" }); await sleep(500);
    await press("back", $(".bookshelf__bar button")); await until(() => phase() === "rest", 9000, "the book did not go back"); mark("book back");
    await glide(to($(".ms-music")), 500);
    await until(bothStand, 25000, "the steam did not come"); await sleep(2500); await ask({ picture: "ledge" }); await sleep(500);
    const pen = $(".ms-pen"); if (!pen) throw new Error("the pen never came");
    const pressed = pen.getAttribute("aria-pressed");
    mark("pens"); await press("pen", pen); await sleep(1300);
    if (pen.getAttribute("aria-pressed") === pressed) problems.push("the pen did not answer");
    await press("pen", pen); await sleep(1300); mark("pens done");
    if (pen.getAttribute("aria-pressed") !== pressed) problems.push("the pen did not answer the second time");
    const g = $("[data-gramophone]"), box = () => $(".player.is-shown .records__sleeves, .records--card .records__sleeves");
    await press("records", g); await until(() => box()?.querySelector("button"), 8000, "the records did not come"); await sleep(1800); mark("records out");
    box().querySelector(".sleeves__step.is-after")?.click(); await sleep(900);
    const next = box().querySelector("button.is-out:not(.sleeves__step)") || [...box().querySelectorAll("button:not(.sleeves__step)")].at(-1);
    // Which record is on, by its title. That the music starts or stops is not another record.
    const song = () => $("[data-gramophone-caption]")?.textContent.split("\u00a0")[0].trim() || "", label = next.getAttribute("aria-label") || next.textContent, before = song();
    if (before && label.startsWith(before)) problems.push("no other record could be chosen");
    mark("record"); next.click();
    const changed = await until(() => song() && song() !== before && label.startsWith(song()), 3000); await sleep(3500); mark("record on");
    if (!changed) problems.push("the record did not change");
    await ask({ picture: "records" });
    $(".player.is-shown .player__close, .records--card .records__close")?.click(); await sleep(900);
    if (phone) {
      const wide = () => innerWidth > innerHeight, has = () => ["ms-ledge.is-live", "ms-shelf.is-drawn"].filter((c) => $(`.${c}`)).length;
      const had = has(); mark("turn");
      if (!(await ask({ turn: "side" }))) mark("not turned"); // This device cannot be turned by command.
      else if (!(await until(wide, 6000))) problems.push("the screen did not turn");
      else {
        await sleep(1800); fits("on its side"); await ask({ picture: "side" });
        await ask({ turn: "upright" }); if (!(await until(() => !wide(), 6000))) problems.push("the screen did not turn back");
        await sleep(1800); fits("upright again"); await ask({ picture: "upright" });
        if (has() < had) problems.push("something 3D was gone after the turn");
        mark("turned back");
      }
    }
    mark("end");
    // Rolled up from the shelf, which must leave nothing behind on the homepage.
    await glide(to(shelf), 500); await sleep(800);
    $("[data-roll-up]").click(); await until(() => phase() === "home", 9000, "the manuscript did not roll up"); await sleep(800);
    const after = document.documentElement.scrollHeight; mark("tall", tall, after);
    if (Math.abs(after - tall) > 2) problems.push("the homepage was not as long as before after rolling up");
  }
  (async () => {
    let failed = null;
    try { await open(); await (what === "use" ? use() : still()); } catch (e) { failed = e.message || String(e); mark("end"); }
    await say({ result: { what, failed, problems, said, marks, frames, seen, steps: window.__steps, wash: window.__wash, screen: [innerWidth, innerHeight, devicePixelRatio], agent: navigator.userAgent } });
  })();
})();
