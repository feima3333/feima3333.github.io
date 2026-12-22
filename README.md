# Yimiao Yu

A static academic website for Yimiao Yu. The homepage presents a biography and selected work, with direct links to Publications, CV, and Blog.

## Local preview

From the site directory, start a local server.

```bash
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000).

## Structure

The site uses HTML, CSS, and JavaScript without a build step. The homepage is in `index.html`, publications in `publications.html`, the CV redirect in `cv.html`, and the blog landing page in `blog/index.html`. Shared styles, scripts, images, fonts, and downloadable files live under `assets/`.

## Archive

The footer seal and the direct link [index.html?skin=scroll](index.html?skin=scroll) use the shared HTML content. Click Skip or press Escape to finish the opening. The close button or a second Escape closes the scroll. So does the browser's Back button when the scroll was opened from the seal. Reduced motion opens the reading view without the sword sequence.

Change `ARCHIVE_CONFIG` at the top of [assets/js/skin-switch.js](assets/js/skin-switch.js) to set the artwork, playback speed, sound and volume. The three WebP options are A (brass and garnet), B (blue and gold), and C (vellum and sealing wax, the default). Only the selected design loads. The page has no public settings panel.

A click or keyboard activation of the seal enables the original stereo effect in [assets/audio/unseal.mp3](assets/audio/unseal.mp3). The clash lands 0.94 seconds into the animation at normal speed. Set `sound` to `false` for a silent site or use `volume` between 0 and 1 (default 0.65). Direct links and reduced motion stay silent. Serve the website over HTTP or HTTPS for audio. A browser can block local file requests.

The local canvas renderer lives in [assets/js/archive-renderer.js](assets/js/archive-renderer.js). Its paper coordinates refer to 1536 × 1024 artwork. The sword points upwards and uses a 1∶3 aspect ratio. New artwork with different proportions needs matching measurements in the renderer. The fixed canvas is decorative. Text, links, and keyboard focus stay in the DOM.

## Typography and licenses

Fonts are self-hosted. Source Serif 4 is used under the name Yu Text, alongside EB Garamond, Cinzel, and Noto Serif. Font sources, subset details, and SIL Open Font License notices are in [assets/fonts/README.md](assets/fonts/README.md).

## Deployment

Local CSS and JavaScript URLs carry a shared version such as `?v=5`. Raise it on every page, and for the renderer inside `skin-switch.js`, whenever one of those files changes.

Publish the contents of this directory to a static host. The included `.nojekyll` file allows GitHub Pages to serve the files directly.
