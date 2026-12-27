// The cup of coffee in the manuscript: a picture (coffee.webp) and, over it, live steam (veil.js).
// This file says where the steam stands on the picture and when it moves.
import { veil } from "./veil.js?v=78";

// busy() says when something else on the page needs the screen to itself: the steam then waits as it is.
export function coffee(busy = () => false) {
  const cup = document.createElement("div");
  cup.className = "ms-coffee";
  cup.setAttribute("aria-hidden", "true");
  cup.innerHTML = '<img src="assets/img/manuscript/coffee.webp?v=78" width="480" height="384" draggable="false" alt=""><canvas></canvas>';
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let steam = null, time = 0, on = false, seen = false, frame = 0, last = 0;

  // Thirty pictures a second are enough for steam. With reduced motion it stands still.
  function tick(now) {
    frame = 0;
    if (!on || !seen) return;
    if (steam && calm.matches) return;
    frame = requestAnimationFrame(tick);
    if (now - last < 31 || busy()) return;
    // Made only once the page lies still: the first picture takes longest, and it comes with the making.
    if (!steam) {
      steam = veil(cup.querySelector("canvas"), { play: false });
      last = now;
      return;
    }
    time += Math.min(now - last, 50) * 0.001; // After a wait it goes on from where it was.
    last = now;
    steam.render(time);
  }
  function start() {
    if (on && seen && !frame) frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; start(); }).observe(cup);
  calm.addEventListener("change", start);
  // It steams only while the manuscript lies open and still: the roll has the screen to itself.
  return { cup, steam(yes) { on = yes; start(); } };
}
