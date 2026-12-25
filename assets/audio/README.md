# Music asset

The website plays a background track from:

```
assets/audio/snowman.mp3
```

## Current file

`snowman.mp3` is present in this folder and is the track the site plays:

| Property | Value |
|---|---|
| Size | 2,589,077 bytes (about 2.5 MB) |
| Format | MP3, 44.1 kHz, stereo, variable bitrate, about 128 kbit/s on average |
| Length | 172.269 seconds (2:52.269), measured by decoding the committed MP3 |
| Loudness | even and mastered; fades in over the first two seconds and out at the end |

## Start pre-roll

`assets/audio/birds-chirp.wav` is a small, original synthesized bird-chirp
effect (about 1.55 seconds). It is played only as part of the explicit **Start**
gesture. The song is authorized silently during that gesture and continues
silently while the chirp plays. When the chirp ends, the song is unmuted
directly at its current position; it is **not** restarted, seeked, or dependent
on a second `play()` gesture. The story joins the same position, avoiding the
mobile pending-play and silent-fade failure modes. The same pre-roll is used
after **Experience Again** followed by a new **Start**. The sound button mutes
both the chirp and the song. Neither audio file is cached by the service worker.

The track plays **once**; it does not loop. The journey uses the MP3's
`audio.currentTime` as its master clock for the complete eight-scene
experience. The reference timeline is:

| Reference time | Scene / effect |
|---|---|
| 0–116 s | The 20-beat, 336-word Christmas story across four locations and its character/glow changes |
| 116–128 s | The magical winter train and its captions |
| 128–140 s | The celebration, captions, ornaments and tree star |
| 140–172.269 s | The unchanged greeting, finale and **Experience Again** button |

These are reference cue times inferred from the recording's signal, not
verified lyric timecodes; the development environment could not play or hear
the recording. If exact lyrical accents matter, retime the cues in
`js/main.js` after listening to the track.

A visitor-supplied track is fitted **proportionally**: its duration maps to
the same 172.269-second reference timeline. Replacing a track preserves the
current fractional journey position. If no track can play, the pausable
wall-clock scheduler provides the fallback. Pause/resume, forward/backward
seeking, replacement, and track end do not restart or loop the story.

The file's embedded tags show it was recorded from an Apple streaming session
and re-encoded. That is worth knowing, because **a recording of a
commercially released song usually needs a licence to be published**, for
example under the songwriting and recording rights. This repository is
public, so make sure you have the right to share this file before deploying
or sharing the link. If not, replace it below with music you are allowed to
use.

## Replacing the music

1. Choose an audio file **you are legally allowed to publish**.
2. Replace the file at `assets/audio/snowman.mp3` (exact name, lowercase).
3. Commit, redeploy and hard-refresh the site. Music will start only when the
   visitor taps **“Start”** (browsers require a user gesture before audio).
   The new file's duration is detected automatically and the
   whole timeline is scaled proportionally; no timeline edit is needed for a
   replacement track.

## Alternative: visitors can add their own music

Every visitor can tap the **music-note button** (top-right) and pick an audio
file from their own device. Nothing is uploaded anywhere; the file stays on
their device. Choosing a file never starts playback by itself: **Start** is
still required. If the journey is already running after Start, the new file
joins at the same fractional position and is time-fitted to that position
rather than restarting the story.

## Timeline integration

`js/audio.js` exposes `getCurrentTime()`, `getDuration()`, `isPlaying()`,
`hasEnded()`, and `seek(seconds)` on `window.Music`. `js/main.js` converts
playback seconds to reference seconds with `referenceTime = currentTime ×
172.269 / duration`; seeking uses the inverse mapping. The `timeupdate`,
`seeked`, `durationchange`, and `ended` events are forwarded for integrations
and tests. Source-aware events such as `ready`, `error`, `durationchange`,
and `ended` are ignored when they belong to a track that has already been
replaced. Audio is never cached by the service worker.

## Hosting the file elsewhere

The file is committed to git and deployed with the site. If you would rather
not ship it inside the repository, host the MP3 somewhere you control and
change `DEFAULT_SRC` at the top of `js/audio.js` to its full URL. The service
worker leaves requests for other origins alone, so the site's own files stay
cached and only the music is fetched from elsewhere.

## Notes

- If the file is missing or cannot be played, the site works perfectly without
  music and shows a small hint in Scene 1.
- Keep a replacement reasonably small (MP3, about 128–192 kbps) for fast
  loading on mobile connections.
- The service worker deliberately does **not** cache the music, so a 2.5 MB
  download never lands in the visitor's storage. The site itself (about
  115 KB) does work offline; the music needs a connection on each visit.
