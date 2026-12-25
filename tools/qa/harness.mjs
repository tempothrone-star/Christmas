/* Harness shared by the smoke tests: boots the real index.html in jsdom with
   controlled stand-ins for the browser APIs jsdom lacks. */
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
export const ROOT = (process.env.SITE_ROOT || fileURLToPath(new URL('../..', import.meta.url))).replace(/\/$/, '');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function boot({ reduced = false, audioMode = 'present', autoplayBlocked = false, raf = 'native', serviceWorker = false, defaultDuration = 172.269, visitorDuration = 100, clockScale = 1 } = {}) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const errors = [];
  const log = [];
  const dom = new JSDOM(html, { url: 'http://localhost:8123/', runScripts: 'dangerously', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  // jsdom has no matchMedia. Reduced motion is set through a dynamic import so the
  // module can be created after the window exists (kept synchronous via the cache below).
  const media = { reduced, listeners: [] };
  window.__media = media;
  window.matchMedia = (q) => ({ matches: reduced && /prefers-reduced-motion/.test(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } });
  // Optional deterministic time acceleration for the no-audio scheduler test.
  // The fake media element uses this same clock, so present/missing modes stay
  // faithful to one another when a test opts into acceleration.
  if (clockScale !== 1) {
    const nativeNow = window.performance.now.bind(window.performance);
    const nativeSetInterval = window.setInterval.bind(window);
    window.performance.now = () => nativeNow() * clockScale;
    window.setInterval = (fn, ms, ...args) => nativeSetInterval(fn, ms / clockScale, ...args);
  }
  const now = () => window.performance && typeof window.performance.now === 'function'
    ? window.performance.now() : Date.now();
  window.HTMLCanvasElement.prototype.getContext = function () {
    return { setTransform() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, globalAlpha: 1, fillStyle: '' };
  };
  // jsdom has no scrollTo; the greeting uses it to follow the reveal.
  window.Element.prototype.scrollTo = function () {};
  window.addEventListener('error', (e) => errors.push('window error: ' + e.message));
  if (raf === 'none') { window.requestAnimationFrame = undefined; window.cancelAnimationFrame = undefined; }
  const registered = [];
  Object.defineProperty(window.navigator, 'serviceWorker', serviceWorker ? { value: { register: (u) => { registered.push(u); return Promise.resolve({}); } }, configurable: true } : { value: undefined, configurable: true });

  /* Faithful-enough stand-in for HTMLAudioElement.
     - 'present'  : the default file exists and can play (as in the repo now)
     - 'missing'  : the default file 404s (the behaviour before the MP3 was added)
     - 'bad'      : a visitor-picked file that the browser cannot decode        */
  const audios = [];
  class FakeAudio {
    constructor() {
      this._h = {}; this.volume = 1; this.loop = false; this.preload = ''; this.paused = true;
      this._src = ''; this._currentTime = 0; this._objectUrl = false; this._readyState = 0;
      this._duration = defaultDuration; this._playStartedAt = 0; this._ended = false;
      audios.push(this);
    }
    addEventListener(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); }
    _emit(ev) { (this._h[ev] || []).forEach((f) => f()); }
    get duration() { return this._duration; }
    get currentTime() {
      if (this.paused || this._ended) return this._currentTime;
      return Math.min(this._duration, this._currentTime + (now() - this._playStartedAt) / 1000);
    }
    set currentTime(value) {
      this._currentTime = Math.max(0, Math.min(this._duration, Number(value) || 0));
      this._playStartedAt = now();
      this._ended = false;
      this._emit('seeked');
      this._emit('timeupdate');
    }
    get ended() { return this._ended; }
    // Like a browser: assigning src (or calling load()) starts loading on its own.
    set src(v) {
      this._src = v; this._objectUrl = /^blob:/.test(v);
      this._duration = this._objectUrl ? visitorDuration : defaultDuration;
      this._currentTime = 0; this._ended = false; this.paused = true; this._readyState = 0;
      log.push('src=' + v); this._startLoad();
    }
    get src() { return this._src; }
    load() { log.push('load()'); this._startLoad(); }
    _startLoad() {
      const bad = this._objectUrl ? audioMode === 'bad-file' : audioMode === 'missing';
      setTimeout(() => {
        if (bad) { log.push('audio error event'); this._emit('error'); }
        else { this._readyState = 4; log.push('canplay event'); this._emit('canplay'); }
      }, 5);
    }
    play() {
      log.push('play() vol=' + this.volume.toFixed(2));
      if (autoplayBlocked) return Promise.reject(Object.assign(new Error('NotAllowedError'), { name: 'NotAllowedError' }));
      if (this._ended || this._currentTime >= this._duration) this._currentTime = 0;
      this._ended = false; this.paused = false; this._playStartedAt = now();
      return Promise.resolve();
    }
    pause() {
      if (!this.paused) { this._currentTime = this.currentTime; log.push('pause()'); }
      this.paused = true; this._playStartedAt = now();
    }
    // Test helpers make seeking and track-end behaviour deterministic.
    advance(seconds) { this.currentTime = this.currentTime + seconds; }
    finish() {
      this._currentTime = this._duration; this.paused = true; this._ended = true;
      this._emit('timeupdate'); this._emit('ended');
    }
  }
  window.Audio = FakeAudio;
  window.URL.createObjectURL = () => 'blob:fake';
  window.URL.revokeObjectURL = () => { log.push('revokeObjectURL'); };

  for (const file of ['js/snow.js', 'js/audio.js', 'js/main.js']) {
    const s = document.createElement('script');
    s.textContent = fs.readFileSync(path.join(ROOT, file), 'utf8');
    try { document.body.appendChild(s); } catch (e) { errors.push('script ' + file + ': ' + e.message); }
  }
  return { window, document, errors, log, audios, registered, $: (id) => document.getElementById(id) };
}

let failures = 0, passes = 0;
export function check(name, cond, detail) {
  if (cond) { passes++; console.log('  PASS', name); }
  else { failures++; console.log("  FAIL", name, "|", detail ?? ""); }
}
export function summary() {
  console.log(failures === 0 ? `\nALL CHECKS PASSED (${passes})` : `\n${failures} CHECK(S) FAILED (${passes} passed)`);
  process.exit(failures === 0 ? 0 : 1);
}
