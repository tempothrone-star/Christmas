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
| Length | about 2 minutes 52 seconds |
| Loudness | even and mastered; fades in over the first two seconds and out at the end |

The track loops, and it is longer than the journey, so it finishes naturally
shortly after the final greeting. The file's embedded tags show it was
recorded from an Apple streaming session and re-encoded. That is worth
knowing, because **a recording of a commercially released song usually needs
a licence to be published**, for example under the songwriting and recording
rights. This repository is public, so make sure you have the right to share
this file before deploying or sharing the link. If not, replace it below with
music you are allowed to use.

## Replacing the music

1. Choose an audio file **you are legally allowed to publish**.
2. Replace the file at `assets/audio/snowman.mp3` (exact name, lowercase).
3. Commit, redeploy and hard-refresh the site. Music will start when the
   visitor taps **“Begin the Journey”** (browsers require a user gesture
   before audio).

## Alternative: visitors can add their own music

Every visitor can tap the **music-note button** (top-right) and pick an audio
file from their own device. It plays immediately for them — nothing is uploaded
anywhere; the file stays on their device.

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
