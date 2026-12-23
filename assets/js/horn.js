// The war horn on the first page of the 3D archive. It sounds once per click, never by itself.
import { ART } from "./horn-art.js?v=10";

const SOUND = "assets/audio/horn.mp3"; // Opens with 0.25 s of silence while the horn is raised.
const VOLUME = 0.7;

export function createHorn() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "horn";
  button.setAttribute("aria-label", "Blow the horn");
  button.dataset.state = "idle";
  button.innerHTML = ART;
  let audio = null, fade = 0;

  const rest = () => { button.dataset.state = "idle"; };

  // Fetched when the archive has opened, so the first click answers at once.
  function ready() {
    if (audio) return;
    const sound = audio = new Audio();
    sound.preload = "auto";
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

  // The look is CSS only: data-state is idle or blowing.
  button.addEventListener("click", () => {
    if (button.dataset.state === "blowing") return;
    ready();
    clearInterval(fade);
    audio.pause();
    audio.currentTime = 0;
    audio.volume = VOLUME;
    button.dataset.state = "blowing";
    const started = audio.play();
    if (started) started.catch(rest);
  });

  // Leaving the archive cuts the call short with a quick fade.
  function stop() {
    if (!audio || audio.paused) return;
    clearInterval(fade);
    const sound = audio, from = performance.now();
    fade = setInterval(() => {
      const left = 1 - (performance.now() - from) / 200;
      if (left > 0) sound.volume = VOLUME * left;
      else {
        clearInterval(fade);
        sound.pause();
      }
    }, 20);
  }

  return { button, ready, stop };
}
