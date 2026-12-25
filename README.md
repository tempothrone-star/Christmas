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
> Python's basic `http.server` may not support byte-range requests; if MP3
> seeking jumps back to the beginning, use a Range-capable server such as
> `npx serve .` or GitHub Pages.

## Music

The background track is `assets/audio/snowman.mp3` and is part of this
repository (about 2.5 MB, 2 min 52 s). See
[`assets/audio/README.md`](assets/audio/README.md) for its details and how to
replace it.

1. Music starts only after the visitor taps **“Start”**. Initial loading,
   choosing a file, and **Experience Again** never autoplay it. After Start,
   it plays **once** (it does not loop), and can be muted with the speaker
   button or the `M` key; pause/resume still works. A short original bird chirp
   plays first while the song is held silently; when the chirp ends, the song
   is unmuted directly at its current position—never restarted or dependent on
   a second play gesture—and the story joins that same position. Start and an
   authorized file-picker change request playback in the original gesture even while
   Android is still buffering the file. If a browser rejects that request,
   the pause control becomes **Retry music** so the visitor can explicitly
   retry without restarting the story.
2. While music is playing, its `audio.currentTime` is the master clock for
   every caption, character entrance, scene change, train effect, ornament,
   and greeting reveal. The committed track has a 172.269-second reference
   timeline: story through 116 s, train through 128 s, celebration through
   140 s, then the unchanged greeting and finale.
3. Visitors can also tap the **music-note button** to choose a file from their
   own device (nothing is uploaded). Choosing a file does not start playback
   before **Start**. A replacement track is proportionally fitted to the same
   timeline, and replacing it preserves the current fractional journey
   position. This is also the fallback if the committed track fails to load
   or is removed.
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

## The experience (8 scenes)

| Scene | What happens |
|---|---|
| **1 · The Arrival** | A peaceful winter night, falling snow, a glowing village. “A little Christmas journey…” → **Start**. |
| **2 · The Dark Star** | The first chapter of a **20-beat, 336-word story** spread across 116 seconds. Lumi the fox sets out through the snow after the village star goes dark, carrying a question: how can one small fox bring back the light? |
| **3 · The Lantern Glade** | A new frozen-stream setting where Lumi finds a tiny, fragile lantern. Silver sparks, a glowing glade and a warmer light begin the journey’s next chapter. |
| **4 · The Snowman’s Clearing** | Lumi meets a snowman who has waited all winter. A singing bird, a shared scarf and a bunny’s “Wait for me!” turn the meeting into a growing friendship beneath the aurora. |
| **5 · The Friends’ Trail** | A lost traveller joins the group. The owl draws a map, everyone walks together under one small light, and the village sees the light coming home. The conductor appears at the trail’s end. |
| **6 · The Magical Winter Train** | A cinematic 2D train ride of **12 seconds** (116–128 s), with parallax hills, a moonlit bridge, drifting steam and a waving conductor. New captions follow the conductor, the silver hills and the friends sharing stories aboard. |
| **7 · The Christmas Celebration** | **12 seconds** (128–140 s). The friends share their little light with the dark tree, its branches glow ornament by ornament, the bunny and owl join the dancing, and the village brightens around them. |
| **8 · The Final Greeting** | The background dims, snow keeps falling, and the unchanged greeting appears word by word during the final **32.269 seconds** — ending with a glowing **MERRY CHRISTMAS** and a snowfall burst. **Experience Again** replays. |

During Lumi’s departure and the friends’ walk, duplicated SVG tree layers move
at different speeds across the background, with a moving trail on the Friends’
Trail, so the scenery visibly travels with them. There are no Continue buttons:
**Start** and **Experience Again** are the only full-size action buttons.

**Runtime:** automatic playback lasts about **2 min 52 s**, matching the
committed MP3. Tapping or skipping can move ahead in the same timeline. The
film advances automatically in both normal and reduced-motion modes; reduced
motion removes movement rather than requiring hidden taps. Storybook
transitions between scenes are fades, and each scene can be skipped at any time.

**Controls (top-right):** sound on/off · add your own music · pause/resume ·
skip. **Keyboard:** `Space` advance · `→` skip · `M` mute. Progress dots show
the current scene.

---

## Project structure

```
index.html                  All 8 scenes + original inline SVG artwork
css/main.css                Design system, animations, responsive rules
js/main.js                  Absolute 2:52 timeline, audio master clock, scenes and controls
js/snow.js                  Canvas snowfall (DPR-aware, pausable, burst)
js/audio.js                 Music manager (currentTime/seek API, fades, file picker, fallbacks)
assets/audio/snowman.mp3    Background music (see README inside the folder)
assets/audio/birds-chirp.wav Start gesture bird pre-roll
icons/                      PWA icons (SVG + generated PNG)
manifest.webmanifest        PWA manifest (installable on Android)
sw.js                       Service worker (cache-first app shell, skips audio)
tools/generate-icons.mjs   Regenerates PNG icons: node tools/generate-icons.mjs
tools/qa/                  Simulated-browser regression tests: cd tools/qa && npm install && npm test
```

## Accessibility & performance

- `prefers-reduced-motion` is respected: snowfall and walking scenery become
  static, the train parks instead of moving, and captions and scenes change
  instantly. The film still advances automatically on the same timeline, so
  reduced motion never depends on hidden tap prompts. Tapping and keyboard
  controls remain available as optional shortcuts.
- Semantic landmarks, labelled controls, visible focus rings, an
  `aria-live` scene status, and a `<noscript>` fallback with the full greeting.
- Animations use **transforms and opacity only**; snowfall is a single canvas
  with an area-based particle budget (≤180 flakes, DPR capped at 2).
- Auto-pauses when the tab is hidden; audio never autoplays. Volume fades are
  driven by animation frames with a timer as a safety net, so the music is
  never left silent if a browser throttles frames. If a phone or WebView
  ignores volume writes, the standard mute flag provides an audible fallback.
  If the music file never reports back, the “music not found” hint appears
  after 12 seconds.
- Android layout uses dynamic viewport height, safe-area insets, touch-friendly
  controls, and `interactive-widget=resizes-content`. SVG artwork includes
  `xlink:href` fallbacks for older WebViews, and the snow canvas follows
  orientation and visual-viewport resize events.
- The animation pass adds eased character entrances, curved walking cycles,
  subtle squash-and-stretch, overlapping tail/wing/lantern motion, parallax
  scenery, and a soft cinematic vignette. Reduced-motion mode disables these
  movements but keeps automatic playback. Visible tap-to-continue prompts have
  been removed; tap and keyboard advancement remain optional, with no
  on-screen instruction.

## Testing checklist

Checked automatically in a simulated browser: all eight scenes, every story
beat, moving walking scenery, replay, pause/resume, mute, seeking in both
directions, proportional visitor-music replacement (including stale-event
protection), Start-only playback before and after replay, track end, the
no-audio scheduler, keyboard shortcuts, automatic reduced-motion playback,
and music with the file present, missing, undecodable or blocked. Android-like fixtures cover
delayed buffering, a rejected playback gesture with explicit retry, a browser
that ignores volume writes, and the chirp-before-song pre-roll (including a
selected file that finishes loading during the chirp). The audio tests also
verify that looping is disabled, and static checks cover the mobile viewport,
touch CSS, SVG fallbacks, resize handling, and removed tap prompts.
The automated checks use jsdom; they do not verify painted layout or listen
to the MP3. Before sharing widely, open the deployed site in Chrome on Android
and in Chrome or Edge on Windows and confirm the layout at phone, tablet and
desktop widths, that the music starts only on “Start” and can be
muted, that all eight scenes remain synchronized, and that the greeting ends
in MERRY CHRISTMAS. The visual cue times are reference timings inferred from
the audio signal, not ear-verified lyric timecodes.

After changing `index.html`, `css/` or `js/`, bump the version in `CACHE` at
the top of `sw.js` (the current release is `v10`; the next change should use
`v11`). Otherwise visitors who already opened the site keep seeing the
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
