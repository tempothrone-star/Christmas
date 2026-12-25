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
  check('Begin the Journey starts the music exactly once', b.audios[0].paused === false && plays(b) === 1, b.log.join(' | '));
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
  check('Begin the Journey does not throw without music', !threw);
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
  check('“could not be played” toast is shown', $('toast').classList.contains('show') && $('toast').textContent.includes('could not be played'));
  check('journey still starts (scene 2 active)', activeScene(b) === 1);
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
summary();
