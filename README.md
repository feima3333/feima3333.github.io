# Yimiao Yu

A static academic website for Yimiao Yu. The homepage presents a biography and selected work, with direct links to Publications and CV. The blog page stays in `blog/` but is not linked until it has posts.

## Local preview

From the site directory, start a local server.

```bash
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000).

## Structure

The site uses HTML, CSS, and JavaScript without a build step. The homepage is in `index.html`, publications in `publications.html`, the CV redirect in `cv.html`, and the blog landing page in `blog/index.html`. Shared styles, scripts, images, fonts, and downloadable files live under `assets/`.

## Archive

The archive opens as a 3D scroll: two swords break a wax seal and the vellum unrolls between its rods. Devices without hardware WebGL 2 get the earlier canvas version, which shows the same text. So does a visitor whose 3D files take longer than eight seconds to arrive, or whose graphics driver fails while the scroll is open.

The footer seal and the direct link [index.html?skin=scroll](index.html?skin=scroll) use the shared HTML content. Click Skip or press Escape to finish the opening. The close button or a second Escape closes the scroll. So does the browser's Back button when the scroll was opened from the seal. Reduced motion opens the reading view without the sword sequence.

Change `ARCHIVE_CONFIG` at the top of [assets/js/skin-switch.js](assets/js/skin-switch.js) to set the playback speed, sound and volume. Set `threeD` to `false` to use the canvas version everywhere. `variant` picks the artwork of the canvas version. The three WebP options are A (brass and garnet), B (blue and gold), and C (vellum and sealing wax, the default). Only the selected design loads. The page has no public settings panel.

A click or keyboard activation of the seal enables the original stereo effect in [assets/audio/unseal.mp3](assets/audio/unseal.mp3). The clash lands 0.94 seconds into the animation at normal speed. Set `sound` to `false` for a silent site or use `volume` between 0 and 1 (default 0.65). Direct links and reduced motion stay silent. Serve the website over HTTP or HTTPS for audio. A browser can block local file requests.

The parts of the archive:

- [assets/js/skin-switch.js](assets/js/skin-switch.js) owns opening, closing, history, sound and the choice between the two versions.
- [assets/js/archive-3d.js](assets/js/archive-3d.js) builds the pages from the homepage's own text, so an edit to `index.html` also changes the scroll. Each `.paper` article becomes a page. A `<template data-archive-figure>` inside it adds a drawing beside the text.
- [assets/js/scroll3d.js](assets/js/scroll3d.js) draws the scene. It uses no image files.
- [assets/js/vendor/three.js](assets/js/vendor/three.js) is the part of [three.js](https://threejs.org) 0.187.0 that the scene imports ([MIT license](assets/js/vendor/three-LICENSE.txt)). To rebuild it, list the names used in `scroll3d.js` in an `entry.js` of the form `export { Scene, … } from "three";` and run `npx esbuild entry.js --bundle --format=esm --minify --target=es2020 --outfile=three.js`.

Wide screens turn pages sideways with the wheel, arrow keys, swipes or the numerals. Tall and very short screens read one long sheet downwards.

The canvas renderer lives in [assets/js/archive-renderer.js](assets/js/archive-renderer.js). Its paper coordinates refer to 1536 × 1024 artwork. The sword points upwards and uses a 1∶3 aspect ratio. New artwork with different proportions needs matching measurements in the renderer. The fixed canvas is decorative. Text, links, and keyboard focus stay in the DOM.

## Typography and licenses

Fonts are self-hosted. Source Serif 4 is used under the name Yu Text, alongside EB Garamond, Cinzel, and Noto Serif. Font sources, subset details, and SIL Open Font License notices are in [assets/fonts/README.md](assets/fonts/README.md).

## Deployment

Local CSS and JavaScript URLs carry a shared version such as `?v=11`. Raise it on every page, in the two script URLs inside `skin-switch.js`, and in the import at the top of `archive-3d.js`, whenever one of those files changes. The three.js import at the top of `scroll3d.js` has its own version. Change that one only when the bundle is rebuilt.

Publish the contents of this directory to a static host. The included `.nojekyll` file allows GitHub Pages to serve the files directly.

## Gramophone

The gramophone (`gramophone.js`, `gramophone.css`, inline SVG in `index.html`) stays in the right margin of the homepage and the publications page. The drawing is in `index.html` only; `--turn` in the CSS sets the seconds per turn. On phones it stands in the footer and its record follows the reader while it plays; a tap on the record opens a small player. It is silent and downloads no music until it is clicked, and it stops when the archive opens. Once it has played, `page-turn.js` swaps these two pages in place, so the music goes on.

The record is Saint-Saëns, *The Swan*, played by Hans Kindler (cello) and Rosario Bourdon (piano): Victor 45096-A, recorded 9 May 1916 and issued that year. The recording is in the public domain in the United States. The transfer comes from the [Library of Congress National Jukebox](https://www.loc.gov/item/jukebox-17639/) through the [Internet Archive](https://archive.org/details/loc-jukebox-17639-le-cygne), converted to mono MP3 with 0.6 seconds of silence added at the start.

## War horn

The war horn (`horn.js`, `horn-art.js`, `horn.css`) hangs on the first page of the 3D archive only; the 2D version has none. It sounds once per click, never by itself. The drawing and the sound load with the archive, so homepage visitors download neither.

The call (`assets/audio/horn.mp3`) is built from French horn samples of the [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0), lowered in pitch and given a valley echo. It starts with 0.25 seconds of silence, and the movement in `horn.css` is timed to its two notes, the second about 0.9 seconds in.
