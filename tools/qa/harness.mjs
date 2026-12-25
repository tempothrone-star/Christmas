/* Harness shared by the smoke tests: boots the real index.html in jsdom with
   controlled stand-ins for the browser APIs jsdom lacks. */
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
export const ROOT = (process.env.SITE_ROOT || fileURLToPath(new URL('../..', import.meta.url))).replace(/\/$/, '');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function boot({ reduced = false, audioMode = 'present', autoplayBlocked = false, raf = 'native', serviceWorker = false } = {}) {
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
      this._src = ''; this.currentTime = 0; this._objectUrl = false; this._readyState = 0;
      audios.push(this);
    }
    addEventListener(ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); }
    _emit(ev) { (this._h[ev] || []).forEach((f) => f()); }
    // Like a browser: assigning src (or calling load()) starts loading on its own.
    set src(v) { this._src = v; this._objectUrl = /^blob:/.test(v); log.push('src=' + v); this._startLoad(); }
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
      this.paused = false; return Promise.resolve();
    }
    pause() { if (!this.paused) log.push('pause()'); this.paused = true; }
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
