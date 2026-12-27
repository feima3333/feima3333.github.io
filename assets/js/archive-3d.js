// The scroll of the first days of this site, which is gone. A browser can still bring back a page from then that asks for
// this file, and would say "Archive unavailable". Once its seal has been pressed, the page of today takes its place and
// opens the manuscript (skin-switch.js). The old page may ask for this file long before that, and is then left alone.
const seal = document.querySelector("[data-skin-toggle]"), busy = () => seal.hasAttribute("aria-busy");
const pressed = () => busy() || new Promise((go) => {
  const watch = new MutationObserver(() => { if (busy()) { watch.disconnect(); go(); } });
  watch.observe(seal, { attributes: true, attributeFilter: ["aria-busy"] });
});
try {
  while (Date.now() - Number(sessionStorage.getItem("archive-renewed")) > 600000) {
    await pressed();
    if (!(await fetch(location.href, { cache: "reload", signal: AbortSignal.timeout(5000) })).ok) break;
    if (!busy()) continue; // Escape, meanwhile.
    sessionStorage.setItem("archive-renewed", String(Date.now()));
    if (new URL(location.href).searchParams.get("skin") !== "scroll") sessionStorage.setItem("archive-open", "1");
    location.reload();
    await new Promise(() => {}); // The old page has nothing more to do.
  }
} catch {
  // Without a connection the old page stays as it is.
}
export {};
