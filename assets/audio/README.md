# Music asset

The website looks for a background music file at:

```
assets/audio/snowman.mp3
```

## How to add the music

1. Obtain a copy of the song **through a channel you are legally allowed to use**
   (for example, a file you already own from a store or streaming download).
   This project does **not** bundle or download any copyrighted music.
2. Place the file at `assets/audio/snowman.mp3` (exact name, lowercase).
3. Redeploy / refresh the site. Music will start automatically when the visitor
   taps **“Begin the Journey”** (browsers require a user gesture before audio).

## Alternative: visitors can add their own music

Every visitor can tap the **music-note button** (top-right) and pick an audio
file from their own device. It plays immediately for them — nothing is uploaded
anywhere; the file stays on their device.

## Notes

- If no file is present, the site works perfectly without music and shows a
  small hint in Scene 1.
- Keep the file reasonably small (MP3, ~128–192 kbps) for fast loading.
- Do not commit large audio files to git unless you intend to distribute them;
  consider hosting the file separately and pointing `DEFAULT_SRC` in
  `js/audio.js` to your URL.
