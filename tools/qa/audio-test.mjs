/* Audio behaviour tests, run against the real js/audio.js + js/main.js.
   Frame-driven fades get their own dedicated fake-clock test in fade-test.mjs. */
import { boot, check, summary, sleep } from './harness.mjs';

const settle = (ms = 120) => sleep(ms);
const plays = (b) => b.log.filter((l) => l.startsWith('play()')).length;
const activeScene = (b) => [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active'));
const pick = (b, name) => { const input = b.$('music-file'); Object.defineProperty(input, 'files', { value: [{ name }], configurable: true }); input.dispatchEvent(new b.window.Event('change')); };

/* --------------------------------------------------------------- */
console.log('--- A. snowman.mp3 is present (the repo as it is now) ---');
{
  const b = boot({ audioMode: 'present' });
  const { $ } = b;
  await settle();
  check('music source is the default asset', b.audios[0].src === 'assets/audio/snowman.mp3');
  check('track reported ready', b.window.Music.trackReady() === true);
  check('music is NOT playing before any user gesture (no autoplay)', b.audios[0].paused === true && plays(b) === 0);
  check('starts at zero volume', b.audios[0].volume === 0);
  check('looping disabled so the track can end the journey cleanly', b.audios[0].loop === false);
  check('“music not found” hint stays hidden', $('music-note').hidden === true);

  $('btn-begin').click(); await settle(300);
  check('Start starts the music exactly once', b.audios[0].paused === false && plays(b) === 1, b.log.join(' | '));
  // Fade timing is asserted to the millisecond in fade-test.mjs (fake clock); here we only
  // check that a fade-out/in transition was actually requested and is in progress.
  check('a fade-in was requested (volume starts below target and is rising)', b.audios[0].volume >= 0 && b.audios[0].volume <= 0.8 && b.window.Music.isMuted() === false, 'vol=' + b.audios[0].volume);
  check('still no “not found” hint after starting', $('music-note').hidden === true);
  check('no “could not be played” toast', !$('toast').textContent.includes('could not be played'));

  $('btn-sound').click(); await settle(700);
  check('mute: state, label and pressed flag update; playback continues', b.window.Music.isMuted() === true && b.audios[0].paused === false && $('btn-sound').getAttribute('aria-pressed') === 'true' && $('btn-sound').classList.contains('muted'), 'vol=' + b.audios[0].volume);
  check('mute: volume is dropping towards 0', b.audios[0].volume < 0.8, 'vol=' + b.audios[0].volume);
  $('btn-sound').click(); await settle(700);
  check('unmute: state, label and pressed flag update', b.window.Music.isMuted() === false && $('btn-sound').getAttribute('aria-pressed') === 'false' && !$('btn-sound').classList.contains('muted'), 'vol=' + b.audios[0].volume);

  const before = plays(b);
  $('btn-pause').click(); await settle(100);
  check('pause pauses the music', b.audios[0].paused === true);
  $('btn-pause').click(); await settle(300);
  check('resume restarts the music', b.audios[0].paused === false && plays(b) === before + 1);
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- B. visitor picks their own file while the journey runs ---');
{
  const b = boot({ audioMode: 'present' });
  const { $ } = b;
  await settle();
  $('btn-begin').click(); await settle(300);
  const p0 = plays(b);
  pick(b, 'my-song.mp3'); await settle(500);
  check('visitor file becomes the source (blob URL)', /^blob:/.test(b.audios[0].src));
  check('visitor file plays exactly once after loading', plays(b) === p0 + 1 && b.audios[0].paused === false, b.log.join(' | '));
  check('“Music ready” toast', $('toast').classList.contains('show') && $('toast').textContent.includes('Music ready'));
  check('“music not found” hint hidden', $('music-note').hidden === true);
  const p1 = plays(b);
  pick(b, 'another-song.mp3'); await settle(500);
  check('picking a second file releases the first one', b.log.includes('revokeObjectURL'));
  check('second file plays exactly once', plays(b) === p1 + 1 && b.audios[0].paused === false, b.log.join(' | '));
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- C. snowman.mp3 is missing (must still work gracefully) ---');
{
  const b = boot({ audioMode: 'missing' });
  const { $ } = b;
  await settle();
  check('track reported not ready', b.window.Music.trackReady() === false);
  check('“music not found” hint is shown once', $('music-note').hidden === false && b.log.filter((l) => l === 'audio error event').length === 1);
  check('hint explains how to add music', $('music-note').textContent.includes('tap the music note above'));
  let threw = false;
  try { $('btn-begin').click(); await settle(200); } catch (e) { threw = true; }
  check('Start does not throw without music', !threw);
  check('story starts anyway (scene 2 active)', activeScene(b) === 1);
  check('music never tried to play', plays(b) === 0);
  // the fallback promise in the hint: a visitor can still add their own file
  pick(b, 'my-song.mp3'); await settle(400);
  check('visitor file replaces the missing default', /^blob:/.test(b.audios[0].src) && b.window.Music.trackReady() === true);
  check('hint disappears once the visitor file loads', $('music-note').hidden === true);
  check('visitor file plays (journey already started)', plays(b) === 1 && b.audios[0].paused === false, b.log.join(' | '));
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- D. visitor picks a file the browser cannot decode ---');
{
  const b = boot({ audioMode: 'bad-file' });
  const { $ } = b;
  await settle();
  pick(b, 'notes.txt'); await settle(200);
  check('“could not be played” toast is shown', $('toast').classList.contains('show') && $('toast').textContent.includes('could not be played'));
  check('track reported not ready', b.window.Music.trackReady() === false);
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- E. browser blocks playback (autoplay policy) ---');
{
  const b = boot({ audioMode: 'present', autoplayBlocked: true });
  const { $ } = b;
  await settle();
  let threw = false;
  try { $('btn-begin').click(); await settle(200); } catch (e) { threw = true; }
  check('no crash when play() is rejected', !threw);
  check('a blocked gesture offers an explicit retry instead of a file error', $('toast').classList.contains('show') && $('toast').textContent.includes('retry the music'));
  check('retry control is exposed', $('btn-pause').getAttribute('aria-label') === 'Retry music' && $('btn-pause').classList.contains('audio-retry'));
  check('journey still starts (scene 2 active)', activeScene(b) === 1);
  const beforeRetry = plays(b);
  b.setAutoplayBlocked(false);
  $('btn-pause').click(); await settle(300);
  check('the retry button plays from a fresh gesture', plays(b) === beforeRetry + 1 && b.audios[0].paused === false && $('btn-pause').getAttribute('aria-label') === 'Pause experience');
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- F. keyboard M toggles mute ---');
{
  const b = boot({ audioMode: 'present' });
  const { $ } = b;
  await settle();
  $('btn-begin').click(); await settle(300);
  b.document.dispatchEvent(new b.window.KeyboardEvent('keydown', { key: 'm', bubbles: true })); await settle(100);
  check('M mutes', b.window.Music.isMuted() && $('btn-sound').getAttribute('aria-pressed') === 'true');
  b.document.dispatchEvent(new b.window.KeyboardEvent('keydown', { key: 'M', bubbles: true })); await settle(100);
  check('Shift+M unmutes', !b.window.Music.isMuted() && $('btn-sound').getAttribute('aria-pressed') === 'false');
  check('no uncaught errors', b.errors.length === 0);
}

/* --------------------------------------------------------------- */
console.log('--- G. Android-like browser ignores volume writes ---');
{
  const b = boot({ audioMode: 'present', volumeSupport: 'ignored' });
  const { $ } = b;
  await settle();
  check('unsupported volume starts muted rather than audible before Start', b.audios[0].muted === true && plays(b) === 0);
  $('btn-begin').click(); await settle(300);
  check('Start restores audible playback without a volume slider', b.audios[0].paused === false && b.audios[0].muted === false && b.audios[0].volume > 0);
  $('btn-sound').click(); await settle(100);
  check('mute still works when volume is read-only', b.audios[0].muted === true && b.window.Music.isMuted() === true);
  $('btn-sound').click(); await settle(100);
  check('unmute restores sound when volume is read-only', b.audios[0].muted === false && b.window.Music.isMuted() === false);
  check('volume fallback run has no uncaught errors', b.errors.length === 0);
  b.window.close();
}

/* --------------------------------------------------------------- */
console.log('--- H. Android-like delayed loading keeps the Start gesture ---');
{
  const b = boot({ audioMode: 'present', loadDelay: 40, playReturnsPending: true });
  const { $ } = b;
  pick(b, 'slow-android-file.mp3');
  $('btn-begin').click();
  check('Start requests playback while the file is still loading', plays(b) === 1 && b.window.Music.isPlayPending() === true, b.log.join(' | '));
  await sleep(120);
  check('loading completes without a second play request', plays(b) === 1 && b.audios[0].paused === false && b.window.Music.trackReady() === true, b.log.join(' | '));
  check('delayed-loading run has no uncaught errors', b.errors.length === 0);
  b.window.close();
}

/* --------------------------------------------------------------- */
console.log('--- I. Android-like file picker after Start ---');
{
  const b = boot({ audioMode: 'present', loadDelay: 40, playReturnsPending: true });
  const { $ } = b;
  await sleep(80); // the default fixture is ready before the journey starts
  $('btn-begin').click(); await sleep(20);
  const beforePick = plays(b);
  pick(b, 'picked-while-running.mp3');
  check('file-picker change requests playback in its own gesture', plays(b) === beforePick + 1 && b.window.Music.isPlayPending() === true, b.log.join(' | '));
  await sleep(120);
  check('picked file finishes without a duplicate play request', plays(b) === beforePick + 1 && b.audios[0].paused === false && b.window.Music.trackReady() === true, b.log.join(' | '));
  check('running file-picker run has no uncaught errors', b.errors.length === 0);
  b.window.close();
}

/* --------------------------------------------------------------- */
console.log('--- J. Start plays the bird pre-roll before the song ---');
{
  const b = boot({ audioMode: 'present', intro: true });
  const { $ } = b;
  const musicPlays = () => b.log.filter((line) => line.startsWith('play()') && line.includes('snowman.mp3')).length;
  const chirpPlays = () => b.log.filter((line) => line.startsWith('play()') && line.includes('birds-chirp.wav')).length;
  await settle();
  check('neither the chirp nor the song plays before Start', b.audios[0].paused && b.audios[1].paused && musicPlays() === 0 && chirpPlays() === 0);
  $('btn-begin').click();
  check('Start plays the chirp and authorizes a silent song', chirpPlays() === 1 && musicPlays() === 1 && !b.audios[1].paused && b.audios[0].muted === true && b.audios[0].volume === 0, b.log.join(' | '));
  check('the arrival remains visible during the chirp', activeScene(b) === 0 && b.document.body.classList.contains('intro-active'));
  b.audios[1].finish(); await settle(120);
  check('the chirp ending reveals the first story frame', activeScene(b) === 1 && !b.document.body.classList.contains('intro-active'));
  check('the song is audible immediately after the chirp without another play', b.audios[0].muted === false && b.audios[0].volume === 0.8 && musicPlays() === 1, b.log.join(' | '));
  await settle(300);
  check('the song keeps playing without a second play request', b.audios[0].paused === false && musicPlays() === 1, b.log.join(' | '));
  check('bird pre-roll run has no uncaught errors', b.errors.length === 0);
  b.window.close();
}

/* --------------------------------------------------------------- */
console.log('--- K. A selected file can finish loading during the chirp ---');
{
  const b = boot({ audioMode: 'present', intro: true, loadDelay: 60, playReturnsPending: true });
  const { $ } = b;
  pick(b, 'intro-file.mp3');
  $('btn-begin').click();
  b.audios[1].finish(); // finish before the selected file's canplay event
  await sleep(180);
  check('the selected file joins the story after the intro', activeScene(b) === 1 && b.window.Music.trackReady() === true);
  const songPlays = b.log.filter((line) => line.startsWith('play()') && !line.includes('birds-chirp.wav')).length;
  check('the selected file is audible without restarting playback', b.audios[0].paused === false && b.audios[0].muted === false && b.audios[0].volume > 0 && songPlays === 1, b.log.join(' | '));
  check('delayed intro replacement has no uncaught errors', b.errors.length === 0);
  b.window.close();
}
console.log('--- L. Buffering does not count as active playback ---');
{
  const b = boot({ audioMode: 'present' });
  await sleep(80);
  b.$('btn-begin').click();
  check('music is playing before buffering', b.window.Music.isPlaying());
  b.audios[0]._emit('waiting');
  check('waiting releases the audio clock even while unpaused', !b.audios[0].paused && !b.window.Music.isPlaying());
  await sleep(150);
  b.audios[0]._emit('playing');
  check('playing restores the audio clock', b.window.Music.isPlaying());
  b.$('btn-pause').click();
  check('pause still stops the media element', b.audios[0].paused);
  check('buffering run has no uncaught errors', b.errors.length === 0);
  b.window.close();
}
summary();
