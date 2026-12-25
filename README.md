# A Little Christmas Journey

An interactive, animated **Christmas greeting website** — a short 2D cartoon
film you can play in the browser. A little fox named Lumi finds a glowing
lantern, makes friends in the winter forest, shares its light with a lost
traveller, rides a magical winter train, and ends with a warm Christmas
greeting under a glowing tree.

Built with **vanilla HTML, CSS and JavaScript** — no build step, no
dependencies, no 3D/WebGL. All artwork is original hand-crafted inline SVG.

- **Primary device:** Android smartphones (Chrome), portrait, mobile-first.
- **Also great on:** Windows desktops/laptops (Chrome, Edge).

---

## Quick start

Any static file server works. From the project root:

```bash
# Python (pre-installed on most systems)
python3 -m http.server 8000
# …then open http://localhost:8000

# …or Node
npx serve .
```

> Open the site over `http://localhost` (or HTTPS when deployed) so the
> optional PWA service worker can register. The experience itself works from
> `file://` too, except music playback may be restricted by the browser.

## Adding the music

The site looks for `assets/audio/snowman.mp3`. See
[`assets/audio/README.md`](assets/audio/README.md) for details. In short:

1. Place a legally obtained MP3 at `assets/audio/snowman.mp3`.
2. Music starts only after the visitor taps **“Begin the Journey”**, fades in
   gently, and can be muted with the speaker button.
3. Visitors can also tap the **music-note button** to play a file from their
   own device (nothing is uploaded).
4. No file? No problem — the site works perfectly without music.

## Deploying

This is a fully static site — deploy the folder as-is:

- **GitHub Pages:** push to a branch, enable Pages for the root folder.
- **Netlify / Vercel / Cloudflare Pages:** set the publish directory to the
  project root; no build command needed.
- **Any web host:** upload all files, keeping the folder structure.

For the best experience, serve over **HTTPS** (required for PWA install).

---

## The experience (5 scenes)

| Scene | What happens |
|---|---|
| **1 · The Arrival** | A peaceful winter night, falling snow, a glowing village. “A little Christmas journey…” → **Begin the Journey**. |
| **2 · The Christmas Story** | Lumi the fox finds a lantern, meets a snowman and a little bird, then helps a lost traveller find the way home. Tap to advance each beat. |
| **3 · The Magical Winter Train** | A cinematic 2D train ride with parallax hills, a moonlit bridge, drifting steam and a waving conductor. |
| **4 · The Christmas Celebration** | The village lights up, the tree glows ornament by ornament, and everyone gathers to celebrate. |
| **5 · The Final Greeting** | The background dims, snow keeps falling, and the greeting appears word by word — ending with a glowing **MERRY CHRISTMAS** and a snowfall burst. **Experience Again** replays. |

**Controls (top-right):** sound on/off · add your own music · pause/resume ·
skip. **Keyboard:** `Space` advance · `→` skip · `M` mute. Progress dots show
the current scene.

---

## Project structure

```
index.html                  All 5 scenes + original inline SVG artwork
css/main.css                Design system, animations, responsive rules
js/main.js                  Scene engine, story beats, greeting reveal, controls
js/snow.js                  Canvas snowfall (DPR-aware, pausable, burst)
js/audio.js                 Music manager (fade in/out, file picker, fallbacks)
assets/audio/               Put snowman.mp3 here (see README inside)
icons/                      PWA icons (SVG + generated PNG)
manifest.webmanifest        PWA manifest (installable on Android)
sw.js                       Service worker (cache-first app shell)
tools/generate-icons.mjs   Regenerates PNG icons: node tools/generate-icons.mjs
```

## Accessibility & performance

- `prefers-reduced-motion` is respected: snowfall becomes static, the train
  parks instead of moving, and story beats wait for a tap.
- Semantic landmarks, labelled controls, visible focus rings, an
  `aria-live` scene status, and a `<noscript>` fallback with the full greeting.
- Animations use **transforms and opacity only**; snowfall is a single canvas
  with an area-based particle budget (≤180 flakes, DPR capped at 2).
- Auto-pauses when the tab is hidden; audio never autoplays.

## Testing checklist

Verified at 360 / 390 / 430 px, tablet, 1366 px and 1920 px widths:
no horizontal overflow, no clipped text, controls never overlap the caption,
all scenes reachable via tap, skip and keyboard, and the experience works
with and without the music file.

## Credits

All characters (Lumi the fox, the snowman, the bird, the traveller, the
conductor), the train, and every illustration are **original 2D artwork**
created for this project. The train scene is an original tribute to the
*feeling* of a magical Christmas train journey — it contains no movie
footage, screenshots, logos, or copyrighted assets. Music is not bundled;
see `assets/audio/README.md`.
