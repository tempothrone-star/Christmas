/* Service worker tests: runs the real sw.js against a fake Cache API and fetch. */
import fs from 'node:fs';
import vm from 'node:vm';
import { check, summary } from './harness.mjs';

const src = fs.readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
const CACHE_NAME = /const CACHE = '([^']+)'/.exec(src)[1];

function makeSW({ origin = 'https://example.com', offline = false, files = {} } = {}) {
  const listeners = {};
  const store = new Map();          // cache name -> Map(url -> {body, type})
  const opened = [];
  const fetches = [];
  class Request {
    constructor(url, options = {}) { this.url = url; this.cache = options.cache; }
  }
  const mkCache = (name) => ({
    addAll: async (list) => { const c = store.get(name) || new Map(); list.forEach((request) => { const u = request.url; c.set(new URL(u, origin + '/').href, { body: 'shell:' + u, type: 'text/html' }); }); store.set(name, c); },
    put: async (req, res) => { const c = store.get(name) || new Map(); c.set(typeof req === 'string' ? new URL(req, origin + '/').href : req.url, await res._data); store.set(name, c); }
  });
  const caches = {
    open: async (name) => { opened.push(name); if (!store.has(name)) store.set(name, new Map()); return mkCache(name); },
    keys: async () => [...store.keys()],
    delete: async (name) => store.delete(name),
    match: async (req) => { const key = typeof req === 'string' ? new URL(req, origin + '/').href : req.url; for (const c of store.values()) if (c.has(key)) return response(c.get(key), 200); return undefined; }
  };
  const response = (data, status) => ({ ok: status >= 200 && status < 300, status, _data: data, type: data.type, body: data.body, clone() { return { ...this, _data: this._data }; } });
  const fetch = async (req) => {
    const url = typeof req === 'string' ? req : req.url;
    fetches.push(url);
    if (offline) throw new TypeError('Failed to fetch');
    const path = new URL(url).pathname.replace(/^\//, '') || 'index.html';
    if (path in files) return response({ body: files[path], type: 'application/octet-stream' }, 200);
    return response({ body: 'not found', type: 'text/plain' }, 404);
  };
  const self = { addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); }, location: { origin }, skipWaiting: async () => { self.skipped = true; }, clients: { claim: async () => { self.claimed = true; } } };
  const Response = { error: () => ({ ok: false, status: 0, error: true }), };
  vm.runInNewContext(src, { self, caches, fetch, URL, Request, Response, Promise, console });
  const fire = async (type, extra = {}) => {
    let waited = null, responded = null;
    const ev = { ...extra, waitUntil: (p) => { waited = p; }, respondWith: (p) => { responded = p; } };
    for (const fn of listeners[type] || []) fn(ev);
    return { waited, respond: responded };
  };
  const req = (path, o = {}) => ({ url: new URL(path, origin + '/').href, method: o.method || 'GET', mode: o.mode || 'no-cors', destination: o.destination || '', headers: new Headers(o.headers || {}) });
  return { self, fire, req, store, fetches, opened };
}

console.log('--- install and activate ---');
{
  const sw = makeSW({ files: {} });
  sw.store.set('christmas-journey-v1', new Map([['x', {}]]));
  await sw.fire('install').then((r) => r.waited);
  const names = [...sw.store.keys()];
  check('app shell precached under a versioned cache name', names.includes(CACHE_NAME), JSON.stringify(names));
  const core = [...sw.store.get(CACHE_NAME).keys()].map((u) => new URL(u).pathname);
  check('core list has index, css, the three scripts, manifest and 3 icons, but no audio', ['/', '/index.html', '/css/main.css', '/js/main.js', '/js/snow.js', '/js/audio.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon.svg'].every((p) => core.includes(p)) && !core.some((p) => /\.(mp3|wav|ogg|m4a)$/i.test(p)), JSON.stringify(core));
  check('calls skipWaiting so the new version takes over promptly', sw.self.skipped === true);
  await sw.fire('activate').then((r) => r.waited);
  check('old cache versions are deleted on activate', [...sw.store.keys()].length === 1 && sw.store.has(CACHE_NAME), JSON.stringify([...sw.store.keys()]));
  check('claims open pages', sw.self.claimed === true);
}

console.log('--- normal requests ---');
{
  const sw = makeSW({ files: { 'extra.txt': 'hello', 'assets/audio/README.md': '# music' } });
  await sw.fire('install').then((r) => r.waited);
  let r = await sw.fire('fetch', { request: sw.req('/css/main.css?v=27', { destination: 'style' }) });
  let res = await r.respond;
  check('app shell file served from cache without touching the network', res.status === 200 && res.body === 'shell:css/main.css?v=27' && sw.fetches.length === 0, JSON.stringify(sw.fetches));
  r = await sw.fire('fetch', { request: sw.req('/extra.txt') });
  res = await r.respond;
  check('uncached same-origin file comes from the network', res.status === 200 && res.body === 'hello' && sw.fetches.length === 1);
  await new Promise((r2) => setTimeout(r2, 5));
  r = await sw.fire('fetch', { request: sw.req('/extra.txt') });
  res = await r.respond;
  check('…and is cached for next time', res.body === 'hello' && sw.fetches.length === 1);
  r = await sw.fire('fetch', { request: sw.req('/missing.png', { destination: 'image' }) });
  res = await r.respond;
  check('404 from the network is passed through and NOT cached', res.status === 404 && ![...sw.store.get(CACHE_NAME).keys()].some((u) => u.includes('missing')), 'status=' + res.status);
  r = await sw.fire('fetch', { request: sw.req('/post', { method: 'POST' }) });
  check('non-GET requests are left alone', r.respond === null);
}

console.log('--- audio requests (the 2.5 MB snowman.mp3) ---');
{
  const sw = makeSW({ files: { 'assets/audio/snowman.mp3': 'MP3DATA' } });
  await sw.fire('install').then((r) => r.waited);
  const before = sw.store.get(CACHE_NAME).size;
  const cases = [
    ['the audio element loading the file', sw.req('/assets/audio/snowman.mp3', { destination: 'audio' })],
    ['the bird chirp WAV', sw.req('/assets/audio/birds-chirp.wav', { destination: 'audio' })],
    ['a Range request for the first bytes', sw.req('/assets/audio/snowman.mp3', { headers: { range: 'bytes=0-' } })],
    ['a Range request even without a destination', sw.req('/anything.bin', { headers: { range: 'bytes=1000-2000' } })],
    ['audio by file extension', sw.req('/music/song.ogg')],
    ['m4a by file extension', sw.req('/x/y.M4A')]
  ];
  for (const [label, request] of cases) {
    const r = await sw.fire('fetch', { request });
    check('not intercepted, browser fetches it natively: ' + label, r.respond === null);
  }
  await new Promise((r2) => setTimeout(r2, 5));
  check('the MP3 is never written to the cache', sw.store.get(CACHE_NAME).size === before && ![...sw.store.get(CACHE_NAME).keys()].some((u) => /mp3|wav|ogg|m4a|anything/i.test(u)));
  check('no network fetch was made by the worker for audio', sw.fetches.length === 0);
}

console.log('--- offline ---');
{
  const sw = makeSW({ offline: true });
  await sw.fire('install').then((r) => r.waited);
  let r = await sw.fire('fetch', { request: sw.req('/', { mode: 'navigate', destination: 'document' }) });
  let res = await r.respond;
  check('offline: opening the site serves the cached app shell', res.status === 200 && res.body === 'shell:./');
  r = await sw.fire('fetch', { request: sw.req('/index.html', { mode: 'navigate', destination: 'document' }) });
  res = await r.respond;
  check('offline: navigating to /index.html serves the cached page', res.status === 200 && res.body === 'shell:index.html');
  r = await sw.fire('fetch', { request: sw.req('/css/main.css?v=27', { destination: 'style' }) });
  res = await r.respond;
  check('offline: stylesheet comes from cache', res.status === 200);
  r = await sw.fire('fetch', { request: sw.req('/js/audio.js?v=27', { destination: 'script' }) });
  res = await r.respond;
  check('offline: scripts come from cache', res.status === 200);
  r = await sw.fire('fetch', { request: sw.req('/js/unknown.js', { destination: 'script' }) });
  res = await r.respond;
  check('offline: an uncached script fails as a network error, NOT with the HTML page', res.error === true && res.body === undefined, JSON.stringify(res));
  r = await sw.fire('fetch', { request: sw.req('/assets/audio/snowman.mp3', { destination: 'audio' }) });
  check('offline: audio request is not intercepted (element reports its own error, app handles it)', r.respond === null);
  r = await sw.fire('fetch', { request: sw.req('/assets/audio/birds-chirp.wav', { destination: 'audio' }) });
  check('offline: the chirp follows the same browser-managed audio path', r.respond === null);
  const empty = makeSW({ offline: true });
  empty.store.set(CACHE_NAME, new Map());
  const e = await empty.fire('fetch', { request: empty.req('/', { mode: 'navigate', destination: 'document' }) });
  const er = await e.respond;
  check('offline with an empty cache: navigation fails cleanly instead of throwing', er.error === true, JSON.stringify(er));
}

console.log('--- other origins are left alone ---');
{
  const sw = makeSW({});
  const r = await sw.fire('fetch', { request: { url: 'https://fonts.example.com/a.woff2', method: 'GET', mode: 'cors', destination: 'font', headers: new Headers() } });
  check('cross-origin requests are not intercepted', r.respond === null);
}
summary();
