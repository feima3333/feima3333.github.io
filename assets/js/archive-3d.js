// The scroll of the first days of this site, which is gone. A browser can still bring back a page from then that asks for
// this file, and would say "Archive unavailable". It gets the page of today instead.
try {
  if (!sessionStorage.getItem("archive-renewed")) {
    const url = new URL(location.href);
    if (document.querySelector("[data-skin-toggle][aria-busy]")) url.searchParams.set("skin", "scroll"); // It was asked for.
    if ((await fetch(url.href, { cache: "reload" })).ok) {
      sessionStorage.setItem("archive-renewed", String(Date.now()));
      history.replaceState(null, "", url.href);
      location.reload();
      await new Promise(() => {}); // The old page has nothing more to do.
    }
  }
} catch {
  // Without a connection the old page stays as it is.
}
export {};
