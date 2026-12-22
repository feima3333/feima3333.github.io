/* theme.js — letterpress site theme toggle.
 * The page sets the initial theme before the first paint.
 * State: "light" | "dark", persisted to localStorage key "yy-theme", default "light".
 */
(function () {
  "use strict";

  var STORAGE_KEY = "yy-theme";
  var root = document.documentElement;

  function store(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      /* ignore (private mode, etc.) */
    }
  }

  var current = root.dataset.theme === "dark" ? "dark" : "light";

  function apply(theme) {
    if (theme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    current = theme;
    // Button label shows the theme it will switch TO.
    var label = theme === "dark" ? "Light" : "Dark";
    var els = document.querySelectorAll("[data-theme-label]");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = label;
    }
  }

  function toggle() {
    var next = current === "dark" ? "light" : "dark";
    apply(next);
    store(next);
  }

  // Wire up the toggle button(s) once the DOM is ready.
  function wire() {
    apply(current); // ensure labels are set now that the button exists
    var btns = document.querySelectorAll("[data-theme-toggle]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", toggle);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }

  // Follow a change made on another page (Back from cache) or in another tab.
  function sync() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) apply(saved === "dark" ? "dark" : "light");
    } catch (e) {
      /* ignore (private mode, etc.) */
    }
  }
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) sync();
  });
  window.addEventListener("storage", function (event) {
    if (event.key === STORAGE_KEY) sync();
  });

  // Expose for potential reuse on other pages.
  window.yyTheme = { apply: apply, toggle: toggle, current: function () { return current; } };
})();
