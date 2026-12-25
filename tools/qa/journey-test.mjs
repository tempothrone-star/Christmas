/* Full journey run-through for the current 16-beat story, with audio present and missing. */
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { boot, check, summary, sleep, ROOT } from './harness.mjs';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

console.log('--- Timing budget (about 1 min 40 s) ---');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const texts = [...src.matchAll(/text: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\u2019/g, '’').replace(/\\'/g, "'"));
  check('story has 16 beats', texts.length === 16);
  check('every beat is 8–32 words (readable)', texts.every((t) => { const w = t.split(/\s+/).length; return w >= 8 && w <= 32; }));
  const words = texts.reduce((a, t) => a + t.split(/\s+/).length, 0);
  check('story is at least 300 words (' + words + ')', words >= 300);
  const beatDur = (t, last) => Math.max(3500, t.split(/\s+/).length * 200 + 850) + (last ? 1200 : 0);
  const story = texts.reduce((a, t, i) => a + beatDur(t, i === texts.length - 1), 0) / 1000;
  const lines = [...html.matchAll(/data-greet[^>]*>([^<]+)</g)].map((m) => m[1]);
  const greeting = (700 + lines.reduce((a, l) => a + l.trim().split(/\s+/).length * 40 + 700, 0) + 1200) / 1000;
  const train = Number(/enterTrain[\s\S]*?scheduler\.after\((\d+), function \(\) \{ goToScene\(3\); \}\);/.exec(src)[1]) / 1000;
  const celeb = Number(/enterCelebration[\s\S]*?scheduler\.after\((\d+), function \(\) \{ goToScene\(4\); \}\);/.exec(src)[1]) / 1000;
  const total = story + train + celeb + greeting;
  console.log('  info  story ' + story.toFixed(1) + 's | train ' + train + 's | celebration ' + celeb + 's | greeting ' + greeting.toFixed(1) + 's | TOTAL ' + total.toFixed(1) + 's (' + Math.floor(total / 60) + 'm ' + Math.round(total % 60) + 's)');
  check('whole journey lasts 95–115 s (about 1:40)', total >= 95 && total <= 115);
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
