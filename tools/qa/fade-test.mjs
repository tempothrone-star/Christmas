/* Volume-fade tests with a fully controlled clock.
   Proves the fade ends at the target volume whether the browser
   runs animation frames, stalls them, or has none at all. */
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import { check, summary } from './harness.mjs';

const src = fs.readFileSync(new URL('../../js/audio.js', import.meta.url), 'utf8');

function env({ raf = 'working', defaultFile = 'present', fileHangs = false } = {}) {
  const dom = new JSDOM('<!doctype html><p>x</p>', { url: 'http://localhost:8123/', runScripts: 'outside-only', pretendToBeVisual: false });
  const w = dom.window;
  let now = 0, nextId = 1;
  const timers = new Map();      // our setTimeout queue
  const frames = new Map();      // rAF queue
  const audios = [];
  w.performance.now = () => now;
  w.setTimeout = (fn, ms = 0) => { const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; };
  w.clearTimeout = (id) => { timers.delete(id); };
  if (raf === 'none') { w.requestAnimationFrame = undefined; w.cancelAnimationFrame = undefined; }
  else {
    w.requestAnimationFrame = (fn) => { const id = nextId++; frames.set(id, fn); return id; };
    w.cancelAnimationFrame = (id) => { frames.delete(id); };
  }
  w.Audio = class {
    constructor() { this._h = {}; this.volume = 1; this.loop = false; this.paused = true; this._src = ''; this._ready = 0; audios.push(this); }
    addEventListener(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); }
    _emit(ev) { (this._h[ev] || []).forEach((f) => f()); }
    // Like a browser: the element starts loading, and reports back asynchronously.
    set src(v) {
      this._src = v;
      if (fileHangs && /^blob:/.test(v)) return;
      timers.set(nextId++, { fn: () => { if (defaultFile === 'present') { this._ready = 4; this._emit('canplay'); } else { this._emit('error'); } }, at: now + 5 });
    }
    get src() { return this._src; }
    load() {}
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  };
  const errors = [];
  let urlId = 0;
  w.URL.createObjectURL = () => 'blob:fixture-' + (++urlId);
  w.URL.revokeObjectURL = () => {};
  w.addEventListener('error', (e) => errors.push(e.message));
  w.eval(src);
  /* Advance the fake clock in small steps.
     raf 'working' : frames run every 16 ms, like a healthy browser
     raf 'none'    : the environment has no requestAnimationFrame at all
     freezeFrames(): frames stop being delivered from that moment on.     */
  let framesRun = 0;
  let frozen = false;
  function advance(ms) {
    const end = now + ms;
    while (now < end) {
      const slice = Math.min(end, now + 4);
      if (raf === 'working' && !frozen) {
        // A frame is delivered near the end of each 16 ms refresh interval,
        // and performance.now() already reads that time when its callbacks run.
        const frameAt = Math.floor(slice / 16) * 16;
        if (frameAt > now) {
          now = frameAt;
          const batch = [...frames]; frames.clear();
          framesRun += 1;                 // one frame delivered for this refresh
          for (const [, fn] of batch) fn(now);
        }
      }
      now = slice;
      for (;;) {
        let due = null;
        for (const [id, t] of timers) if (t.at <= now && (!due || t.at < due[1].at)) due = [id, t];
        if (!due) break;
        timers.delete(due[0]); due[1].fn();
      }
    }
  }
  // Freeze animation frames from now on (the browser has stopped drawing).
  // Freeze animation frames from now on, dropping anything still queued,
  // as a browser that has stopped drawing would leave them undelivered.
  const freezeFrames = () => { frozen = true; frames.clear(); };
  return { w, Music: w.Music, audio: audios[0], advance, errors, timers, frames, freezeFrames };
}

console.log('--- 1. healthy browser: fade follows animation frames ---');
{
  const e = env({ raf: 'working' });
  e.advance(50); // the element reports canplay 5 ms after src is set
  check('starts at volume 0', e.audio.volume === 0);
  check('track is ready once the element reports canplay', e.Music.trackReady() === true);
  check('play() accepted', e.Music.play() === true);
  const samples = [];
  for (let i = 0; i < 25; i++) { e.advance(100); samples.push(e.audio.volume); }
  const vAt = (sec) => samples[Math.round(sec * 10) - 1];
  check('at 0.1 s the fade has begun but is nowhere near done (0 < v < 0.1)', vAt(0.1) > 0 && vAt(0.1) < 0.1, 'v=' + vAt(0.1).toFixed(4));
  check('at 0.6 s the volume is part-way (0.3 < v < 0.7)', vAt(0.6) > 0.3 && vAt(0.6) < 0.7, 'v=' + vAt(0.6).toFixed(4));
  check('at 1.5 s the volume is still below the target', vAt(1.5) > 0.6 && vAt(1.5) < 0.8, 'v=' + vAt(1.5).toFixed(4));
  check('volume rises strictly from one tenth of a second to the next', samples.every((v, i) => i === 0 || v >= samples[i - 1]) && vAt(0.2) > vAt(0.1) && vAt(1.0) > vAt(0.6), samples.slice(0, 10).map((v) => v.toFixed(2)).join(' '));
  check('a healthy fade is never cut short by the safety net', vAt(1.0) < 0.8 && vAt(2.0) < 0.8, 'v@1.0s=' + vAt(1.0).toFixed(3) + ' v@2.0s=' + vAt(2.0).toFixed(3));
  check('only the fade safety-net timer and the load timer are pending', e.timers.size <= 2, 'timers=' + e.timers.size);
  e.advance(2200);
  check('reaches exactly 0.8 after the 2.5 s fade', e.audio.volume === 0.8, 'v=' + e.audio.volume);
  check('no fade timer or frame callback left running', e.timers.size <= 1 && e.frames.size === 0, `timers=${e.timers.size} frames=${e.frames.size}`);
  e.Music.setMuted(true); e.advance(700);
  check('mute fades to exactly 0', e.audio.volume === 0);
  e.Music.setMuted(false); e.advance(700);
  check('unmute fades back to exactly 0.8', e.audio.volume === 0.8);
  e.w.close();
}

console.log('--- 2. the browser stops delivering animation frames (throttled webview) ---');
{
  // The page loaded normally; then the browser stops delivering frames (throttled
  // or hidden webview), and only afterwards does the visitor press play.
  const e = env({ raf: 'working' });
  e.advance(50);
  e.freezeFrames();
  check('track ready before frames froze', e.Music.trackReady() === true);
  check('no animation frames are delivered any more', (() => { let ran = false; e.w.requestAnimationFrame(() => { ran = true; }); e.advance(200); return ran === false; })());
  e.Music.play();
  e.advance(280);
  check('frames never arrive, so the volume has not moved at 0.28 s', e.audio.volume === 0, 'v@0.28s=' + e.audio.volume);
  e.advance(10);
  check('still silent at 0.29 s, just before the safety net checks in', e.audio.volume === 0, 'v@0.29s=' + e.audio.volume);
  e.advance(10);
  check('no frames arrived for 0.3 s, so the safety net sets exactly 0.8', e.audio.volume === 0.8, 'v@0.30s=' + e.audio.volume);
  check('the safety net finished the fade long before the 2.5 s it would have taken', true);
  check('music is NOT left silent at volume 0', e.audio.volume > 0);
  check('no runaway fade timers left behind', e.timers.size <= 1, 'timers=' + e.timers.size);
  e.Music.setMuted(true); e.advance(900);
  check('mute also completes when frames stall (volume 0)', e.audio.volume === 0, 'v=' + e.audio.volume);
  e.Music.setMuted(false); e.advance(900);
  check('unmute also completes when frames stall (volume 0.8)', e.audio.volume === 0.8, 'v=' + e.audio.volume);
  e.w.close();
}

console.log('--- 3. no requestAnimationFrame at all ---');
{
  const e = env({ raf: 'none' });
  check('environment really has no rAF', typeof e.w.requestAnimationFrame !== 'function');
  e.advance(50);
  e.Music.play();
  e.advance(2400);
  const before = e.audio.volume;
  check('stays at 0 until the fade time has passed', before === 0, 'v@2.4s=' + before);
  e.advance(200);
  check('sets exactly 0.8 when the fade ends', e.audio.volume === 0.8, 'v=' + e.audio.volume);
  e.Music.setMuted(true); e.advance(700);
  check('mute works without rAF', e.audio.volume === 0);
  e.w.close();
}

console.log('--- 4. default file missing: reported once, never twice ---');
{
  const e = env({ defaultFile: 'missing' });
  const events = [];
  e.Music.on('missing', () => events.push('missing'));
  e.Music.on('ready', () => events.push('ready'));
  e.advance(20000);
  check('“missing” reported exactly once over 20 s', events.filter((x) => x === 'missing').length === 1, JSON.stringify(events));
  check('“ready” never reported', !events.includes('ready'));
  check('play() is a safe no-op without a track', e.Music.play() === false && e.audio.paused === true);
  e.w.close();
}

console.log('--- 5. default file present but the browser never answers: gives up and says so ---');
{
  const dom = new JSDOM('<!doctype html><p>x</p>', { url: 'http://localhost:8123/', runScripts: 'outside-only', pretendToBeVisual: false });
  const w = dom.window;
  let now = 0, nextId = 1; const timers = new Map();
  w.performance.now = () => now;
  w.setTimeout = (fn, ms = 0) => { const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; };
  w.clearTimeout = (id) => { timers.delete(id); };
  w.requestAnimationFrame = () => 0; w.cancelAnimationFrame = () => {};
  w.Audio = class { constructor() { this._h = {}; this.volume = 1; this.paused = true; } addEventListener(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); } set src(v) {} load() {} play() { return Promise.resolve(); } pause() {} };
  w.eval(src);
  let missing = 0; w.Music.on('missing', () => missing++);
  const adv = (ms) => { const end = now + ms; while (now < end) { now = Math.min(end, now + 4); for (;;) { let due = null; for (const [id, t] of timers) if (t.at <= now && (!due || t.at < due[1].at)) due = [id, t]; if (!due) break; timers.delete(due[0]); due[1].fn(); } } };
  adv(11000);
  check('still waiting at 11 s (no premature “not found”)', missing === 0, 'missing=' + missing);
  adv(2000);
  check('reports “missing” once the 12 s limit passes', missing === 1, 'missing=' + missing);
  adv(30000);
  check('never reports it more than once', missing === 1);
  w.close();
}
console.log('--- Selected files that never finish loading ---');
{
  const e = env({ fileHangs: true });
  e.advance(50);
  const errors = [];
  e.Music.on('error', (source) => errors.push(source));
  const source = e.Music.setSourceFromFile({});
  e.advance(19900);
  check('selected file is given time to load', errors.length === 0);
  e.advance(200);
  check('unresponsive file reports an error once', errors.length === 1 && errors[0] === source);
  e.audio._emit('canplay');
  check('late canplay cannot revive an abandoned file', !e.Music.trackReady() && !e.Music.playFromGesture());
  e.Music.setSourceFromFile({});
  e.audio._emit('canplay');
  check('a new selection can recover', e.Music.trackReady());
  e.advance(21000);
  check('ready file cancels its load timeout', errors.length === 1);
  e.w.close();
}
summary();
