// The cup of coffee in the manuscript: live steam (veil.js) over a picture, or over the 3D cup of
// assets/ledge/, which then puts this box where its rim is.
// This file says where the steam stands on the picture and when it moves.
import { veil } from "./veil.js?v=100";

const TOUCH = matchMedia("(hover: none)").matches; // On a phone each picture of the steam is made with less work.

// busy() says when something else on the page needs the screen to itself: the steam then waits as it is.
export function coffee(busy = () => false) {
  const cup = document.createElement("div");
  cup.className = "ms-coffee";
  cup.setAttribute("aria-hidden", "true");
  cup.innerHTML = '<img src="assets/ledge/still-cup.webp?v=100" width="411" height="329" draggable="false" alt=""><canvas></canvas>';
  const canvas = cup.querySelector("canvas"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  let steam = null, time = 0, on = false, seen = false, frame = 0, last = 0;

  // Thirty pictures a second are enough for steam. With reduced motion it stands still. What the coming pictures
  // need is worked out in small parts, more of them in the frames between two pictures, so no frame is long.
  let drawn = false;
  function tick(now) {
    frame = 0;
    if (!on || !seen || (drawn && calm.matches)) return;
    frame = requestAnimationFrame(tick);
    if (busy()) return;
    if (!steam) {
      steam = veil(canvas, { play: false, wait: true, plain: TOUCH });
    } else if (!drawn) {
      steam.work(0);
      if (!steam.ready(0)) return;
      steam.render(0);
      drawn = true;
      last = now;
      canvas.classList.add("is-steaming"); // It rises into sight (ledge.css).
    } else if (now - last < 31) {
      for (let i = 0; i < 3; i++) steam.work(time); // None is left for the frame that draws.
    } else {
      time += Math.min(now - last, 50) * 0.001; // After a wait it goes on from where it was.
      last = now;
      steam.render(time);
    }
  }
  function start() {
    if (on && seen && !frame) frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; start(); }).observe(cup);
  calm.addEventListener("change", start);
  // It steams only while the manuscript lies open and still: the roll has the screen to itself.
  return { cup, steam(yes) { on = yes; start(); } };
}
