/* Full journey regression tests for the eight-scene, 20-beat experience.
   The tests use scene IDs rather than numeric positions so adding a chapter
   does not silently invalidate the entire suite. */
import fs from 'node:fs';
import path from 'node:path';
import { boot, check, summary, sleep, ROOT } from './harness.mjs';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const REF = 172.269;
const activeId = (b) => b.document.querySelector('.scene.active')?.id;
const activeIndex = (b) => [...b.document.querySelectorAll('.scene')].findIndex((s) => s.classList.contains('active'));
const cap = (b) => b.$('caption-text').textContent;
const hasClass = (b, id, name) => b.$(id)?.classList.contains(name) === true;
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
const clickActiveStage = (b) => {
  const stage = b.document.querySelector('.scene.active .stage');
  if (stage) stage.click();
  return Boolean(stage);
};

console.log('--- Timing and scene budget (the committed 2:52 track) ---');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const texts = [...src.matchAll(/text: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\u2019/g, '’').replace(/\\'/g, "'"));
  const storyScenes = [...src.matchAll(/scene: '([^']+)'/g)].map((m) => m[1]);
  check('story has 20 beats', texts.length === 20);
  check('story uses four distinct locations', new Set(storyScenes).size === 4 && ['scene-2', 'scene-lantern', 'scene-snowman', 'scene-friends'].every((id) => storyScenes.includes(id)));
  check('every beat is 8–32 words (readable)', texts.every((t) => { const w = t.split(/\s+/).length; return w >= 8 && w <= 32; }));
  const words = texts.reduce((a, t) => a + t.split(/\s+/).length, 0);
  check('story contains the expanded manuscript (' + words + ' words)', words >= 330);
  const constant = (name) => Number(new RegExp('var ' + name + ' = ([0-9.]+);').exec(src)[1]);
  const total = constant('REFERENCE_DURATION');
  const storyEnd = constant('STORY_END');
  const trainEnd = constant('TRAIN_END');
  const celebrationEnd = constant('CELEBRATION_END');
  const lines = [...html.matchAll(/data-greet[^>]*>([^<]+)</g)].map((m) => m[1]);
  const greetingWords = lines.reduce((a, l) => a + l.trim().split(/\s+/).length, 0);
  check('Christmas wish fits the reading budget', greetingWords >= 65 && greetingWords <= 105 && lines.includes('MERRY CHRISTMAS!'));
  check('eight scenes and eight progress dots', (html.match(/<section class="scene /g) || []).length === 8 && (html.match(/class="dot"/g) || []).length === 8);
  check('Start and Experience Again are the only primary buttons', (html.match(/<button class="btn /g) || []).length === 2 && html.includes('id="btn-begin" type="button">Start</button>') && html.includes('id="cta" type="button" hidden>Experience Again</button>') && !html.includes('Continue'));
  check('reference timeline matches the decoded MP3 (172.269 s)', Math.abs(total - 172.269) < 0.001);
  check('scene boundaries are ordered and fit the track', storyEnd > 0 && trainEnd > storyEnd && celebrationEnd > trainEnd && celebrationEnd < total);
  console.log('  info  story ' + storyEnd.toFixed(1) + 's | train ' + (trainEnd - storyEnd).toFixed(1) + 's | celebration ' + (celebrationEnd - trainEnd).toFixed(1) + 's | greeting/finale ' + (total - celebrationEnd).toFixed(1) + 's | TOTAL ' + total.toFixed(3) + 's');
  check('whole journey lasts 2:52 (170–174 s)', total >= 170 && total <= 174);
}

console.log('--- Background artwork ---');
{
  check('shared alpine and snow artwork is present', ['alpine-horizon', 'snow-contours', 'sky-haze', 'portrait-framing'].every((id) => html.includes('<symbol id="' + id + '"')));
  check('backgrounds reuse the alpine horizon', (html.match(/href="#alpine-horizon"/g) || []).length >= 12);
  const css = fs.readFileSync(path.join(ROOT, 'css/main.css'), 'utf8');
  check('portrait scenery and reduced-motion haze are covered', css.includes('.moon-arrival') && css.includes('.moon-train') && css.includes('.sky-haze { animation: none !important;'));
}
console.log('--- Android compatibility safeguards ---');
{
  const css = fs.readFileSync(path.join(ROOT, 'css/main.css'), 'utf8');
  const snow = fs.readFileSync(path.join(ROOT, 'js/snow.js'), 'utf8');
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  const controller = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const useTags = [...html.matchAll(/<use\b[^>]*>/g)].map(match => match[0]);
  check('Android viewport handles cover and interactive resizing', html.includes('width=device-width') && html.includes('viewport-fit=cover') && html.includes('interactive-widget=resizes-content'));
  check('every SVG use has a legacy Android xlink fallback', useTags.length > 0 && useTags.every(tag => {
    const href = tag.match(/\shref="([^"]+)"/)?.[1];
    const fallback = tag.match(/\sxlink:href="([^"]+)"/)?.[1];
    return Boolean(href && href === fallback);
  }));
  check('touch controls and dynamic viewport have mobile CSS', css.includes('touch-action: manipulation') && css.includes('100dvh') && css.includes('safe-area-inset-bottom') && css.includes('@media (pointer: coarse)'));
  check('Android viewport/orientation changes resize the snow canvas', snow.includes('visualViewport') && snow.includes('orientationchange'));
  check('audio manager and controller expose gesture-time playback', audio.includes('playFromGesture') && audio.includes('allowLoading') && (controller.match(/Music\.playFromGesture\(\)/g) || []).length >= 3);
  check('tap-to-continue prompts are removed', !html.includes('tap-hint') && !/Tap to (move on|Continue)/i.test(html));
  check('bird intro and organic animation assets are present', html.includes('intro-bird') && css.includes('introChirpBird') && css.includes('birdFlutter') && css.includes('walkBob') && fs.existsSync(path.join(ROOT, 'assets/audio/birds-chirp.wav')));
  check('village houses stay anchored while nearby trees scroll', (html.match(/class="[^"]*village-landmark/g) || []).length === 2 && css.includes('.village-landmark { transform: none; }') && !css.includes('.scene-story.active .village-parallax'));
  check('lantern is carried through later chapters', (html.match(/class="carried-lantern"/g) || []).length === 3 && css.includes('#scene-lantern.picked-up .carried-lantern') && controller.includes("'picked-up'"));
}

const expectedBeats = [
  ['scene-2', 'little fox named Lumi', (b) => hasClass(b, 'char-fox', 'in')],
  ['scene-2', 'star had gone dark', () => true],
  ['scene-2', 'set out through the snow', (b) => hasClass(b, 'scene-2', 'walking') && b.document.querySelectorAll('#scene-2 .walking-scenery').length === 2],
  ['scene-lantern', 'tiny lantern glowing', (b) => hasClass(b, 'glade-lantern', 'in') && hasClass(b, 'scene-lantern', 'discovered')],
  ['scene-lantern', 'It was small', (b) => hasClass(b, 'scene-lantern', 'glowing')],
  ['scene-lantern', 'Silver sparks', (b) => hasClass(b, 'scene-lantern', 'picked-up')],
  ['scene-snowman', 'met a snowman', (b) => hasClass(b, 'clearing-snowman', 'in')],
  ['scene-snowman', 'said the snowman', (b) => hasClass(b, 'scene-snowman', 'talking')],
  ['scene-snowman', 'tiny bird', (b) => hasClass(b, 'clearing-bird', 'in') && hasClass(b, 'scene-snowman', 'singing')],
  ['scene-snowman', 'shared his scarf', (b) => hasClass(b, 'scene-snowman', 'together') && Boolean(b.document.querySelector('#clearing-fox .carried-lantern'))],
  ['scene-snowman', 'Wait for me', (b) => hasClass(b, 'clearing-bunny', 'in')],
  ['scene-friends', 'came a traveller', (b) => hasClass(b, 'trail-traveller', 'in') && hasClass(b, 'scene-friends', 'arrived')],
  ['scene-friends', 'kept fading', (b) => hasClass(b, 'scene-friends', 'listening')],
  ['scene-friends', 'owl drew a map', (b) => hasClass(b, 'trail-owl', 'in')],
  ['scene-friends', 'walk with us', (b) => Boolean(b.document.querySelector('#trail-fox .carried-lantern')) && hasClass(b, 'scene-friends', 'together') && hasClass(b, 'trail-traveller', 'happy')],
  ['scene-friends', 'walked on', (b) => hasClass(b, 'scene-friends', 'walking') && b.document.querySelectorAll('#scene-friends .walking-scenery').length === 1 && Boolean(b.document.querySelector('#scene-friends .trail-dashes'))],
  ['scene-friends', 'light grew brighter', (b) => hasClass(b, 'scene-friends', 'glowing') && hasClass(b, 'trail-owl', 'in')],
  ['scene-friends', 'village saw the light', (b) => hasClass(b, 'scene-friends', 'home')],
  ['scene-friends', 'conductor lifted', (b) => hasClass(b, 'trail-conductor', 'in') && hasClass(b, 'scene-friends', 'home')],
  ['scene-friends', 'smallest light', (b) => hasClass(b, 'scene-friends', 'home') && hasClass(b, 'scene-friends', 'glowing')]
];

for (const audioMode of ['present', 'missing']) {
  console.log(`\n===== Full eight-scene run-through, audio file ${audioMode} =====`);
  const b = boot({ audioMode });
  const { $ } = b;
  check('arrival, stars, eight scenes and split greeting initialize', activeId(b) === 'scene-1' && b.document.querySelectorAll('.stars circle.star').length > 100 && b.document.querySelectorAll('[data-greet] span').length > 60);
  check('all new chapter artwork and characters exist', ['scene-lantern', 'scene-snowman', 'scene-friends', 'glade-lantern', 'clearing-snowman', 'trail-owl'].every((id) => $(id)));
  // Let the fixture report a missing file before Start; a still-loading file
  // is intentionally allowed to request playback in the Start gesture.
  if (audioMode === 'missing') await sleep(20);
  $('btn-begin').click(); await sleep(60);
  check('Start enters the first story chapter', activeId(b) === 'scene-2' && cap(b).includes('little fox named Lumi'));
  const captions = [cap(b)];
  const visited = [activeId(b)];
  for (let i = 1; i < expectedBeats.length; i++) {
    const [scene, text, visual] = expectedBeats[i];
    const clicked = clickActiveStage(b);
    await sleep(12);
    captions.push(cap(b)); visited.push(activeId(b));
    check('beat ' + (i + 1) + ' enters ' + scene + ' with its new visual beat', clicked && activeId(b) === scene && cap(b).includes(text) && visual(b), cap(b));
  }
  check('20 distinct captions across four chapters', new Set(captions).size === 20 && ['scene-2', 'scene-lantern', 'scene-snowman', 'scene-friends'].every((id) => visited.includes(id)));
  clickActiveStage(b); await sleep(40);
  check('last story tap enters the train and cleans chapter state', activeId(b) === 'scene-3' && hasClass(b, 'scene-3', 'running') && b.document.querySelectorAll('.story-chapter .char.in').length === 0);
  await sleep(1000);
  check('train has a new conductor caption', cap(b).includes('Next stop'));
  $('btn-skip').click(); await sleep(1200);
  check('skip enters celebration and lights ornaments', activeId(b) === 'scene-4' && hasClass(b, 'scene-4', 'celebration-on') && b.document.querySelectorAll('#scene-4 .orn.lit').length >= 3);
  if (audioMode === 'present') await seekReference(b, 136);
  else await sleep(8200); // the no-audio fallback uses wall time, not media seeks
  check('celebration adds dancing and village-glow effects', hasClass(b, 'scene-4', 'friends-dance') && hasClass(b, 'scene-4', 'village-glow') && cap(b).length > 0);
  $('btn-skip').click(); await sleep(900);
  check('skip enters the Christmas wish', activeId(b) === 'scene-5' && b.document.querySelector('[data-greet]').classList.contains('in'));
  $('btn-skip').click(); await sleep(40);
  const text = [...b.document.querySelectorAll('[data-greet]')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()).join(' | ');
  check('whole greeting and finale are revealed', $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again' && text.startsWith('Dear friend,') && text.includes('MERRY CHRISTMAS!') && text.endsWith('plenty of beautiful surprises along the way.') && b.document.querySelector('.finale-text').textContent === 'MERRY CHRISTMAS');
  check('finale hides story captions and owns the greeting layout', b.document.body.classList.contains('greeting-active') && b.document.body.classList.contains('finale-active') && !$('caption').classList.contains('show'));
  $('cta').click(); await sleep(40);
  check('Experience Again resets every scene', activeId(b) === 'scene-1' && !$('finale').classList.contains('show') && $('caption-text').textContent === '' && !$('rest-title').classList.contains('show'));
  check('music hint reflects the ' + audioMode + ' fixture', audioMode === 'present' ? $('music-note').hidden === true : $('music-note').hidden === false);
  check('music ' + (audioMode === 'present' ? 'starts once on Start' : 'is never attempted'), audioMode === 'present' ? b.log.filter((l) => l.startsWith('play()')).length === 1 : b.log.filter((l) => l.startsWith('play()')).length === 0);
  check('full run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- Controls, chapter skipping and keyboard ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  $('btn-sound').click(); check('mute toggles state + aria-pressed', $('btn-sound').classList.contains('muted') && $('btn-sound').getAttribute('aria-pressed') === 'true');
  $('btn-sound').click(); check('unmute', !$('btn-sound').classList.contains('muted'));
  $('btn-begin').click(); await sleep(40);
  $('btn-pause').click(); const c1 = $('caption-text').textContent; const t1 = b.audios[0].currentTime; await sleep(180);
  check('pause freezes caption and audio clock', b.document.body.classList.contains('paused') && $('caption-text').textContent === c1 && b.audios[0].currentTime === t1);
  $('btn-pause').click(); check('resume', !b.document.body.classList.contains('paused'));
  for (const id of ['scene-lantern', 'scene-snowman', 'scene-friends', 'scene-3']) {
    b.document.dispatchEvent(new b.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await sleep(35);
    check('ArrowRight advances to ' + id, activeId(b) === id);
  }
  check('skip button describes the current scene', /skip/i.test($('btn-skip').getAttribute('aria-label')));
  check('progress status announces eight scenes', /Scene \d of 8/.test($('scene-status').textContent));
  check('controls run has no uncaught errors', b.errors.length === 0);
}

console.log('\n--- Mobile tab suspension and restoration ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  $('btn-begin').click(); await sleep(40);
  b.window.dispatchEvent(new b.window.Event('pagehide'));
  check('pagehide pauses the experience and audio', b.document.body.classList.contains('paused') && b.audios[0].paused);
  b.window.dispatchEvent(new b.window.Event('pageshow')); await sleep(40);
  check('pageshow restores the running experience', !b.document.body.classList.contains('paused') && !b.audios[0].paused);
  $('btn-pause').click();
  b.window.dispatchEvent(new b.window.Event('pagehide'));
  b.window.dispatchEvent(new b.window.Event('pageshow'));
  check('restoring a tab preserves an explicit pause', b.document.body.classList.contains('paused') && b.audios[0].paused);
  check('tab restoration has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- prefers-reduced-motion: static visuals, automatic film ---');
{
  const b = boot({ reduced: true, audioMode: 'present' }); const { $ } = b;
  $('btn-begin').click(); await sleep(100);
  check('reduced-motion starts the film automatically', cap(b).includes('little fox named Lumi') && activeId(b) === 'scene-2' && b.audios[0].paused === false);
  await seekReference(b, 40);
  check('reduced-motion audio cues advance without taps', activeId(b) === 'scene-snowman' && cap(b).includes('met a snowman'));
  await seekReference(b, 120);
  check('reduced-motion reaches the train without taps', activeId(b) === 'scene-3');
  check('train has no Continue button', $('cta').hidden);
  await seekReference(b, 145);
  check('reduced-motion reaches the greeting without taps', activeId(b) === 'scene-5');
  await seekReference(b, 170);
  check('reduced-motion reaches the finale automatically', $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again');
  b.audios[0].finish(); await sleep(40);
  check('reduced-motion track end completes the film', b.audios[0].paused && $('finale').classList.contains('show'));
  $('cta').click(); await sleep(40);
  check('reduced-motion replay returns to arrival', activeId(b) === 'scene-1');
  check('reduced-motion replay does not autoplay', b.audios[0].paused && b.window.Music.trackReady() === true);
  check('reduced-motion run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- audio.currentTime drives the whole timeline ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  await sleep(30); $('btn-begin').click(); await sleep(40);
  await seekReference(b, 40);
  check('40 s reference cue shows the snowman chapter', activeId(b) === 'scene-snowman' && cap(b).includes('met a snowman'));
  check('the fake MP3 clock is being read directly', Math.abs(b.audios[0].currentTime - 40) < 0.2, 'currentTime=' + b.audios[0].currentTime);
  await seekReference(b, 120);
  check('120 s reference cue enters the train', activeId(b) === 'scene-3' && hasClass(b, 'scene-3', 'running'));
  await seekReference(b, 40);
  check('backward seek rebuilds the earlier chapter and hides later characters', activeId(b) === 'scene-snowman' && cap(b).includes('met a snowman') && !hasClass(b, 'clearing-bird', 'in'));
  await seekReference(b, 145);
  check('145 s reference cue enters the unchanged greeting', activeId(b) === 'scene-5' && b.document.querySelector('[data-greet]').classList.contains('in'));
  await seekReference(b, 170);
  check('late reference cues show the finale and replay CTA', $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again');
  b.audios[0].finish(); await sleep(40);
  check('track end pauses cleanly at the completed finale', b.audios[0].paused && $('finale').classList.contains('show') && $('cta').textContent === 'Experience Again');
  check('audio-clock run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- visitor music is fitted proportionally ---');
{
  const b = boot({ audioMode: 'present', visitorDuration: 100 }); const { $ } = b;
  await sleep(30); $('btn-begin').click(); await sleep(40);
  await seekReference(b, 60);
  const before = cap(b);
  pick(b, 'short-song.mp3'); await sleep(120);
  check('visitor file supplies a different duration', b.audios[0].duration === 100);
  check('replacement preserves fractional journey progress', Math.abs(b.audios[0].currentTime / b.audios[0].duration - 60 / REF) < 0.03, 'fraction=' + (b.audios[0].currentTime / b.audios[0].duration));
  check('replacement keeps the current chapter and caption', activeId(b) === 'scene-snowman' && cap(b) === before, cap(b));
  await seekReference(b, 120);
  const trainMove = $('scene-3').querySelector('.train-move');
  check('continuous train animation duration is proportionally scaled', Math.abs(parseFloat(trainMove.style.animationDuration) - (128 - 116) * 100 / REF) < 0.001, trainMove.style.animationDuration);
  check('continuous train animation phase follows the reference clock', Math.abs(parseFloat(trainMove.style.animationDelay) + 4 * 100 / REF) < 0.1, trainMove.style.animationDelay);
  await seekReference(b, 128);
  check('the same reference cue maps onto the shorter track', activeId(b) === 'scene-4' && hasClass(b, 'scene-4', 'celebration-on'));
  b.audios[0].finish(); await sleep(40);
  check('short visitor track ends at the finale, not a loop', b.audios[0].paused && $('finale').classList.contains('show') && b.audios[0].loop === false);
  check('replacement run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- stale metadata cannot interrupt a replacement ---');
{
  const b = boot({ audioMode: 'present', visitorDuration: 100 }); const { $ } = b;
  await sleep(30); $('btn-begin').click(); await sleep(40);
  await seekReference(b, 120);
  pick(b, 'first.mp3'); await sleep(120);
  const firstSource = b.audios[0].src;
  await seekReference(b, 120);
  const trainMove = $('scene-3').querySelector('.train-move');
  const scaledDuration = trainMove.style.animationDuration;
  check('replacement establishes its own animation clock', Math.abs(parseFloat(scaledDuration) - (128 - 116) * 100 / REF) < 0.01, scaledDuration);
  pick(b, 'second.mp3');
  const secondSource = b.audios[0].src;
  const beforeStale = trainMove.style.animationDuration;
  // Deliver a delayed metadata event from the first object URL while the
  // second file is still loading. The source guard must ignore it.
  (b.musicListeners.durationchange || []).forEach((fn) => fn(firstSource));
  check('stale durationchange is ignored during rapid replacement', secondSource !== firstSource && trainMove.style.animationDuration === beforeStale, trainMove.style.animationDuration);
  await sleep(120);
  check('current replacement still becomes ready', b.window.Music.trackReady() && b.audios[0].src === secondSource && activeId(b) === 'scene-3');
  check('source-race run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
  b.window.close();
}

console.log('\n--- music waits for Start, including after replay ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  const plays = () => b.log.filter((line) => line.startsWith('play()')).length;
  await sleep(100);
  check('initial audio readiness never starts playback', plays() === 0 && b.audios[0].paused);
  pick(b, 'before-start.mp3'); await sleep(120);
  check('choosing music before Start never starts playback', plays() === 0 && b.audios[0].paused);
  $('btn-begin').click(); await sleep(100);
  check('Start plays the selected music once', plays() === 1 && !b.audios[0].paused);
  await seekReference(b, 170);
  b.audios[0].finish(); await sleep(50);
  $('cta').click(); await sleep(120);
  check('Experience Again pauses without autoplaying again', b.audios[0].paused && plays() === 1);
  $('btn-begin').click(); await sleep(100);
  check('Start after replay explicitly plays again', plays() === 2 && !b.audios[0].paused);
  check('Start-only audio run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
  b.window.close();
}

console.log('\n--- Start also authorizes a file that is still loading ---');
{
  const b = boot({ audioMode: 'present' }); const { $ } = b;
  pick(b, 'still-loading.mp3');
  $('btn-begin').click(); await sleep(120);
  check('Start plays a selected file that was still loading', b.log.filter((line) => line.startsWith('play()')).length === 1 && !b.audios[0].paused);
  check('loading replacement still enters the story', activeId(b) === 'scene-2');
  check('loading Start run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
  b.window.close();
}

console.log('\n--- scheduler fallback advances without a playable track ---');
{
  const b = boot({ audioMode: 'missing', clockScale: 100 }); const { $ } = b;
  await sleep(30); $('btn-begin').click();
  const first = $('caption-text').textContent;
  await sleep(140);
  check('fallback clock advances the story while audio is paused', activeId(b) === 'scene-2' && $('caption-text').textContent !== first && b.audios[0].paused);
  check('fallback never attempts playback', b.log.filter((l) => l.startsWith('play()')).length === 0);
  $('btn-pause').click();
  check('fallback run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
}

console.log('\n--- automatic full playback reaches the finale ---');
for (const audioMode of ['present', 'missing']) {
  const b = boot({ audioMode, clockScale: 100 }); const { $ } = b;
  await sleep(30); $('btn-begin').click(); await sleep(2200);
  check('automatic ' + audioMode + ' run reaches the greeting and finale', activeId(b) === 'scene-5' && $('finale').classList.contains('show') && !$('cta').hidden && $('cta').textContent === 'Experience Again');
  check('automatic ' + audioMode + ' run leaves audio paused at track end', b.audios[0].paused === true);
  check('automatic ' + audioMode + ' run has no uncaught errors', b.errors.length === 0, JSON.stringify(b.errors));
  b.window.close();
}

console.log('\n--- Fragile environments no longer break the page ---');
{
  const b = boot({ raf: 'none', audioMode: 'present' }); const { $ } = b;
  await sleep(60);
  check('no requestAnimationFrame: page loads without errors', b.errors.length === 0, JSON.stringify(b.errors));
  let threw = false; try { $('btn-begin').click(); clickActiveStage(b); $('btn-pause').click(); $('btn-pause').click(); } catch (e) { threw = true; }
  await sleep(200);
  check('no requestAnimationFrame: journey can be started and used', !threw && activeId(b) === 'scene-2' && $('caption-text').textContent.length > 10);
  await sleep(2900);
  check('no requestAnimationFrame: music plays and is not left silent at volume 0', b.audios[0].paused === false && b.audios[0].volume === 0.8, 'vol=' + b.audios[0].volume + ' paused=' + b.audios[0].paused);
  check('no requestAnimationFrame: still no errors afterwards', b.errors.length === 0, JSON.stringify(b.errors));
}
{
  const b = boot({ serviceWorker: false, audioMode: 'present' });
  await sleep(150);
  check('no navigator.serviceWorker: page loads without errors', b.errors.length === 0, JSON.stringify(b.errors));
  check('journey still starts', (() => { b.$('btn-begin').click(); return activeId(b) === 'scene-2'; })());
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
  const b = boot({ serviceWorker: true, audioMode: 'present' });
  b.window.navigator.serviceWorker.register = () => { throw new Error('SecurityError'); };
  await sleep(200);
  let threw = false; try { b.window.dispatchEvent(new b.window.Event('load')); } catch (e) { threw = true; }
  await sleep(50);
  check('service worker register() throwing synchronously: no error reaches the page', !threw && b.errors.length === 0, JSON.stringify(b.errors));
}
console.log('\n--- Motion preference compatibility ---');
for (const motionApi of ['modern', 'legacy', 'none']) {
  const b = boot({ motionApi });
  check(motionApi + ': page initializes', b.errors.length === 0 && !!b.$('btn-begin'));
  if (motionApi !== 'none') {
    b.window.__media.setReduced(true);
    check(motionApi + ': reduced motion is applied live', b.document.body.classList.contains('reduced-motion'));
    b.window.__media.setReduced(false);
    check(motionApi + ': motion can be restored', !b.document.body.classList.contains('reduced-motion'));
  }
  b.window.close();
}
console.log('\n--- Pausing visual transitions ---');
{
  const b = boot();
  const transition = {
    transitionProperty: 'opacity', playState: 'running',
    pause() { this.playState = 'paused'; },
    play() { this.playState = 'running'; }
  };
  b.document.getAnimations = () => [transition];
  await sleep(30);
  b.$('btn-begin').click();
  b.$('btn-pause').click();
  check('pause holds active CSS transitions', transition.playState === 'paused');
  b.$('btn-pause').click();
  check('resume releases held CSS transitions', transition.playState === 'running');
  b.window.close();
}
summary();
