# QA tests (simulated browser)

These tests run the real site code (`index.html`, `js/*.js`, `sw.js`) in
[jsdom](https://github.com/jsdom/jsdom) with stand-ins for the browser APIs
jsdom does not have (audio playback, canvas drawing, the Cache API). They are
a regression net, **not a substitute for a real browser**: jsdom does not
paint pixels, decode audio or run a real service worker.

```bash
cd tools/qa
npm install          # installs jsdom and mpg123-decoder only
npm test             # runs all four suites, about 45 seconds
npm run decode-audio # decodes assets/audio/snowman.mp3 and reports what is in it
```

| File | What it checks |
|---|---|
| `journey-test.mjs` | All eight scenes, the 20 story beats across four locations, moving walking scenery, Start/Experience Again-only primary buttons, Start-gated playback before and after replay, the 172.269 s reference timeline, replay, controls, keyboard, automatic reduced-motion playback without Continue buttons, audio-`currentTime` synchronization, backward seeks, proportional visitor-track fitting, stale-event protection during rapid replacements, track end, accelerated scheduler fallback, and environments without animation frames or a service worker. Runs the journey with the music file present and missing. |
| `audio-test.mjs` | Music present, missing, undecodable, or blocked by autoplay policy; disabled looping, mute, pause, resume and the visitor's own file. Also covers Android-like delayed buffering, explicit retry after a rejected gesture, browsers that ignore volume writes, and the chirp-before-song pre-roll with a direct, no-restart audible handoff. |
| `fade-test.mjs` | The volume fade, driven by a controlled clock: gradual, reaches the exact target, and completes even when animation frames stall or do not exist. |
| `sw-test.mjs` | The service worker: precache, cache versioning, audio and Range requests left to the browser, offline behaviour. |
| `decode.mjs` | Decodes the committed MP3 and reports its duration, loudness and any decoding errors. |

Run them after changing anything in `js/` or `sw.js`. A test that fails here
points at either a real regression or a stale expectation in the test itself,
so read the failure message before changing the site.
