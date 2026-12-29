// The war horn in the manuscript. It sounds once per click, never by itself.
import { ART } from "./horn-art.js?v=109";

const SOUND = "assets/audio/war-horn.mp3"; // Opens with 0.2 s of silence while the horn is raised.
const VOLUME = 0.75;
// Seconds into the file: the call ends and the drums take over; just after their last blow.
const DRUMS = 5.29, LAST = 18;

export function createHorn() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "horn";
  button.innerHTML = ART;
  let audio = null, fade = 0, timers = [];

  // The look is CSS only: data-state is idle, blowing (the call) or drums.
  function show(state) {
    button.dataset.state = state;
    button.setAttribute("aria-label", state === "idle" ? "Blow the horn" : "Silence the horn");
  }
  function rest() {
    timers.forEach(clearTimeout);
    timers = [];
    show("idle");
  }
  rest();

  // Fetched when the manuscript has opened, so the first click answers at once.
  function ready() {
    if (audio) return;
    const sound = audio = new Audio();
    sound.preload = "auto";
    // The drawing keeps time with the sound, also when that starts late.
    sound.addEventListener("playing", () => {
      timers.forEach(clearTimeout);
      timers = [[DRUMS, "drums"], [LAST, "idle"]].map(([at, state]) =>
        setTimeout(show, Math.max(0, at - sound.currentTime) * 1000, state));
    });
    sound.addEventListener("ended", rest);
    sound.addEventListener("pause", () => {
      if (audio === sound && sound.paused) rest();
    });
    sound.addEventListener("error", () => {
      if (audio === sound) audio = null;
      rest();
    });
    sound.src = SOUND;
  }

  button.addEventListener("click", () => {
    if (button.dataset.state !== "idle") {
      // A second click silences it, but the second half of a double click does not.
      if (audio && audio.currentTime > 0.6) stop();
      return;
    }
    ready();
    clearInterval(fade);
    audio.pause();
    audio.currentTime = 0;
    audio.volume = VOLUME;
    show("blowing");
    document.dispatchEvent(new Event("horn")); // The gramophone falls silent.
    const started = audio.play();
    if (started) started.catch(rest);
  });

  // A quick fade, on a second click and on leaving the manuscript.
  function stop() {
    if (!audio || audio.paused) return;
    clearInterval(fade);
    const sound = audio, from = performance.now();
    fade = setInterval(() => {
      const left = 1 - (performance.now() - from) / 250;
      if (left > 0) sound.volume = VOLUME * left;
      else {
        clearInterval(fade);
        sound.pause();
      }
    }, 20);
  }

  return { button, ready, stop };
}
