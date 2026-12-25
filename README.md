# A Little Christmas Journey

An interactive, animated **Christmas greeting website** — a short 2D cartoon
film you can play in the browser, lasting **about 2 minutes 52 seconds** with
the committed music. On a
quiet Christmas Eve the village star has gone dark, and a little fox named
Lumi sets out to bring back the light. With a tiny lantern, a waiting
snowman, a singing bird, a little bunny, a lost traveller and a watchful owl,
Lumi learns that a light only grows brighter when it is shared. The friends
ride a magical winter train, light the village tree together, and end with a
warm Christmas greeting under a glowing star.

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

## Music

The background track is `assets/audio/snowman.mp3` and is part of this
repository (about 2.5 MB, 2 min 52 s). See
[`assets/audio/README.md`](assets/audio/README.md) for its details and how to
replace it.

1. Music starts only after the visitor taps **“Begin the Journey”**. It fades
   in gently, plays **once** (it does not loop), and can be muted with the
   speaker button or the `M` key.
2. While music is playing, its `audio.currentTime` is the master clock for
   every caption, character entrance, scene change, train effect, ornament,
   and greeting reveal. The committed track has a 172.269-second reference
   timeline: story through 116 s, train through 128 s, celebration through
   140 s, then the unchanged greeting and finale.
3. Visitors can also tap the **music-note button** to play a file from their
   own device (nothing is uploaded). A replacement track is proportionally
   fitted to the same timeline, and replacing it preserves the current
   fractional journey position. This is also the fallback if the committed
   track fails to load or is removed.
4. No file, or a file that will not play? No problem. A pausable wall-clock
   scheduler keeps the story moving without music, and Scene 1 shows a small
   hint. Pause/resume, seeking, replacement, and track end are handled without
   restarting or looping the journey.
5. The service worker does not cache the music, so it is not stored on the
   visitor's device.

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
| **2 · The Christmas Story** | A **16-beat tale of 116 seconds** (304 words, distributed at an interactive reading pace). The village star has gone dark, and Lumi the fox sets out to bring back the light. Lumi finds a tiny lantern, meets a snowman who has waited all winter, a bird who sings of home, a little bunny who says “Wait for me!”, and a traveller who is far from home. Lumi shares the light, and it grows brighter because it is shared. High above, an owl smiles, and from the hill the village remembers that Christmas was never about the star, but about each other. Each line stays up long enough to be read, and you can tap to move on sooner. The lantern glow grows at each turning point, and the dark village star lights up when the light is shared. |
| **3 · The Magical Winter Train** | A cinematic 2D train ride of **12 seconds** (116–128 s), with parallax hills, a moonlit bridge, drifting steam and a waving conductor. Everyone aboard is heading home for Christmas. |
| **4 · The Christmas Celebration** | **12 seconds** (128–140 s). The friends share their little light with the dark tree, its branches glow ornament by ornament, and the bunny and owl join everyone beneath it. |
| **5 · The Final Greeting** | The background dims, snow keeps falling, and the unchanged greeting appears word by word during the final **32.269 seconds** — ending with a glowing **MERRY CHRISTMAS** and a snowfall burst. **Experience Again** replays. |

**Runtime:** automatic playback lasts about **2 min 52 s**, matching the
committed MP3. Tapping or skipping moves ahead in the same timeline; reduced-
motion mode lets the visitor set the pace. Storybook transitions between
scenes are fades, and each scene can be skipped at any time.

**Controls (top-right):** sound on/off · add your own music · pause/resume ·
skip. **Keyboard:** `Space` advance · `→` skip · `M` mute. Progress dots show
the current scene.

---

## Project structure

```
index.html                  All 5 scenes + original inline SVG artwork
css/main.css                Design system, animations, responsive rules
js/main.js                  Absolute 2:52 timeline, audio master clock, scenes and controls
js/snow.js                  Canvas snowfall (DPR-aware, pausable, burst)
js/audio.js                 Music manager (currentTime/seek API, fades, file picker, fallbacks)
assets/audio/snowman.mp3    Background music (see README inside the folder)
icons/                      PWA icons (SVG + generated PNG)
manifest.webmanifest        PWA manifest (installable on Android)
sw.js                       Service worker (cache-first app shell, skips audio)
tools/generate-icons.mjs   Regenerates PNG icons: node tools/generate-icons.mjs
tools/qa/                  Simulated-browser regression tests: cd tools/qa && npm install && npm test
```

## Accessibility & performance

- `prefers-reduced-motion` is respected: snowfall becomes static, the train
  parks instead of moving, and story beats wait for a tap, so the reader sets
  the pace. Train and celebration Continue buttons and tappable greeting text
  provide the same manual control.
- Semantic landmarks, labelled controls, visible focus rings, an
  `aria-live` scene status, and a `<noscript>` fallback with the full greeting.
- Animations use **transforms and opacity only**; snowfall is a single canvas
  with an area-based particle budget (≤180 flakes, DPR capped at 2).
- Auto-pauses when the tab is hidden; audio never autoplays. Volume fades are
  driven by animation frames with a timer as a safety net, so the music is
  never left silent if a browser throttles frames. If the music file never
  reports back, the “music not found” hint appears after 12 seconds.

## Testing checklist

Checked automatically in a simulated browser: all five scenes, every story
beat, replay, pause/resume, mute, seeking in both directions, proportional
visitor-music replacement, track end, the no-audio scheduler, keyboard
shortcuts, reduced motion, and music with the file present, missing,
undecodable or blocked. The audio tests also verify that looping is disabled.
The automated checks use jsdom; they do not verify painted layout or listen
to the MP3. Before sharing widely, open the deployed site in Chrome on Android
and in Chrome or Edge on Windows and confirm the layout at phone, tablet and
desktop widths, that the music starts on “Begin the Journey” and can be
muted, that all five scenes remain synchronized, and that the greeting ends
in MERRY CHRISTMAS. The visual cue times are reference timings inferred from
the audio signal, not ear-verified lyric timecodes.

After changing `index.html`, `css/` or `js/`, bump the version in `CACHE` at
the top of `sw.js` (the current release is `v3`; the next change should use
`v4`). Otherwise visitors who already opened the site keep seeing the
previous version.

## Credits

All characters (Lumi the fox, the snowman, the bird, the bunny, the owl, the
traveller, the conductor), the train, and every illustration are **original 2D artwork**
created for this project. The train scene is an original tribute to the
*feeling* of a magical Christmas train journey — it contains no movie
footage, screenshots, logos, or copyrighted artwork. The music file in
`assets/audio/` was supplied for this project and is not covered by that
statement: see `assets/audio/README.md` for where it came from and what to
check before publishing. The service worker caches this site's own HTML, CSS,
JavaScript and icons, so bump its version when you change them.
