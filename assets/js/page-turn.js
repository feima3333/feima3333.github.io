/* Swaps the site's own pages in place, so the gramophone plays on.
   gramophone.js loads this with the first play; until then links work as usual. */
const PAGES = ["index.html", "publications.html"];
const root = new URL("../../", import.meta.url);
const opened = '[data-skin-toggle][aria-busy], [data-skin="manuscript"]'; // The manuscript is there, or on its way.
const views = new Map();
let turn = 0;
let loadSeal;

function nameOf(href) {
  const url = new URL(href, location.href);
  const name = url.pathname.slice(root.pathname.length) || "index.html";
  const ours = url.origin === root.origin && url.pathname.startsWith(root.pathname);
  return ours && PAGES.includes(name) ? name : null;
}

function links() {
  return document.querySelector(".nav__links");
}

let shown = nameOf(location.href);
views.set(shown, { title: document.title, main: document.querySelector("main"), links: links(), y: scrollY });

function whenLoaded(element, place) {
  return new Promise(function (resolve, reject) {
    element.onload = resolve;
    element.onerror = reject;
    place.append(element);
  });
}

async function load(name) {
  const response = await fetch(new URL(name, root));
  if (!response.ok) throw new Error("No such page");
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  const here = new Set();
  for (const sheet of document.styleSheets) {
    try {
      if (sheet.href && sheet.cssRules.length) here.add(sheet.ownerNode?.dataset?.originalHref || sheet.href);
    } catch { /* Chrome can keep a sheet whose download failed, but will not show its rules. */ }
  }
  await Promise.all(
    [...page.querySelectorAll("link[rel=stylesheet]")]
      .map((sheet) => new URL(sheet.getAttribute("href"), root).href)
      .filter((href) => !here.has(href))
      .map((href) => whenLoaded(Object.assign(document.createElement("link"), { rel: "stylesheet", href }), document.head)),
  );
  return {
    title: page.title,
    main: document.adoptNode(page.querySelector("main")),
    links: document.adoptNode(page.querySelector(".nav__links")),
    y: 0,
    page,
  };
}

// The homepage brings the seal and the manuscript with it.
function settle(view) {
  const page = view.page;
  delete view.page;
  if (!page.body.dataset.skin || document.body.dataset.skin) return;
  document.querySelector("[data-gramophone]")?.takeDrawing?.(page.querySelector("[data-gramophone] svg.gramophone__art"));
  document.body.dataset.skin = page.body.dataset.skin;
  document.querySelector(".page").before(...[...page.body.children].filter((part) => part.id.startsWith("archive-")));
  const seal = page.querySelector("[data-skin-toggle]");
  document.querySelector(".footer__pair").append(seal);
  const address = new URL(page.querySelector('script[src*="skin-switch"]').getAttribute("src"), root).href;
  const job = {};
  loadSeal = () => window.yyRetry(job, async (src) => {
    const script = Object.assign(document.createElement("script"), { src });
    try {
      await whenLoaded(script, document.body);
      if (!seal.openManuscript) throw new Error("No manuscript seal");
      seal.removeEventListener("click", asked);
    } catch (error) {
      script.remove();
      throw error;
    }
  }, address);

  // A press while the script is on its way still opens the manuscript, if the reader stays here.
  let asking = null;
  async function asked() {
    if (seal.openManuscript || asking === turn) return;
    const id = (asking = turn), joined = Boolean(job.work);
    const here = () => id === turn && shown === "index.html";
    try {
      await loadSeal().catch(function (error) {
        if (!joined || !here()) throw error;
        return loadSeal();
      });
      if (here()) seal.openManuscript();
    } catch { /* A later press can ask again. */ }
    finally { if (asking === id) asking = null; }
  }
  seal.addEventListener("click", asked);
}

function show(name) {
  const old = views.get(shown);
  const view = views.get(name);
  if (view === old) return;
  old.main.replaceWith(view.main);
  links().replaceWith(view.links);
  document.title = view.title;
  shown = name;
  if (view.page) settle(view);
  if (name === "index.html") loadSeal?.().catch(function () {});
  const figure = view.main.querySelector("[data-transfer-figure]");
  if (figure) import("./transfer-figure.js?v=110").then((script) => script.mount(figure)).catch(function () {});
  const seal = document.querySelector("[data-skin-toggle]");
  if (seal) seal.style.display = name === "index.html" ? "" : "none";
}

function scrollToPlace(y, hash) {
  const target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (target && target.matches("details")) target.open = true;
  if (target) target.scrollIntoView({ behavior: "instant" });
  else scrollTo({ top: y, behavior: "instant" });
}

async function go(url, back) {
  const name = nameOf(url);
  const id = ++turn;
  if (!back && name !== shown) document.dispatchEvent(new Event("page-turn")); // skin-switch.js stops opening.
  try {
    if (!views.has(name)) {
      const view = await load(name);
      if (id !== turn || (!back && document.querySelector(opened))) return; // Asked for since.
      if (!views.has(name)) views.set(name, view);
    }
  } catch {
    if (id !== turn || (!back && document.querySelector(opened))) return;
    back ? location.reload() : location.assign(url);
    return;
  }
  // A link starts at the top of the page; Back returns to where the reader was.
  const y = back ? views.get(name).y : 0;
  if (!back && url.href !== location.href) history.pushState(null, "", url);
  show(name);
  scrollToPlace(y, back ? "" : url.hash);
  if (!back) {
    const main = views.get(name).main;
    main.tabIndex = -1;
    main.style.outline = "none";
    main.focus({ preventScroll: true });
  }
}

addEventListener("scroll", function () {
  const skin = document.body.dataset.skin;
  if (nameOf(location.href) === shown && (!skin || skin === "standard")) views.get(shown).y = scrollY;
}, { passive: true });

document.addEventListener("click", function (event) {
  const link = event.target.closest && event.target.closest("a[href]");
  const skin = document.body.dataset.skin;
  if (
    !link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
    event.shiftKey || event.altKey || link.target || link.getAttribute("href").startsWith("#") ||
    (skin && skin !== "standard") || !nameOf(link.href)
  )
    return;
  event.preventDefault();
  go(new URL(link.href), false);
});

// Before the listener in skin-switch.js, which needs the homepage in place.
addEventListener("popstate", function () {
  const name = nameOf(location.href);
  if (!name) return;
  if (name !== shown) go(new URL(location.href), true);
  else turn++;
}, true);
