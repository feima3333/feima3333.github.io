# Yimiao Yu

A static academic website for Yimiao Yu. The homepage presents a biography and selected work, with direct links to Publications and CV. The blog page stays in `blog/` but is not linked until it has posts.

## Changing the site

Start with [AGENTS.md](AGENTS.md), for people and AI tools alike. [docs/verification.md](docs/verification.md) says how a change is checked before it goes live. GitHub fills in the forms for issues and pull requests.

## Local preview

From the site directory, start a local server.

```bash
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000).

## Structure

The site uses HTML, CSS, and JavaScript without a build step. The homepage is in `index.html`, publications in `publications.html`, the CV redirect in `cv.html`, and the blog landing page in `blog/index.html`. Shared styles, scripts, images, fonts, and downloadable files live under `assets/`.

## Share preview

Run `python tools/share-card.py` with Python Playwright and Google Chrome installed to rebuild [assets/img/share.jpg](assets/img/share.jpg) from the homepage.

## Manuscript

The manuscript is the homepage's second skin: the same text set again on vellum. The seal in the footer opens it. A roll with a wax seal travels down the screen and leaves the new page behind, which then scrolls like any other. "Roll up", the seal at its foot, Escape and the browser's Back button all close it. Skip or Escape ends the opening early, and reduced motion leaves it out. The direct link is [index.html?skin=scroll](index.html?skin=scroll).

- [assets/js/skin-switch.js](assets/js/skin-switch.js) owns opening, closing, the address, history and focus.
- [assets/js/manuscript.js](assets/js/manuscript.js) builds the page from the homepage's own text, so an edit to `index.html` also changes it, and draws the roll. Each `.paper` article becomes an entry. The draggable figure of the publications page is borrowed from `publications.html` and stands open beside its paper. The four times at the top of the file set the pace of the roll.
- [assets/css/scroll-skin.css](assets/css/scroll-skin.css) holds the seal, the roll and the manuscript.
- The images are in `assets/img/manuscript/`, with their sources in [SOURCES.txt](assets/img/manuscript/SOURCES.txt).

- [assets/bookshelf/](assets/bookshelf/) is the shelf under Publications. It draws a 3D book with its own trimmed copy of [three.js](https://threejs.org) ([MIT license](assets/bookshelf/three-LICENSE.txt)), and shows a still picture (`shelf.webp`, on phones `shelf-narrow.webp`) until the drawing is ready, or for good where WebGL 2 is missing or slow. It loads when the pointer reaches the seal or once the manuscript lies open. It is made in small pieces between frames, and takes the picture's place whenever it is ready. On touch screens it is drawn a little coarser, the shelf is drawn once each time the page comes to rest, so that nothing but the book is drawn from the tap on, and a moving book gets coarser still where the phone cannot keep up. The pages are rag paper drawn by `blank` in `bookshelf.js`, without lines or repeats, which would read as a grid behind the type. An upright screen shows the right page whole and a strip of the left one. A new paper needs an entry in `bookshelf.js` and new pictures, as well as an entry in `index.html`.

The files load when the pointer or keyboard reaches the seal, or when a phone scrolls near it. On a touch screen nothing is drawn before the tap, because an iPhone would take it for a hover and ask for a second tap. The ledge alone is made there beforehand, out of sight: once the homepage has loaded, the seal is near and the page is left alone. A reader who is quicker has it made behind the roll. The still pictures are seen only when neither was in time. The gramophone moves into the manuscript with the reader, so the music goes on. There its line drawing is not seen: the button lies over the 3D gramophone on the ledge, which shows what it does. The manuscript has one colouring in both themes, and a printout is always the homepage.

[assets/ledge/](assets/ledge/) is the stone ledge between the introduction and the publications, with the cup of coffee and the gramophone on it. `ledge.css` places everything, for the still pictures (`still-*.webp`, and in `stills/` those of a phone and the stone for each width) and for the 3D that comes up over them. The pictures are taken from the 3D itself, or it would be seen to take their place; `ledge.js` draws the 3D, turns it with the scroll and moves the record, the arm and the crank by the `data-state` of the gramophone's button; `glb.js` reads the models. The cup stands on the axis of the portrait and the signature, the gramophone as far from the other end. The cup leans nine degrees towards the reader and its saucer three, so that more of the flower in the coffee is seen (`lean()`). Nothing is lit: each thing wears a pencil drawing made of it, and its outline is a slightly larger shape behind it. The gramophone is drawn twice as large aside and put down at half the size (`fine()`), or its lines would flicker while the page scrolls; and while a record plays, the light on its brass goes a little with the sound (`button.hum`). It draws only while something changes and it can be seen. It is made a piece at a time while the reader leaves the page alone (on a touch screen also while the page scrolls, and before the bookshelf, from files that `files.js` sends for as the roll comes down), and its drawings leave the graphics card 20 seconds after the manuscript is rolled up. The pictures stay for good where WebGL 2 is missing or slow. `gramophone.glb` can be replaced as long as its nodes (`record`, `platter`, `sheen`, `arm`, `armShade`, `lift`, `crank`), their origins and the size in centimetres stay; then `gramophone-small.glb` (the same with its drawings at half the size, for phones), `gramophone-shadow.webp`, and the still pictures of it have to be made again. Its line is thin towards the light and swells away from it, like a burin's.

`pen.js` is the pen to the right of the cup, on the sheet it was drawing on. On a phone the two are smaller, and the cup and the gramophone make a little way. Where there is not room enough for the sheet, the pen lies there alone. A still picture stands in for it before the 3D. A click takes the nib in and lets the button out, and the next one brings it back. `pen.glb` holds the pen in millimetres, along its own x axis from the nose, with its light and shade in the colours of its corners, and the sheet and the two shadows; its nodes are `pen` (`body`, `nib`, `button`, `shutter`), `note`, `penShade` and `noteShade`.

`crate.js` is the box of records on the ledge. It is left out where the free stone between the cup and the box would be narrower than a saucer, which is every phone (520 pixels and less; `ledge.css` hides the still picture there). A click lifts a sleeve out; the arrow keys, the wheel or a swipe leaf through them, round and round; a click on the sleeve puts its record on, through `button.records` in `gramophone.js`, and the empty sleeve goes back into the box as the record comes down. As long as the box is only a picture, or where it stays one, a click on it opens the list of the gramophone (`manuscript.js`). The sleeves, labels and record are one picture, `crate-sleeves.webp` (and the labels alone in `crate-labels.webp`, for the turntable on a phone), taken from `assets/sleeves/sleeves.js`, so a new record means making it again: ten fit.

The steam is `veil.js`, a folded sheet that rises, gathers and curls; `coffee.js` sets its pace and when it moves. It stops when the cup is out of view, a book is off the shelf or the manuscript is rolled up, and with reduced motion it stands still.

An earlier version, a 3D scroll opened by two swords, is in the Git history before this one (commit 02b79f3).

## Typography and licenses

Fonts are self-hosted. Source Serif 4 is used under the name Yu Text, alongside EB Garamond, Noto Serif, and two faces drawn for this site: Fermat Inscriptional, which has capitals only, and Fermat Italic, for the research question and the line in the footer. Font sources, subset details, and SIL Open Font License notices are in [assets/fonts/README.md](assets/fonts/README.md).

## Deployment

Local CSS and JavaScript URLs carry a shared version such as `?v=109`. `three.js` in `assets/bookshelf/`, which the bookshelf and the records share, has a version of its own (`three.js?v=2` in `bookshelf.js` and `sleeves.js`), so readers fetch it again only when it changes. Raise the shared version on every page, in the script URLs inside `skin-switch.js` and `gramophone.js`, in `page-turn.js`, in the two URLs inside `coffee.js`, in `ledge.js` and `ledge.css`, and in the imports at the top of `manuscript.js`, `horn.js` and `transfer-figure.js`, whenever one of those files changes.

Publish the contents of this directory to a static host. The included `.nojekyll` file allows GitHub Pages to serve the files directly.

## Transfer figure

The draggable figure under the paper on the publications page is folded by default. A link to `publications.html#transfer-figure` opens it. The paper's title on the homepage links to `#localizing-transfer`, the paper itself, and leaves the figure folded. It is drawn by `transfer-figure.js` and `transfer-figure.css`. Its numbers are in `transfer-figure-data.js`, generated from the training logs in the [paper's repository](https://github.com/feima3333/transfer-between-memorization-tasks); that file says how each one is defined. Only the axes and the hatching are drawn unevenly, never the data. A difference no larger than the spread between repeats from scratch is described as about the same. "Halfway" is t0, the midpoint of a sigmoid fitted to the training curve.

Every run has training seed 21 and downstream label seed 42, and each point is one run. Repeats from scratch stopped at epochs 48 to 51 and had t0 between 38.8 and 41.4. Random pixels have one pre-training seed; real images show label seed 33, one of the paper's four. Early stopping has no patience: a run ends at the first epoch with training accuracy of at least 0.9999. On random pixels it comes earlier for 2 to 9 epochs of pre-training, and later from about 10.

## Gramophone

The gramophone (`gramophone.js`, `gramophone.css`, inline SVG in `index.html`) stays at the lower right of the homepage and the publications page while they scroll. It can be dragged anywhere, and the browser remembers where; dropped near its own place, it slips back into it. The drawing is in `index.html` only; `--turn` in the CSS sets the seconds per turn. A click plays the record that is on and opens the records; another click puts them away while the music goes on. In the manuscript it stands on the ledge under the introduction; there, on phones, its record follows the reader while it plays, and a tap on the record opens a small player. It is silent and downloads no music until it is clicked. Once it has played, `page-turn.js` swaps these two pages in place, so the music goes on.

While a record plays, low waves go out through the paper from the mouth of the horn, on the homepage and on the ledge. There is no ink in them, only a light side and a dark side, like a pressed letterhead; each is as deep as the record was loud when it left. They fade before they reach a line of text above the ledge. `gramophone-sound.js` draws them on a small canvas under the gramophone. How fast, how far apart and how deep they are stands at the top of that file, and so does where the mouth of the horn is: a new horn needs only that line. Whoever draws the gramophone tells it how the model is seen (`button.sight`). The loudness is measured beforehand by `tools/loudness.py` and kept in `assets/audio/loudness.json`; a record that is not in it has waves of one depth. When the music stops the paper lies flat again within about a second, and where motion is reduced the waves stand still.

The ten records stand in their paper sleeves: in a card beside the gramophone, or in the player on a phone. The paper of each is browned a little differently, from a fixed seed, so it is the same at every visit. They are in [assets/sleeves/](assets/sleeves/), load when a mouse comes near the gramophone, or on a touch screen once the page has loaded and is left alone, are made a piece at a time while nothing moves (with a mouse the card is then drawn once unseen as well, and put away as soon as the reader stirs, so that the first opening does not wait), are plain paper set by the page until the 3D drawing is ready (a record flies from them too), or for good where WebGL 2 is missing, slow or motion is reduced, and give way to a plain list if they cannot load. They stand in a ring: one in front, two behind it on either side, the rest out of sight. The left and right arrow keys, two fingers on a trackpad or the small arrows beside the title turn it, and Enter or a click plays a record. A drag, with the mouse or a finger, plays the record it stops at. On a touch screen the small arrows play too. "Pause" at the lower left, or the space bar, stops the music and starts it again from the same place without closing the card. The record flies to the gramophone, and the music starts when the needle is down. The card stays open, so one can be tried after another; the sleeve of the one that plays is empty. The cross, Escape, a click outside or a click on the gramophone closes it. When a record ends the next one follows, and after the last one it stops. An iPhone can report the end of a record as it begins; such a report is ignored and the record starts again. An iPhone or an iPad lets an audio element sound only once it was loaded or started inside a tap, and the end of a drag is not a tap, so every tap on the gramophone or among the records gets three elements ready for the drags that follow. The media keys for next and previous work too. To add a record, put an MP3 with 0.6 seconds of silence at the start in `assets/audio/`, add a line to `records` at the top of `gramophone.js` (a sixth value, if there is one, stands on the sleeve in place of the composer), a colour to each of `LABELS`, `PAPERS` and `INKS` at the top of `sleeves.js`, add its source to [assets/audio/SOURCES.txt](assets/audio/SOURCES.txt), and run `python3 tools/loudness.py`. The files are mono, 64 kbit/s and about −24 LUFS, so one is as loud as the next.

The records are acoustic recordings from 1915 to 1925, in the public domain in the United States. Performers, catalogue numbers and links are in `SOURCES.txt`, which the list links to.

## War horn

The war horn (`horn.js`, `horn-art.js`, `horn.css`) is not shown at present; the gramophone has its place in the manuscript. The files are kept in case it returns. It sounds once per click, and a second click silences it.

The sound ([assets/audio/war-horn.mp3](assets/audio/war-horn.mp3), 21 seconds) is a two-note call followed by war drums. The horn is a CC0 sound from The Battle for Wesnoth. The drums are "Taiko 1" from the game 0 A.D. by Wildfire Games, so the whole file is under CC BY-SA 3.0. Keep the credit in [assets/audio/SOURCES.txt](assets/audio/SOURCES.txt) with it. The movement in `horn.css` is timed to the two notes (0.18 and 1.6 seconds) and to the beat of the drums from 5.29 seconds; `DRUMS` and `LAST` in `horn.js` say when the drums take over and end.
