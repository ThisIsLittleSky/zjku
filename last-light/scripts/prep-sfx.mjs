// Slice / trim / downmix the CC0 + CC-BY source wavs into small game-ready clips.
// Input:  public/sfx/raw/*.wav   Output: public/sfx/*.wav (mono, 22.05 kHz, 16-bit)
import {readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync} from 'node:fs';
import {join, basename} from 'node:path';

const ROOT = 'public/sfx';
const RAW = 'sfx-src';
mkdirSync(RAW, {recursive: true});

function readWav(path) {
  const b = readFileSync(path);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = {format: b.readUInt16LE(p + 8), channels: b.readUInt16LE(p + 10), rate: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22)};
    else if (id === 'data') { data = b.subarray(p + 8, p + 8 + size); break; }
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error(`bad wav ${path}`);
  const bytes = fmt.bits / 8, frames = Math.floor(data.length / (bytes * fmt.channels));
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * bytes;
      sum += fmt.bits === 16 ? data.readInt16LE(o) / 32768 : data.readFloatLE(o);
    }
    mono[i] = sum / fmt.channels;
  }
  return {rate: fmt.rate, samples: mono};
}

function resample(input, from, to) {
  if (from === to) return input;
  const n = Math.round(input.length * to / from), out = new Float32Array(n), step = from / to;
  for (let i = 0; i < n; i++) {
    const x = i * step, i0 = Math.floor(x), t = x - i0;
    out[i] = (input[i0] ?? 0) * (1 - t) + (input[i0 + 1] ?? input[i0] ?? 0) * t;
  }
  return out;
}

function writeWav(path, samples, rate) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0, 'ascii'); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii'); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii'); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
  return n * 2 + 44;
}

const peakOf = (s) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const envOf = (s, rate, ms = 5) => {
  const win = Math.max(1, Math.round(rate * ms / 1000)), out = [];
  for (let i = 0; i + win <= s.length; i += win) {
    let e = 0;
    for (let j = 0; j < win; j++) e += s[i + j] * s[i + j];
    out.push(Math.sqrt(e / win));
  }
  return out;
};

/** find the loudest transient, return its sample index */
function loudest(s, rate) {
  const env = envOf(s, rate, 3);
  let bi = 0;
  for (let i = 1; i < env.length; i++) if (env[i] > env[bi]) bi = i;
  return Math.round(bi * rate * .003);
}

function normalize(s, target = .92) {
  const p = peakOf(s);
  if (p < 1e-5) return s;
  const g = target / p;
  for (let i = 0; i < s.length; i++) s[i] *= g;
  return s;
}

function fadeEdges(s, rate, inMs, outMs) {
  const a = Math.round(rate * inMs / 1000), b = Math.round(rate * outMs / 1000);
  for (let i = 0; i < a && i < s.length; i++) s[i] *= i / a;
  for (let i = 0; i < b && i < s.length; i++) s[s.length - 1 - i] *= i / b;
  return s;
}

/** trim to a window starting `pre` ms before the loudest transient */
function cut(input, rate, {pre = 8, len, target = .92}) {
  const at = loudest(input, rate);
  const start = Math.max(0, at - Math.round(rate * pre / 1000));
  const end = Math.min(input.length, start + Math.round(rate * len));
  const out = input.slice(start, end);
  return fadeEdges(normalize(out, target), rate, 1.5, Math.min(160, len * 1000 * .3));
}

/** extract the strongest isolated clicks from a long click reel */
function extractClicks(input, rate, count = 10) {
  const env = envOf(input, rate, 4), winMs = 4;
  const peaks = [];
  for (let i = 2; i < env.length - 2; i++) {
    if (env[i] > .02 && env[i] >= env[i - 1] && env[i] >= env[i + 1]) {
      const at = i * winMs;
      if (!peaks.length || at - peaks[peaks.length - 1].at > 70) peaks.push({at, e: env[i]});
      else if (env[i] > peaks[peaks.length - 1].e) peaks[peaks.length - 1] = {at, e: env[i]};
    }
  }
  peaks.sort((x, y) => y.e - x.e);
  return peaks.slice(0, count).map(p => {
    const start = Math.max(0, Math.round(rate * (p.at - 3) / 1000));
    const end = Math.min(input.length, start + Math.round(rate * .16));
    return fadeEdges(normalize(input.slice(start, end), .85), rate, .5, 60);
  });
}

const jobs = [
  // source, output, options
  ['sks.wav', 'ak.wav', {pre: 12, len: .85}],
  ['mosin.wav', 'awp.wav', {pre: 10, len: 1.25}],
  ['cz.wav', 'pistol.wav', {pre: 10, len: .55}],
  ['shotty.wav', 'shotgun.wav', {pre: 6, len: .70}],
  ['Black Powder.wav', 'boom.wav', {pre: 10, len: 1.60}],
  ['22 Magnum.wav', 'magnum.wav', {pre: 8, len: .60}],
];

// pull loose wavs into raw/ once
for (const f of readdirSync(ROOT)) {
  if (f.endsWith('.wav') && !existsSync(join(RAW, f))) copyFileSync(join(ROOT, f), join(RAW, f));
}
const gunDir = join(RAW, '_guns', 'sounds');
if (existsSync(gunDir)) for (const f of readdirSync(gunDir)) {
  if (f.endsWith('.wav') && !existsSync(join(RAW, f))) copyFileSync(join(gunDir, f), join(RAW, f));
}

const RATE = 22050;
let total = 0;
for (const [src, dest, opt] of jobs) {
  const p = join(RAW, src);
  if (!existsSync(p)) { console.log('skip', src); continue; }
  const {rate, samples} = readWav(p);
  const out = cut(resample(samples, rate, RATE), RATE, opt);
  total += writeWav(join(ROOT, dest), out, RATE);
  console.log(`${dest.padEnd(14)} ${(out.length / RATE).toFixed(2)}s`);
}

// reloads / bolt / clicks: keep whole take but mono + 22k
for (const [src, dest, seconds] of [['assaultriflereload1_0.wav', 'reload-rifle.wav', 1.6], ['gunreload1.wav', 'reload-pistol.wav', 1.6], ['shotguncock_0.wav', 'bolt.wav', .5]]) {
  const p = join(RAW, src);
  if (!existsSync(p)) { console.log('skip', src); continue; }
  const {rate, samples} = readWav(p);
  let s = resample(samples, rate, RATE);
  s = s.slice(0, Math.min(s.length, Math.round(RATE * seconds)));
  s = fadeEdges(normalize(s, .88), RATE, 2, 90);
  total += writeWav(join(ROOT, dest), s, RATE);
  console.log(`${dest.padEnd(14)} ${(s.length / RATE).toFixed(2)}s`);
}

const clicksSrc = join(RAW, 'equipment_clicks3.wav');
if (existsSync(clicksSrc)) {
  const {rate, samples} = readWav(clicksSrc);
  const clicks = extractClicks(resample(samples, rate, RATE), RATE, 10);
  clicks.forEach((c, i) => {
    const name = `click-${String(i + 1).padStart(2, '0')}.wav`;
    total += writeWav(join(ROOT, name), c, RATE);
  });
  console.log(`click-01..${String(clicks.length).padStart(2, '0')}  ${clicks.length} clips`);
}
console.log('total', (total / 1024).toFixed(0) + ' KB');
