// Keep each download until it fails. A fresh address on retry also skips a stored failure.
window.yyRetry = function (job, load, address) {
  if (job.work) return job.work;
  if (address && job.missed) {
    const url = new URL(address, document.baseURI);
    url.searchParams.set("again", job.missed);
    address = url.href;
  }
  const work = (job.work = load(address).catch(function (error) {
    if (job.work === work) {
      job.work = null;
      job.missed = (job.missed || 0) + 1;
    }
    throw error;
  }));
  return work;
};

/* A small gramophone at the lower right, which can be dragged. Nothing is downloaded or played until it is clicked.
   A click plays, and opens the records; everything else is done there. */
(function () {
  "use strict";

  const button = document.querySelector("[data-gramophone]");
  if (!button || typeof Audio === "undefined") return;

  // Every file opens with 0.6 s of silence, the time the needle takes to drop.
  const records = [
    ["the-swan", "The Swan", "Saint-Sa\u00ebns", "Hans Kindler, 1916", 163],
    ["bach-largo", "Largo for Two Violins", "Bach", "Kreisler & Zimbalist, 1915", 283],
    ["first-arabesque", "First Arabesque", "Debussy", "Ada Sassoli, 1920", 188],
    ["mazurka", "Mazurka in C-sharp Minor", "Chopin", "Sergei Rachmaninoff, 1923", 111],
    ["marche-miniature", "Marche Miniature", "Tchaikovsky", "Boston Symphony, 1917", 124],
    ["scherzo", "Scherzo", "Tchaikovsky", "Jascha Heifetz, 1919", 180],
    ["cello-prelude", "Prelude in C", "Bach", "Pablo Casals, 1915", 217],
    // Blues and jazz go by the player, so the last name is the one on the sleeve.
    ["st-louis-blues", "St. Louis Blues", "W. C. Handy", "Bessie Smith & Louis Armstrong, 1925", 190, "Bessie Smith"],
    ["tin-roof-blues", "Tin Roof Blues", "Roppolo et al.", "New Orleans Rhythm Kings, 1923", 171, "Rhythm Kings"],
    ["35th-street-blues", "35th Street Blues", "Charles Levy", "Jelly Roll Morton, 1924", 151, "Jelly Roll Morton"],
  ].map(function (r) {
    return {
      name: r[0],
      src: "assets/audio/" + r[0] + ".mp3",
      title: r[1],
      composer: r[2],
      by: r[3].replace(", ", ",\u00a0"),
      length: r[4],
      front: r[5] || r[2],
    };
  });
  const SOURCES = "assets/audio/SOURCES.txt";
  let track = records[0];
  const VOLUME = 0.55;
  // The records show what is playing; this says it to a screen reader.
  const caption = document.createElement("p");
  caption.className = "sr-only";
  caption.dataset.gramophoneCaption = "";
  caption.setAttribute("aria-live", "polite");
  document.body.append(caption);
  const phone = window.matchMedia("(max-width: 640px)");
  const narrow = window.matchMedia("(max-width: 1459px)");
  let audio = null;
  let fade = 0;

  // The look is CSS only, driven by data-state:
  // idle, loading (record turns, arm waits above it), playing (needle down), paused.
  function show(state) {
    const on = state === "loading" || state === "playing";
    button.dataset.state = state;
    follow();
    document.querySelectorAll(".records__toggle").forEach(word);
    caption.textContent =
      state === "error"
        ? "The record would not play"
        : on || state === "paused"
          ? track.title + "\u00a0— " + track.by
          : "";
  }

  // On the homepage and the publications page it can be dragged, and it stays where it
  // is put. Where the margin is narrow, or once moved, it has a patch of paper behind it.
  const KEY = "yy-gramophone";
  const EDGE = 4; // Pixels kept between it and the edge of the screen.
  let spot = null; // Distances from the right and lower edges; null is its own place.
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    if (kept && isFinite(kept.right) && isFinite(kept.bottom)) spot = kept;
  } catch { /* Storage may be closed. */ }

  function place() {
    const loose = Boolean(spot) || narrow.matches;
    const wide = document.documentElement.clientWidth;
    const high = window.innerHeight;
    const keep = (value, most) => Math.max(EDGE, Math.min(value, most - EDGE)) + "px";
    button.classList.toggle("is-loose", loose);
    button.style.right = spot ? keep(spot.right, wide - button.offsetWidth) : "";
    button.style.bottom = spot ? keep(spot.bottom, high - button.offsetHeight) : "";
  }

  // The keyboard's place is marked only when it was reached by keyboard, not when Escape has closed the list.
  let keyed = false;
  let pointed = false; // A click can leave keyboard focus on the same button.
  document.addEventListener("keydown", function (event) {
    pointed = false;
    shelf?.classList.remove("by-pointer");
    if (event.key === "Tab") keyed = true;
  }, true);
  document.addEventListener("pointerdown", function () {
    pointed = true;
    shelf?.classList.add("by-pointer");
    keyed = false;
    button.classList.remove("is-keyed");
  }, true);
  button.addEventListener("focus", () => button.classList.toggle("is-keyed", keyed));
  button.addEventListener("blur", () => button.classList.remove("is-keyed"));

  function cross(name, close) {
    const shut = document.createElement("button");
    shut.type = "button";
    shut.className = "records__close";
    shut.setAttribute("aria-label", name);
    shut.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    shut.addEventListener("click", close);
    return shut;
  }
  // Pause, or play from the same place, in the card of records.
  function word(one) {
    const state = button.dataset.state;
    const on = state === "loading" || state === "playing";
    one.querySelector("path").setAttribute("d", on ? "M4 2.5v11M10 2.5v11" : "M3.5 2.5l8 5.5-8 5.5z");
    one.lastChild.textContent = on ? "Pause" : state === "error" ? "It would not play. Try again" : "Play";
  }
  function switcher() {
    const one = document.createElement("button");
    one.type = "button";
    one.className = "records__toggle";
    one.innerHTML = '<svg viewBox="0 0 14 16" aria-hidden="true"><path/></svg><span></span>';
    word(one);
    one.addEventListener("click", () => toggle());
    return one;
  }

  let held = null;
  button.addEventListener("pointerdown", function (event) {
    if (event.button || !event.isPrimary || button.closest("#manuscript")) return;
    const box = button.getBoundingClientRect();
    held = { x: event.clientX, y: event.clientY, box: box, slack: event.pointerType === "mouse" ? 4 : 8, moved: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointermove", function (event) {
    if (!held || !event.isPrimary) return;
    const x = event.clientX - held.x;
    const y = event.clientY - held.y;
    if (!held.moved) {
      if (Math.hypot(x, y) < held.slack) return;
      held.moved = true;
      button.classList.add("is-held");
      putAway();
    }
    spot = {
      right: document.documentElement.clientWidth - held.box.right - x,
      bottom: window.innerHeight - held.box.bottom - y,
    };
    place();
  });
  function drop() {
    if (!held || !held.moved) return void (held = null);
    button.classList.remove("is-held");
    // Near its own place it slips back into it.
    const box = button.getBoundingClientRect();
    const here = { right: document.documentElement.clientWidth - box.right, bottom: window.innerHeight - box.bottom };
    spot = null;
    place();
    const home = button.getBoundingClientRect();
    if (Math.hypot(home.left - box.left, home.top - box.top) > 24) spot = here;
    place();
    try {
      if (spot) localStorage.setItem(KEY, JSON.stringify(spot));
      else localStorage.removeItem(KEY);
    } catch { /* It is then only kept until the page closes. */ }
    window.setTimeout(() => (held = null)); // After the click that ends the drag.
  }
  button.addEventListener("pointerup", drop);
  button.addEventListener("pointercancel", drop);
  button.addEventListener("click", function () {
    if (held && held.moved) return; // It was dragged.
    if (engraving.missed && !engraving.work) tryDrawing();
    if (shelf || open) return putAway();
    const state = button.dataset.state;
    if (state !== "loading" && state !== "playing") play();
    unfold();
  });
  button.addEventListener("dragstart", (event) => event.preventDefault());
  // On another screen the canvases may need more pixels even if the window is just as wide.
  let ratio = window.devicePixelRatio;
  window.addEventListener("resize", () => {
    ratio = window.devicePixelRatio;
    place();
    if (shelf) placeCard(shelf);
  });
  function watchScale() {
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener("change", function () {
      watchScale();
      if (ratio !== window.devicePixelRatio) window.dispatchEvent(new Event("resize"));
    }, { once: true });
  }
  watchScale();

  // Phones only: in the manuscript the record follows the reader away from the
  // gramophone while it plays, and a tap on it opens a small player.
  let offstage = false;
  let lingering = 0;
  let open = false;
  let asked = false; // Opened from the gramophone, so it stays when the gramophone is in view.
  let ui = null;

  function follow() {
    const state = button.dataset.state;
    const on = state === "loading" || state === "playing";
    const away = offstage && phone.matches;
    if (!phone.matches || (!away && !asked)) open = asked = false;
    if (!shelf) button.setAttribute("aria-expanded", String(open));
    if (!ui && !open && !(away && on)) return;
    if (!ui) ui = build();
    // After a stop the record rests for a moment before it leaves.
    if (on) {
      window.clearTimeout(lingering);
      lingering = 0;
    } else if (ui.record.classList.contains("is-shown") && !lingering) {
      lingering = window.setTimeout(function () {
        lingering = 0;
        ui.record.classList.remove("is-shown");
      }, 900);
    }
    if (on || open || !away) ui.record.classList.toggle("is-shown", on && away && !open);
    ui.player.classList.toggle("is-shown", open);
    ui.show(open);
    ui.record.dataset.state = ui.player.dataset.state = state;
    ui.record.setAttribute("aria-expanded", String(open));
    ui.toggle.setAttribute("aria-label", on ? "Pause" : "Play");
    ui.record.setAttribute("aria-label", track.title + ", open player");
    ui.title.textContent = track.title;
    ui.by.textContent = state === "error" ? "The record would not play" : track.by;
    progress();
  }

  function clock(seconds) {
    const s = Math.floor(seconds);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function progress() {
    if (!ui || !open) return;
    const length = (audio && audio.duration) || track.length;
    const at = audio ? audio.currentTime : 0;
    ui.seek.max = String(Math.floor(length));
    ui.seek.value = String(Math.floor(at));
    ui.seek.disabled = !audio;
    ui.seek.style.setProperty("--at", (at / length) * 100 + "%");
    ui.seek.setAttribute("aria-valuetext", clock(at) + " of " + clock(length));
    ui.now.textContent = clock(at);
    ui.end.textContent = clock(length);
  }

  // The records: in a card beside the gramophone, or in the phone's player.
  function list() {
    const box = document.createElement("div");
    const sources = document.createElement("a");
    box.className = "records";
    box.innerHTML = '<div class="records__sleeves"></div>';
    sources.href = SOURCES;
    sources.target = "_blank";
    sources.rel = "noopener";
    sources.textContent = "Sources";
    box.append(sources);
    return box;
  }

  // They stand in their sleeves (sleeves.js), which load with the first opening.
  let sleeves = null; // a promise of what draws them
  const drawer = () => {
    if (button.retrySleeves) button.retrySleeves(); // A hand can reach the records before the rehearsal ends.
    return import("../sleeves/sleeves.js?v=109");
  };
  const prepare = (soon, unseen) => drawer().then((m) => m.prepare(records, soon, unseen)).catch(() => {});
  // A hand near the gramophone is reason enough to have them ready.
  ["pointerenter", "focus"].forEach(function (type) {
    button.addEventListener(type, () => prepare(true), { once: true });
  });
  // But making them can hold up the page for half a second, under the pointer or before the first record. So they are
  // made once the page has loaded, while it is left alone. A finger comes without warning. With a mouse the manuscript
  // is drawn beforehand on the homepage (skin-switch.js), and this waits for that.
  const saver = navigator.connection && navigator.connection.saveData;
  const small = navigator.deviceMemory && navigator.deviceMemory < 4;
  if (!saver && !small)
    window.addEventListener("load", function () {
      if (window.matchMedia("(any-pointer: coarse)").matches) return prepare(false);
      // Then the card is drawn once too, all but clear.
      const unseen = phone.matches ? null : () => ({ box: card(), disc: turntable() });
      if (!document.querySelector("[data-skin-toggle]")) return prepare(false, unseen);
      new PerformanceObserver((list) => list.getEntriesByName("rehearsal over").length && prepare(false, unseen)).observe({ type: "mark", buffered: true });
    });
  function seat(box, disc) {
    if (sleeves) return;
    const stage = box.querySelector(".records__sleeves");
    const mine = (sleeves = drawer()
      .then(function (m) {
        if (mine !== sleeves) return null;
        stage.querySelector("ol")?.remove();
        box.classList.remove("is-list");
        return m.createSleeves(stage, {
          records: records,
          current: records.indexOf(track),
          target: function () {
            const at = disc.getBoundingClientRect();
            return at.width ? at : null;
          },
          choose: function (i) {
            if (records[i] !== track) change("sleeves");
            choose(records[i]);
          },
          landed: () => land("sleeves"),
        });
      })
      .catch(function (error) {
        console.info("The records are shown as a list.", error);
        if (mine !== sleeves) return null;
        stage.replaceChildren(rows());
        box.classList.add("is-list");
        return null;
      }));
    mine.then(function (made) {
      if (made && mine !== sleeves) made.destroy();
    });
  }
  function unseat() {
    if (!sleeves) return;
    land("sleeves");
    sleeves.then((made) => made && made.destroy());
    sleeves = null;
  }

  // The old record leaves, the new one comes down, the arm swings back, and then there is music.
  let changing = 0, source = null;
  function change(from) {
    source = from;
    button.dataset.changing = "";
    window.clearTimeout(changing);
    changing = window.setTimeout(land, 4000);
    // Each choice takes another player: on an iPhone the one in use can end a new record at once.
    const old = audio;
    create();
    if (!old) return;
    old.pause();
    old.removeAttribute("src");
    old.load();
    spare.push(old);
  }
  function land(from = source) {
    if (from !== source || !("changing" in button.dataset)) return;
    window.clearTimeout(changing);
    delete button.dataset.changing;
    changing = window.setTimeout(function () {
      changing = 0;
      mark();
      if (audio && button.dataset.state === "loading") play(); // Unless it was paused on the way.
    }, 480);
  }

  // For the box of records on the ledge in the manuscript (assets/ledge/crate.js). pick() is called inside the click, and
  // is true when a record is to come: landed() says that it lies on the turntable.
  button.records = {
    list: records,
    current: () => records.indexOf(track),
    heard: () => ({ name: track.name, at: audio ? audio.currentTime : 0 }), // For its sound (gramophone-sound.js).
    pick: function (i) {
      const other = records[i] !== track;
      if (other) change("box");
      choose(records[i]);
      return other;
    },
    landed: () => land("box"),
    // The list, without a record being put on. Pressed again, it goes.
    open: function () {
      if (shelf || open) return putAway();
      unfold();
    },
  };

  // Without the sleeves: plain rows.
  function rows() {
    const rows = document.createElement("ol");
    records.forEach(function (record) {
      const row = document.createElement("li");
      const pick = document.createElement("button");
      const title = document.createElement("span");
      const by = document.createElement("small");
      pick.type = "button";
      title.textContent = record.title;
      by.textContent = record.composer + " · " + record.by;
      pick.append(title, " ", by);
      pick.addEventListener("click", () => choose(record));
      row.append(pick);
      rows.append(row);
    });
    window.setTimeout(mark);
    return rows;
  }

  function mark() {
    if (sleeves) sleeves.then((made) => made && made.update({ current: records.indexOf(track) }));
    document.querySelectorAll(".records ol").forEach(function (rows) {
      [...rows.children].forEach(function (row, i) {
        if (records[i] === track) row.firstChild.setAttribute("aria-current", "true");
        else row.firstChild.removeAttribute("aria-current");
      });
    });
  }

  let shelf = null;
  function unshelve(refocus) {
    if (!shelf) return;
    unseat();
    shelf.remove();
    shelf = null;
    button.setAttribute("aria-expanded", "false");
    if (refocus) button.focus({ preventScroll: true });
  }
  // The card or the player, whichever is out. The music goes on.
  function putAway() {
    unshelve();
    if (!open) return;
    open = asked = false;
    follow();
  }

  function placeCard(shelf) {
    if (button.closest("#manuscript")) return;
    const box = button.getBoundingClientRect();
    const wide = document.documentElement.clientWidth;
    const left = box.left + box.width / 2 > wide / 2;
    shelf.style.left = left ? "auto" : Math.min(box.right + 8, wide - shelf.offsetWidth - 8) + "px";
    shelf.style.right = left ? Math.min(wide - box.left + 8, wide - shelf.offsetWidth - 8) + "px" : "auto";
    // Where there is no room beside it, the card stands above it or below.
    const beside = (left ? box.left : wide - box.right) >= shelf.offsetWidth + 16;
    const above = !beside && box.top >= shelf.offsetHeight + 16;
    const low = window.innerHeight - (beside ? box.bottom : above ? box.top - 8 : box.bottom + 8 + shelf.offsetHeight);
    shelf.style.bottom = Math.max(8, Math.min(low, window.innerHeight - shelf.offsetHeight - 8)) + "px";
  }
  // The card in its place.
  function card() {
    const shelf = list();
    shelf.prepend(cross("Close the list of records", () => unshelve(true)));
    shelf.lastChild.before(switcher());
    shelf.classList.add("records--card");
    shelf.classList.toggle("by-pointer", pointed);
    shelf.setAttribute("role", "group");
    shelf.setAttribute("aria-label", "Records");
    button.after(shelf);
    placeCard(shelf);
    return shelf;
  }
  // The still picture has the same landing place, measured in the engraving's units.
  const stillDisc = {
    getBoundingClientRect() {
      const { left, top, width, height } = button.querySelector(".gramophone__art").getBoundingClientRect();
      const one = Math.min(width / 184, height / 269);
      return new DOMRect(left + (width - 184 * one) / 2 + 41.88 * one,
        top + (height - 269 * one) / 2 + 163.64 * one, 80 * one, 33.8 * one);
    },
  };
  const turntable = () => button.parentNode.querySelector(".ms-ledge__disc") || button.querySelector(".gr") || stillDisc;

  function unfold() {
    if (phone.matches) {
      open = asked = true;
      follow();
      ui.toggle.focus({ preventScroll: true });
      return;
    }
    shelf = card();
    button.setAttribute("aria-expanded", "true");
    seat(shelf, turntable());
  }

  button.setAttribute("aria-expanded", "false");
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (shelf) unshelve(shelf.contains(document.activeElement));
    else if (open) putAway();
  });
  // Among the sleeves, Enter plays the one that is out and the space bar pauses.
  ["keydown", "keyup"].forEach(function (type) {
    document.addEventListener(type, function (event) {
      const at = document.activeElement;
      if (event.key !== " " || !(shelf || open) || !(at === document.body || at.closest(".sleeves"))) return;
      event.preventDefault();
      if (type === "keydown" && !event.repeat) toggle();
    });
  });
  document.addEventListener("pointerdown", function (event) {
    if ([button, shelf, ui && ui.player, ui && ui.record].some((part) => part && part.contains(event.target))) return;
    putAway();
  });
  phone.addEventListener("change", () => unshelve());
  // Sent before it moves to the other skin (manuscript.js). A record that was on its way there is on it here.
  button.addEventListener("carry", function () {
    putAway();
    land();
  });

  function build() {
    // The grooves turn; the light on them stays where it is.
    const grooves = [45, 41, 37, 33, 29, 25]
      .map(function (r, i) {
        return '<circle r="' + r + '" stroke-dasharray="' + (58 + i * 7) + " 2 " + (31 - i * 2) + ' 2" stroke-width="' + (i % 2 ? 1 : 1.5) + '"/>';
      })
      .join("");
    const disc =
      '<span class="disc" aria-hidden="true"><svg class="disc__turn" viewBox="-52 -52 104 104"><circle class="disc__paper" r="50"/><g class="disc__groove">' +
      grooves +
      '</g><circle class="disc__label" r="19"/><path class="disc__mark" d="M-11-6h22M-8-10h16M-8 8h16M-5 12h10"/><circle class="disc__hole" r="2.4"/></svg>' +
      '<svg class="disc__light" viewBox="-52 -52 104 104"><path d="M12.1-20.9L22.9-39.6A45.7 45.7 0 0 1 35-29.4L18.5-15.5ZM-12.1 20.9L-22.9 39.6A45.7 45.7 0 0 1-35 29.4L-18.5 15.5Z"/></svg></span>';

    const record = document.createElement("button");
    record.type = "button";
    record.className = "record";
    record.innerHTML = disc;

    const player = document.createElement("div");
    player.className = "player";
    player.setAttribute("role", "group");
    player.setAttribute("aria-label", "Music player");
    player.innerHTML =
      disc +
      '<div class="player__text"><p class="player__title"></p><p class="player__by"></p></div>' +
      '<button type="button" class="player__toggle"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="player__play" d="M8 5l11 7-11 7z"/><path class="player__pause" d="M8 5v14M16 5v14"/></svg></button>' +
      '<button type="button" class="player__close" aria-label="Close player"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>' +
      '<div class="player__time"><span></span><input type="range" min="0" step="1" aria-label="Position"><span></span></div>';
    const box = list();
    player.append(box);
    document.body.append(record, player);

    const times = player.querySelectorAll(".player__time span");
    const parts = {
      record: record,
      player: player,
      title: player.querySelector(".player__title"),
      by: player.querySelector(".player__by"),
      toggle: player.querySelector(".player__toggle"),
      seek: player.querySelector("input"),
      now: times[0],
      end: times[1],
    };
    function close() {
      open = asked = false;
      follow();
      (record.classList.contains("is-shown") ? record : button).focus({ preventScroll: true });
    }
    record.addEventListener("click", function () {
      open = true;
      follow();
      parts.toggle.focus({ preventScroll: true });
    });
    parts.toggle.addEventListener("click", toggle);
    parts.seek.addEventListener("input", function () {
      if (audio) audio.currentTime = Number(parts.seek.value);
      sought = true; // Its end may now be near.
      progress();
    });
    player.querySelector(".player__close").addEventListener("click", close);
    player.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
    parts.show = function (on) {
      if (on) seat(box, player.querySelector(".disc"));
      else if (!shelf) unseat();
    };
    return parts;
  }

  phone.addEventListener("change", function () {
    follow();
    place();
  });
  if ("IntersectionObserver" in window)
    new IntersectionObserver(function (entries) {
      offstage = !entries[entries.length - 1].isIntersecting;
      follow();
    }).observe(button);

  // After a reload, Back can still reach a page that was swapped in: load it.
  let turning = false;
  const file = () => location.pathname.replace(/index\.html$/, "");
  const loaded = file();
  window.addEventListener("popstate", function () {
    if (!turning && file() !== loaded) location.reload();
  });

  let begun = 0; // When this record was first heard.
  let sought = false; // Whether someone has moved to another place in it.
  let tries = 0;
  // An iPhone or an iPad lets a player sound only once it was loaded or started inside a tap, and the end of a drag is
  // not a tap. So every tap here gets three ready, and a record that was dragged to the front takes one of them.
  let spare = [];
  document.addEventListener("click", function (event) {
    const still = !shelf && !open && event.target.matches?.(".ms-ledge__crate");
    if (still || [button, shelf, ui && ui.player].some((part) => part && part.contains(event.target))) spare = [fresh(), fresh(), fresh()];
  }, true);
  function create() {
    begun = 0;
    sought = false;
    tries = 0;
    audio = spare.shift() || fresh();
    audio.src = track.src;
    // From now on the site's own pages are swapped in place, so the music goes on.
    import("./page-turn.js?v=109").then(function () {
      turning = true;
    }, function () {});
  }
  function fresh() {
    const mine = new Audio();
    mine.preload = "none";
    mine.load();
    const on = (type, act) => mine.addEventListener(type, () => mine === audio && act());
    on("playing", function () {
      if (changing) return;
      begun = begun || performance.now();
      if (button.dataset.state === "loading") show("playing");
    });
    on("waiting", function () {
      if (button.dataset.state === "playing") show("loading");
    });
    // The next record follows; after the last one the first is back on, at rest.
    // An iPhone can say "ended" as a record goes on, before it knows its length: that is not
    // the end. The record stays on, and is started again if it has stopped.
    on("ended", function () {
      const state = button.dataset.state;
      if (changing || (state !== "loading" && state !== "playing")) return; // It came to its end while it was being paused.
      const early = !sought && (!begun || performance.now() - begun < 3000);
      if (early || !(mine.duration > 0) || mine.currentTime + 1 < mine.duration) {
        if (!mine.ended && !mine.paused) return;
        if (tries++ > 2) return show("paused");
        show("loading");
        window.setTimeout(function () {
          if (mine === audio && !changing && button.dataset.state === "loading") play();
        }, 300);
        return;
      }
      const next = records[records.indexOf(track) + 1];
      put(next || records[0]);
      if (next) play();
      else {
        show("idle");
        metadata();
      }
    });
    // Headphones unplugged, a phone call, or the system media keys.
    on("pause", function () {
      if (audio.ended || changing) return;
      if (button.dataset.state === "playing") return show("paused");
      // While it loads this can also be the false end of above, after which it is started again.
      window.setTimeout(function () {
        if (mine === audio && mine.paused && !changing && button.dataset.state === "loading") show("paused");
      }, 600);
    });
    on("play", function () {
      const state = button.dataset.state;
      if ((state === "paused" || state === "idle") && !mine.paused) show("loading");
    });
    on("timeupdate", function () {
      // Safari does not always say "playing" again after a wait.
      if (button.dataset.state === "loading" && !audio.paused && !audio.seeking && audio.readyState > 2) show("playing");
      progress();
    });
    on("durationchange", progress);
    on("error", fail);
    return mine;
  }

  function fail() {
    window.clearInterval(fade);
    audio = null;
    show("error");
  }

  function put(record) {
    track = record;
    begun = 0;
    sought = false;
    tries = 0;
    if (audio) audio.src = track.src;
    mark();
    // Its label has a colour of its own.
    drawer().then(function (m) {
      if (record === track) button.style.setProperty("--label", m.LABELS[records.indexOf(record)]);
    }, function () {});
  }

  function choose(record) {
    if (record !== track || !audio) put(record);
    play();
  }

  function skip(by) {
    choose(records[(records.indexOf(track) + by + records.length) % records.length]);
  }

  // Next and previous on a keyboard, headphones or a lock screen.
  if ("mediaSession" in navigator)
    [["previoustrack", -1], ["nexttrack", 1]].forEach(function (key) {
      try {
        navigator.mediaSession.setActionHandler(key[0], function () {
          if (audio) skip(key[1]);
        });
      } catch { /* Not every browser knows these keys. */ }
    });

  function play() {
    window.clearInterval(fade);
    if (!audio) create();
    const current = audio;
    current.volume = VOLUME;
    show("loading");
    // Clicked again before the fade had ended: the music never stopped.
    if (!changing && !current.paused && current.readyState > 2) show("playing");
    const started = current.play();
    if (started)
      started.catch(function (error) {
        // A quick second click rejects play() with AbortError: not a failure.
        if (current !== audio || error.name === "AbortError") return;
        // The browser wants another click: the record stays on, at rest.
        if (error.name === "NotAllowedError") show("paused");
        else fail();
      });
    // While the record is on its way, the click only earns the right to play; land() starts it.
    if (changing) current.pause();
    metadata();
  }

  function metadata() {
    if ("mediaSession" in navigator && window.MediaMetadata)
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.composer + " · " + track.by,
      });
  }

  function stop(ms) {
    const state = button.dataset.state;
    if (!audio || (state !== "loading" && state !== "playing")) return;
    window.clearInterval(fade);
    show("paused");
    const current = audio;
    const from = performance.now();
    if (!ms || current.paused) return current.pause();
    // iOS ignores volume changes, so there it simply stops at the end of the fade.
    fade = window.setInterval(function () {
      const left = 1 - (performance.now() - from) / ms;
      if (left > 0) current.volume = VOLUME * left;
      else {
        window.clearInterval(fade);
        current.pause();
        current.volume = VOLUME;
      }
    }, 20);
  }

  function toggle() {
    const state = button.dataset.state;
    if (state === "loading" || state === "playing") stop(220);
    else play();
  }

  // The war horn asks for silence.
  document.addEventListener("horn", function () {
    stop(300);
  });
  window.addEventListener("pagehide", function () {
    stop(0);
  });

  // The drawing is kept in the homepage only; other pages borrow it.
  const engraving = {};
  function takeDrawing(drawing) {
    if (!drawing?.querySelector(".gr") || !drawing.querySelector(".ga")) return false;
    const art = button.querySelector(".gramophone__art");
    if (button.isConnected && !art.firstElementChild) {
      art.replaceWith(drawing);
      button.dispatchEvent(new Event("engraving"));
    }
    return true;
  }
  function draw() {
    if (button.querySelector(".gramophone__art").firstElementChild) return Promise.resolve();
    return window.yyRetry(engraving, async function (url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error("No homepage");
      const home = new DOMParser().parseFromString(await response.text(), "text/html");
      const drawing = home.querySelector("[data-gramophone] svg.gramophone__art");
      if (!takeDrawing(drawing)) throw new Error("No gramophone drawing");
    }, "index.html");
  }

  function drawn() {
    window.removeEventListener("online", tryDrawing);
    button.hidden = false;
  }
  // A page turn can bring the drawing itself, even if borrowing it failed.
  button.takeDrawing = function (drawing) {
    if (takeDrawing(drawing)) drawn();
  };
  function tryDrawing() {
    draw().then(drawn, function () {
      // The still picture already has the button's place and can be played now.
      button.hidden = false;
      if (!button.querySelector(".gramophone__art").firstElementChild) window.addEventListener("online", tryDrawing, { once: true });
    });
  }

  show("idle");
  place();
  tryDrawing();
})();
