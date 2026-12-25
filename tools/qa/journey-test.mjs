/* Full journey run-through for the 16-beat story and the 2:52 reference timeline,
   with audio present and missing. */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { boot, check, summary, sleep, ROOT } from './harness.mjs';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const REF = 172.269;
const activeScene = (b) => [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active'));
const pick = (b, name) => {
  const input = b.$('music-file');
  Object.defineProperty(input, 'files', { value: [{ name }], configurable: true });
  input.dispatchEvent(new b.window.Event('change'));
};
const seekReference = async (b, reference) => {
  const audio = b.audios[0];
  audio.currentTime = reference * audio.duration / REF;
  await sleep(70);
};

console.log('--- Timing budget (the committed 2:52 track) ---');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const texts = [...src.matchAll(/text: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\u2019/g, '’').replace(/\\'/g, "'"));
  check('story has 16 beats', texts.length === 16);
  check('every beat is 8–32 words (readable)', texts.every((t) => { const w = t.split(/\s+/).length; return w >= 8 && w <= 32; }));
  const words = texts.reduce((a, t) => a + t.split(/\s+/).length, 0);
  check('story is at least 300 words (' + words + ')', words >= 300);
  const constant = (name) => Number(new RegExp('var ' + name + ' = ([0-9.]+);').exec(src)[1]);
  const total = constant('REFERENCE_DURATION');
  const storyEnd = constant('STORY_END');
  const trainEnd = constant('TRAIN_END');
  const celebrationEnd = constant('CELEBRATION_END');
  const story = storyEnd;
  const train = trainEnd - storyEnd;
  const celeb = celebrationEnd - trainEnd;
  const greeting = total - celebrationEnd;
  const lines = [...html.matchAll(/data-greet[^>]*>([^<]+)</g)].map((m) => m[1]);
  const greetingWords = lines.reduce((a, l) => a + l.trim().split(/\s+/).length, 0);
  check('greeting is preserved verbatim (97 words)', greetingWords === 97);
  check('reference timeline matches the decoded MP3 (172.269 s)', Math.abs(total - 172.269) < 0.001);
  check('scene boundaries are ordered and fit the track', storyEnd > 0 && trainEnd > storyEnd && celebrationEnd > trainEnd && celebrationEnd < total);
  console.log('  info  story ' + story.toFixed(1) + 's | train ' + train.toFixed(1) + 's | celebration ' + celeb.toFixed(1) + 's | greeting/finale ' + greeting.toFixed(1) + 's | TOTAL ' + total.toFixed(3) + 's (' + Math.floor(total / 60) + 'm ' + (total % 60).toFixed(3) + 's)');
  check('whole journey lasts 2:52 (170–174 s)', total >= 170 && total <= 174);
}

/* ================================================================ */
for (const audioMode of ['present', 'missing']) {
  console.log(`\n===== Full run-through, audio file ${audioMode} =====`);
  const b = boot({ audioMode });
  const { $ } = b;
  const active = () => [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active'));
  const cap = () => $('caption-text').textContent;
  const IN = (id) => $(id).classList.contains('in');

  check('scene 1 active, stars drawn, greeting split into words', active() === 0 && b.document.querySelectorAll('.stars circle.star').length > 100 && b.document.querySelectorAll('[data-greet] span').length > 60);
  check('bunny and owl exist in story, celebration and greeting', ['char-bunny', 'char-owl', 'c4-bunny', 'c4-owl', 'c5-bunny', 'c5-owl'].every((id) => $(id)));
  $('btn-begin').click(); await sleep(60);
  check('Begin the Journey -> scene 2, beat 1 about Lumi and the dark star', active() === 1 && cap().includes('little fox named Lumi') && cap().includes('great Christmas tree'));
  const beats = [cap()]; const s2 = $('scene-2');
  const expect = [
    ['dark star', () => cap().includes('star had gone dark')],
    ['Lumi sets out (walking)', () => s2.classList.contains('walking')],
    ['lantern found', () => IN('char-lantern') && !s2.classList.contains('walking')],
    ['glow stage 1', () => s2.classList.contains('beat-5')],
    ['snowman', () => IN('char-snowman')],
    ['snowman dialogue', () => cap().includes('said the snowman')],
    ['bird', () => IN('char-bird')],
    ['bunny “Wait for me!”', () => IN('char-bunny') && cap().includes('Wait for me')],
    ['traveller arrives (still sad)', () => IN('char-traveller') && !$('char-traveller').classList.contains('happy')],
    ['traveller dialogue', () => cap().includes('followed a light that kept fading')],
    ['light shared: happy, glow stage 2', () => $('char-traveller').classList.contains('happy') && $('char-lantern').classList.contains('shared') && s2.classList.contains('beat-12')],
    ['everyone walks together', () => s2.classList.contains('walking') && cap().includes('bunny, and the traveller')],
    ['owl, glow stage 3', () => IN('char-owl') && s2.classList.contains('beat-14')],
    ['village remembers', () => cap().includes('never about the star')],
    ['central message', () => cap().includes('smallest light')]
  ];
  for (const [label, fn] of expect) { $('stage').click(); await sleep(15); beats.push(cap()); check('beat ' + (beats.length) + ': ' + label, fn()); }
  check('16 distinct captions', new Set(beats).size === 16 && beats.every((t) => t.length > 20));
  $('stage').click(); await sleep(40);
  check('story ends -> scene 3 train; story state cleaned up', active() === 2 && $('scene-3').classList.contains('running') && ['char-fox', 'char-snowman', 'char-bird', 'char-traveller', 'char-lantern', 'char-bunny', 'char-owl'].every((id) => !IN(id)) && !s2.className.match(/beat-|walking/));
  await sleep(1800);
  check('train caption 1', cap().includes('winter train raced through the snow'));
  $('btn-skip').click(); await sleep(40);
  check('skip -> scene 4 celebration', active() === 3 && $('scene-4').classList.contains('celebration-on') && !$('scene-3').classList.contains('running'));
  await sleep(1200);
  check('ornaments lighting up', b.document.querySelectorAll('#scene-4 .orn.lit').length >= 3);
  $('btn-skip').click(); await sleep(40);
  check('skip -> scene 5 greeting', active() === 4 && !$('scene-4').classList.contains('celebration-on'));
  await sleep(1300);
  check('greeting starts revealing', b.document.querySelector('[data-greet]').classList.contains('in'));
  $('btn-skip').click(); await sleep(40);
  const text = [...b.document.querySelectorAll('[data-greet]')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()).join(' | ');
  check('whole greeting revealed, finale shown, exact final message', $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again' && text.startsWith('Greetings, my friend.') && text.includes('Anyways, MERRY CHRISTMAS!') && text.endsWith('may your journey through life be filled with beautiful surprises.') && b.document.querySelector('.finale-text').textContent === 'MERRY CHRISTMAS');
  $('cta').click(); await sleep(40);
  check('Experience Again -> back to scene 1, everything reset', active() === 0 && !$('finale').classList.contains('show') && $('caption-text').textContent === '' && !$('rest-title').classList.contains('show'));
  check('music hint on scene 1 is ' + (audioMode === 'present' ? 'hidden' : 'shown'), audioMode === 'present' ? $('music-note').hidden === true : $('music-note').hidden === false);
  check('music ' + (audioMode === 'present' ? 'started once on Begin' : 'never attempted'), audioMode === 'present' ? b.log.filter((l) => l.startsWith('play()')).length === 1 : b.log.filter((l) => l.startsWith('play()')).length === 0);
  check('no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- Controls, keyboard and auto-pause ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  $('btn-sound').click(); check('mute toggles state + aria-pressed', $('btn-sound').classList.contains('muted') && $('btn-sound').getAttribute('aria-pressed') === 'true');
  $('btn-sound').click(); check('unmute', !$('btn-sound').classList.contains('muted'));
  $('btn-begin').click(); await sleep(40);
  $('btn-pause').click(); const c1 = $('caption-text').textContent; await sleep(200);
  check('pause freezes the story', b.document.body.classList.contains('paused') && $('caption-text').textContent === c1);
  $('btn-pause').click(); check('resume', !b.document.body.classList.contains('paused'));
  b.document.dispatchEvent(new b.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(40);
  check('ArrowRight skips to the train', [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active')) === 2);
  b.document.dispatchEvent(new b.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(40);
  check('ArrowRight again -> celebration', [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active')) === 3);
  check('skip button label describes the next scene', /skip/i.test($('btn-skip').getAttribute('aria-label')));
  check('progress status announced for screen readers', /Scene \d of 5/.test($('scene-status').textContent));
  check('no uncaught errors', b.errors.length === 0);
}

console.log('\n--- prefers-reduced-motion ---');
{
  const b = boot({ reduced: true, audioMode: 'present' }); const { $ } = b;
  const active = () => [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active'));
  $('btn-begin').click(); await sleep(6200);
  check('story waits for taps instead of auto-advancing', $('caption-text').textContent.includes('little fox named Lumi') && active() === 1);
  for (let i = 0; i < 16; i++) { $('stage').click(); await sleep(8); }
  check('16 taps reach the train', active() === 2);
  await sleep(12600);
  check('train waits for Continue instead of moving on', active() === 2 && !$('cta').hidden && $('cta').textContent === 'Continue');
  $('cta').click(); await sleep(30);
  $('btn-skip').click(); await sleep(30); $('btn-skip').click(); await sleep(30);
  check('skip reveals the whole greeting and the finale', $('finale').classList.contains('show') && $('cta').textContent === 'Experience Again');
  $('cta').click(); await sleep(30);
  check('replay returns to scene 1', active() === 0);
  check('music still works with reduced motion', b.window.Music.trackReady() === true);
  check('no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- audio.currentTime drives the whole timeline ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  const cap = () => $('caption-text').textContent;
  await sleep(30);
  $('btn-begin').click(); await sleep(40);
  await seekReference(b, 40);
  check('40 s reference cue shows the snowman story beat', activeScene(b) === 1 && cap().includes('snowman'));
  check('the fake MP3 clock is being read directly', Math.abs(b.audios[0].currentTime - 40) < 0.2, 'currentTime=' + b.audios[0].currentTime);
  await seekReference(b, 120);
  check('120 s reference cue enters the train scene', activeScene(b) === 2 && $('scene-3').classList.contains('running'));
  await seekReference(b, 50);
  check('backward seek rebuilds earlier characters and caption', activeScene(b) === 1 && cap().includes('said the snowman') && !$('char-bird').classList.contains('in'));
  await seekReference(b, 145);
  check('145 s reference cue enters the unchanged greeting', activeScene(b) === 4 && b.document.querySelector('[data-greet]').classList.contains('in'));
  await seekReference(b, 170);
  check('late reference cues show the finale and replay CTA', $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again');
  b.audios[0].finish(); await sleep(40);
  check('track end pauses cleanly at the completed finale', b.audios[0].paused && $('finale').classList.contains('show') && $('cta').textContent === 'Experience Again');
  check('audio-clock run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- visitor music is fitted proportionally ---');
{
  const b = boot({ audioMode: 'present', visitorDuration: 100 }); const { $ } = b;
  const cap = () => $('caption-text').textContent;
  await sleep(30);
  $('btn-begin').click(); await sleep(40);
  await seekReference(b, 60);
  const before = cap();
  pick(b, 'short-song.mp3'); await sleep(120);
  check('visitor file supplies a different duration', b.audios[0].duration === 100);
  check('replacement preserves fractional journey progress', Math.abs(b.audios[0].currentTime / b.audios[0].duration - 60 / REF) < 0.03, 'fraction=' + (b.audios[0].currentTime / b.audios[0].duration));
  check('replacement keeps the current story caption', activeScene(b) === 1 && cap() === before, cap());
  await seekReference(b, 120);
  const trainMove = $('scene-3').querySelector('.train-move');
  check('continuous train animation duration is proportionally scaled', Math.abs(parseFloat(trainMove.style.animationDuration) - 17 * 100 / REF) < 0.001, trainMove.style.animationDuration);
  check('continuous train animation phase follows the reference clock', Math.abs(parseFloat(trainMove.style.animationDelay) + 4 * 100 / REF) < 0.1, trainMove.style.animationDelay);
  await seekReference(b, 128);
  check('the same reference cue maps onto the shorter track', activeScene(b) === 3 && $('scene-4').classList.contains('celebration-on'));
  b.audios[0].finish(); await sleep(40);
  check('short visitor track ends at the finale, not a loop', b.audios[0].paused && $('finale').classList.contains('show') && b.audios[0].loop === false);
  check('replacement run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- scheduler fallback advances without a playable track ---');
{
  const b = boot({ audioMode: 'missing', clockScale: 100 }); const { $ } = b;
  await sleep(30);
  $('btn-begin').click();
  const first = $('caption-text').textContent;
  await sleep(140);
  check('fallback clock advances the story while audio is paused', activeScene(b) === 1 && $('caption-text').textContent !== first && b.audios[0].paused);
  check('fallback never attempts playback', b.log.filter((l) => l.startsWith('play()')).length === 0);
  $('btn-pause').click();
  check('fallback run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- automatic full playback reaches the finale ---');
for (const audioMode of ['present', 'missing']) {
  const b = boot({ audioMode, clockScale: 100 }); const { $ } = b;
  await sleep(30);
  $('btn-begin').click(); await sleep(2200);
  check('automatic ' + audioMode + ' run reaches the greeting and finale', activeScene(b) === 4 && $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again');
  check('automatic ' + audioMode + ' run leaves audio paused at track end', b.audios[0].paused === true);
  check('automatic ' + audioMode + ' run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
  b.window.close();
}

console.log('\n--- Fragile environments no longer break the page ---');
{
  const b = boot({ raf: 'none', audioMode: 'present' }); const { $ } = b;
  await sleep(60);
  check('no requestAnimationFrame: page loads without errors', b.errors.length === 0, JSON.stringify(b.errors));
  let threw = false; try { $('btn-begin').click(); $('stage').click(); $('btn-pause').click(); $('btn-pause').click(); } catch (e) { threw = true; }
  await sleep(200);
  check('no requestAnimationFrame: journey can be started and used', !threw && [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active')) === 1 && $('caption-text').textContent.length > 10);
  await sleep(2900); // longer than the 2.5 s fade-in
  check('no requestAnimationFrame: music plays and is not left silent at volume 0', b.audios[0].paused === false && b.audios[0].volume === 0.8, 'vol=' + b.audios[0].volume + ' paused=' + b.audios[0].paused);
  check('no requestAnimationFrame: still no errors afterwards', b.errors.length === 0, JSON.stringify(b.errors));
}
{
  const b = boot({ serviceWorker: false, audioMode: 'present' });
  await sleep(150);
  check('no navigator.serviceWorker (e.g. some private modes): page loads without errors', b.errors.length === 0, JSON.stringify(b.errors));
  check('journey still starts', (() => { b.$('btn-begin').click(); return [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active')) === 1; })());
  check('no errors after starting', b.errors.length === 0, JSON.stringify(b.errors));
}
{
  const b = boot({ serviceWorker: true, audioMode: 'present' });
  await sleep(200);
  check('service worker: jsdom fired its own load event -> sw.js registered exactly once', JSON.stringify(b.registered) === '["sw.js"]', JSON.stringify(b.registered));
  check('service worker: location is http on localhost, which the app accepts', b.window.location.protocol === 'http:' && b.window.location.hostname === 'localhost');
  check('no errors', b.errors.length === 0, JSON.stringify(b.errors));
}
{
  // a register() that throws synchronously must not break the load handler
  const b = boot({ serviceWorker: true, audioMode: 'present' });
  b.window.navigator.serviceWorker.register = () => { throw new Error('SecurityError'); };
  await sleep(200);
  let threw = false; try { b.window.dispatchEvent(new b.window.Event('load')); } catch (e) { threw = true; }
  await sleep(50);
  check('service worker register() throwing synchronously: no error reaches the page', !threw && b.errors.length === 0, JSON.stringify(b.errors));
}
summary();
