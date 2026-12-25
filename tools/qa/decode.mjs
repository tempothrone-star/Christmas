import fs from 'node:fs';
import { MPEGDecoder } from 'mpg123-decoder';

const file = process.argv[2] || new URL('../../assets/audio/snowman.mp3', import.meta.url);
const bytes = new Uint8Array(fs.readFileSync(file));
const decoder = new MPEGDecoder();
await decoder.ready;

const { samplesDecoded, sampleRate, channelData, errors } = decoder.decode(bytes);
decoder.free();

const ch = channelData.length;
const frames = samplesDecoded;
const dur = frames / sampleRate;
console.log('decoded samples:', frames, '| channels:', ch, '| sample rate:', sampleRate, 'Hz');
console.log('decoded duration: ' + dur.toFixed(2) + ' s = ' + Math.floor(dur / 60) + ':' + (dur % 60).toFixed(2).padStart(5, '0'));
console.log('decoder errors reported:', errors && errors.length ? JSON.stringify(errors.slice(0, 5)) : 'none');

// Per-second RMS and peak across all channels.
const perSec = sampleRate;
const secs = Math.floor(frames / perSec);
const rms = [], peak = [];
for (let s = 0; s < secs; s++) {
  let sum = 0, pk = 0, n = 0;
  for (let c = 0; c < ch; c++) {
    const d = channelData[c];
    for (let i = s * perSec; i < (s + 1) * perSec && i < frames; i++) { const v = d[i]; sum += v * v; if (Math.abs(v) > pk) pk = Math.abs(v); n++; }
  }
  rms.push(Math.sqrt(sum / n)); peak.push(pk);
}
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
let clipped = 0, nan = 0;
for (let c = 0; c < ch; c++) { const d = channelData[c]; for (let i = 0; i < frames; i++) { const v = d[i]; if (Number.isNaN(v)) nan++; else if (Math.abs(v) >= 0.999) clipped++; } }
console.log('NaN samples:', nan, '| samples at full scale (|v|>=0.999):', clipped, '(' + (100 * clipped / (frames * ch)).toFixed(4) + '% of all samples)');

const loud = rms.map((r, i) => ({ i, r })).filter((o) => o.r > 0.01);
const firstLoud = loud.length ? loud[0].i : -1;
const lastLoud = loud.length ? loud[loud.length - 1].i : -1;
console.log('first audible second (RMS > 0.01):', firstLoud, '| last audible second:', lastLoud);
const silentRuns = []; let run = null;
rms.forEach((r, i) => { if (r < 0.003) { if (!run) run = [i, i]; else run[1] = i; } else if (run) { silentRuns.push(run); run = null; } });
if (run) silentRuns.push(run);
console.log('near-silent runs (RMS < 0.003, in seconds):', JSON.stringify(silentRuns.map(([a, b]) => [a, b + 1])));
const avg = rms.reduce((a, b) => a + b, 0) / rms.length;
console.log('overall RMS: ' + avg.toFixed(4) + ' (' + db(avg).toFixed(1) + ' dBFS) | loudest second RMS: ' + Math.max(...rms).toFixed(4) + ' | max peak: ' + Math.max(...peak).toFixed(3));
console.log('first 5 s RMS dBFS:', rms.slice(0, 5).map((r) => db(r).toFixed(1)).join(', '));
console.log('last 5 s RMS dBFS:', rms.slice(-5).map((r) => db(r).toFixed(1)).join(', '));

// Coarse loudness timeline, one character per 2 seconds, to see the shape of the track.
const bar = ' .:-=+*#%@';
let line = '';
for (let i = 0; i < rms.length; i += 2) { const r = Math.max(rms[i], rms[i + 1] ?? 0); line += bar[Math.max(0, Math.min(9, Math.floor((db(r) + 50) / 5)))]; }
console.log('loudness timeline (1 char = 2 s, " "=silent ... @=loud):');
console.log(line);
