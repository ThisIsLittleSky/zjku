import type {WeaponId} from './state.ts';
import {isMelee} from './state.ts';
import type {SurfaceKind} from './feedback';

/**
 * Hybrid audio: real one-shot samples (CC0 / CC-BY, pre-sliced by
 * scripts/prep-sfx.mjs into 22.05 kHz monos) layered on top of a small
 * WebAudio synth for sub-bass thumps and wind ambience.
 *
 * Every clip is decoded once into an AudioBuffer; playback goes through a
 * dry bus + a convolution "campus" send so shots get an outdoor tail without
 * shipping extra reverb files.
 */
type ClipName =
  | 'ak' | 'awp' | 'pistol' | 'shotgun' | 'magnum' | 'boom'
  | 'reload-rifle' | 'reload-pistol' | 'bolt'
  | `click-${string}`;

const GUN_CLIP: Partial<Record<WeaponId, ClipName>> = {
  ak: 'ak',
  awp: 'awp',
  deagle: 'pistol',
  thompson: 'ak',
  m72: 'boom',
};

interface PlayOptions {
  gain?: number;
  rate?: number;
  pan?: number;
  send?: number;
  lowpass?: number;
  offset?: number;
  duration?: number;
}

export class Sound {
  context: AudioContext | null = null;
  wind: GainNode | null = null;
  private master: GainNode | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = .7;
  private clips = new Map<string, AudioBuffer>();
  private loaded = false;
  private loading = false;
  private footSide = 0;

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, .1);
  }

  init() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.context = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    // safety limiter: layered shots + ambience + reverb must never clip the output
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 2;
    limiter.ratio.value = 14;
    limiter.attack.value = .003;
    limiter.release.value = .12;
    this.master.connect(limiter).connect(ctx.destination);

    this.noiseBuffer = this.makeNoise(2.5);

    // dry bus (all one-shots) + convolution send (outdoor slap-back)
    this.dry = ctx.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(this.master);

    this.wet = ctx.createGain();
    this.wet.gain.value = .55;
    const verb = ctx.createConvolver();
    verb.buffer = this.makeImpulse(1.5);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3400;
    this.wet.connect(tone).connect(verb).connect(this.master);

    this.wind = ctx.createGain();
    this.wind.gain.value = .12;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = .6;
    source.connect(filter).connect(this.wind).connect(this.master);
    source.start();

    void this.load();
  }

  /** decode every sample once; safe to call repeatedly */
  async load() {
    if (this.loading || this.loaded || !this.context) return;
    this.loading = true;
    const base = import.meta.env.BASE_URL ?? '/';
    const names: string[] = ['ak', 'awp', 'pistol', 'shotgun', 'magnum', 'boom', 'reload-rifle', 'reload-pistol', 'bolt'];
    for (let i = 1; i <= 10; i++) names.push(`click-${String(i).padStart(2, '0')}`);
    const feet: string[] = [];
    for (const side of ['L', 'R']) for (const n of [1, 2, 3]) feet.push(`stone${side}${n}`, `sand${side}${n}`);

    const load = async (url: string) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        this.clips.set(url.slice(url.lastIndexOf('/') + 1).replace('.wav', '').replace('.ogg', ''), await this.context!.decodeAudioData(await res.arrayBuffer()));
      } catch { /* a missing clip just falls back to the synth */ }
    };
    await Promise.all([
      ...names.map(n => load(`${base}sfx/${n}.wav`)),
      ...feet.map(n => load(`${base}sfx/foot/${n}.ogg`)),
    ]);
    this.loaded = true;
    this.loading = false;
  }

  get ready() {
    return this.clips.size > 0;
  }

  private makeNoise(seconds: number) {
    const ctx = this.context!;
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * .72 + white * .28;
      data[i] = last;
    }
    return buffer;
  }

  /** decaying noise burst = cheap outdoor impulse response */
  private makeImpulse(seconds: number) {
    const ctx = this.context!;
    const rate = ctx.sampleRate, len = Math.round(rate * seconds);
    const buffer = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // a couple of early reflections, then a smooth diffuse tail
        const early = i < rate * .09 && i % Math.round(rate * .017) < 40 ? .55 : 0;
        data[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * .5) + early;
      }
    }
    return buffer;
  }

  /** play a decoded clip through the dry/wet buses */
  private play(clip: string, {gain = 1, rate = 1, pan = 0, send = .18, lowpass = 0, offset = 0, duration}: PlayOptions = {}) {
    const ctx = this.context, dry = this.dry, wet = this.wet;
    const buffer = this.clips.get(clip);
    if (!ctx || !dry || !wet || !buffer) return false;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const gainNode = ctx.createGain();
    gainNode.gain.value = gain;
    let node: AudioNode = src;
    if (lowpass > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      node = node.connect(filter);
    }
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(panner).connect(gainNode);
    gainNode.connect(dry);
    if (send > 0) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = send;
      gainNode.connect(sendGain).connect(wet);
    }
    src.start(0, offset, duration ?? buffer.duration - offset);
    return true;
  }

  private burst(duration: number, volume: number, frequency: number, type: BiquadFilterType = 'lowpass', q = 1) {
    const ctx = this.context;
    if (!ctx || !this.dry || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.playbackRate.value = .8 + Math.random() * .5;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(90, frequency * .35), now + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    source.connect(filter).connect(gain).connect(this.dry);
    source.start(now, Math.random() * 1.4);
    source.stop(now + duration + .02);
  }

  tone(frequency: number, duration: number, volume: number, glideTo = frequency * .6, type: OscillatorType = 'sine') {
    const ctx = this.context;
    if (!ctx || !this.dry) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, glideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.0008, now + duration);
    osc.connect(gain).connect(this.dry);
    osc.start(now);
    osc.stop(now + duration + .02);
  }

  noise(duration: number, volume: number, frequency = 800, type: BiquadFilterType = 'bandpass') {
    this.burst(duration, volume, frequency, type, .8);
  }

  private click(gain = .3, rate = 1) {
    const n = 1 + Math.floor(Math.random() * 10);
    return this.play(`click-${String(n).padStart(2, '0')}`, {gain, rate, send: .1});
  }

  dryFire() {
    if (!this.click(.28, 1.2)) this.burst(.028, .13, 1900, 'highpass');
  }

  shot(weapon: WeaponId) {
    const clip = GUN_CLIP[weapon];
    const rate = .97 + Math.random() * .06;
    if (clip && this.play(clip, {gain: weapon === 'awp' || weapon === 'm72' ? 1.05 : .76, rate, send: .3})) {
      // layered sub + transient so the sample sits in the mix instead of on top
      if (weapon === 'awp') { this.tone(74, .34, .45, 44); this.burst(.06, .5, 5200, 'highpass', .7); }
      else if (weapon === 'm72') { this.tone(52, .6, .55, 28); this.burst(.32, .5, 420, 'lowpass', .6); }
      else if (weapon === 'ak' || weapon === 'thompson') { this.tone(92, .10, .3, 58); this.burst(.045, .3, 4200, 'highpass', .8); }
      else { this.tone(104, .13, .34, 66); this.burst(.05, .34, 4600, 'highpass', .8); }
      return;
    }
    // ---- synth fallback (samples not decoded yet) ----
    if(weapon==='m72'){this.burst(.45,.7,650,'lowpass');this.tone(65,.4,.4,35);return;}
    if(weapon==='thompson'){this.burst(.13,.75,1800,'lowpass');this.tone(110,.09,.3,65);return;}
    if (weapon === 'awp') {
      this.burst(.42, .95, 1500, 'lowpass', .7);
      this.tone(78, .30, .5, 52, 'sine');
      this.tone(140, .12, .22, 90, 'square');
      return;
    }
    if (weapon === 'ak') {
      this.burst(.16, .8, 2100, 'lowpass', .8);
      this.tone(96, .11, .34, 60, 'sine');
      return;
    }
    if (weapon === 'deagle') {
      this.burst(.20, .85, 1700, 'lowpass', .8);
      this.tone(120, .12, .36, 72, 'sine');
      return;
    }
    if (isMelee(weapon)) {
      this.burst(.09, .18, 2600, 'bandpass', 2.4);
      return;
    }
    if (weapon === 'bow') {
      this.burst(.10, .22, 1400, 'bandpass', 3);
      this.tone(320, .16, .1, 180, 'triangle');
    }
  }

  /** 自己被命中：低频冲击 + 布料闷响；血量低于 35 时再叠一层耳鸣。 */
  hurt(amount: number, health: number) {
    const gain = Math.min(.55, .10 + amount * .010);
    this.burst(.20, gain, 240 + Math.min(220, amount * 4), 'lowpass', .55);
    this.tone(58, .26, gain * .8, 34, 'sine');
    if (health <= 35) this.tone(1750 + Math.random() * 320, .5, .035, 1450, 'triangle');
  }

  /** magazine out / mag in / bolt — a short mechanical sequence */
  /** 敌人的枪声：以前 gain 只有 .42/(1+d/7)，实测几乎听不见；现在离得近震耳朵、
   *  远了也留一声闷响，并加一层近距离的爆音。 */
  farShot(distance: number, heavy = false) {
    const d = Math.max(0, distance);
    const gain = Math.max(.05, (heavy ? 1.5 : 1.15) / (1 + d / 12));
    const freq = d > 55 ? 900 : d > 26 ? 1600 : 2600;
    this.burst(heavy ? .22 : .15, gain, freq, 'lowpass', .5);
    if (d < 34) this.tone(heavy ? 62 : 104, .12, gain * .6, heavy ? 36 : 62);
    if (d < 14) this.burst(.05, gain * .7, 5200, 'highpass', .8);
  }
  distantShot(weapon: WeaponId, distance: number, pan: number) {
    const clip = GUN_CLIP[weapon];
    const gain = .8 / (1 + distance / 14);
    const lowpass = Math.max(800, 7200 / (1 + distance / 22));
    if (clip && this.play(clip, {gain, pan, lowpass, rate: weapon === 'thompson' ? 1.12 : 1, send: .24})) return;
    this.farShot(distance, weapon === 'awp');
  }

  /** Each handling beat is triggered by the animation, so a cancelled reload schedules no later sounds. */
  reloadStage(kind: 'rifle' | 'pistol', stage: 'out' | 'in' | 'bolt', gain = 1) {
    // The source recordings contain separate transients for magazine removal, insertion and locking.
    const pistol = kind === 'pistol';
    const offset = stage === 'out' ? (pistol ? .05 : .14) : stage === 'in' ? (pistol ? .63 : .98) : 1.19;
    const duration = stage === 'in' && !pistol ? .21 : .32;
    if (!this.play('reload-' + kind, {offset, duration, gain: 1.4 * gain, send: .08})) {
      this.burst(.065, .22 * gain, stage === 'bolt' ? 1800 : 950, 'bandpass');
    }
  }

  /** 敌人的脚步：六米外基本听不见，靠近了才压过来。 */
  enemyStep(distance: number, weight = 1) {
    const gain = .17 * weight / (1 + Math.max(0, distance - 6) / 3.5);
    if (gain < .004) return;
    this.burst(.055, gain, 260, 'lowpass', .35);
  }
  reload(kind: 'rifle' | 'pistol' | 'shotgun' = 'rifle') {
    const ctx = this.context;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'shotgun') {
      this.play('bolt', {gain: .62, rate: .98});
      this.click(.26, .92);
      return;
    }
    const clip = kind === 'pistol' ? 'reload-pistol' : 'reload-rifle';
    if (!this.play(clip, {gain: 1.55, rate: .98 + Math.random() * .04, send: .08})) {
      this.click(.3, 1); this.burst(.06, .18, 900, 'bandpass');
      return;
    }
    // accent the tactile beats on top of the recording
    window.setTimeout(() => this.click(.3, 1.06), 110);
    window.setTimeout(() => this.click(.34, .96), 420);
    window.setTimeout(() => this.click(.42, .88), 900);
  }

  foot(surface: SurfaceKind | boolean, weight = 1) {
    const kind = typeof surface === 'boolean' ? (surface ? 'snow' : 'stone') : surface;
    const volume = Math.min(1, .40 * Math.min(1.7, weight));
    const rate = .95 + Math.random() * .1;
    const pan = (this.footSide = 1 - this.footSide) ? .18 : -.18;

    // heavy / soft surfaces use the granular Fantozzi recordings
    const granular = kind === 'snow' || kind === 'grass' || kind === 'soil';
    const set = granular ? 'sand' : 'stone';
    const variant = 1 + Math.floor(Math.random() * 3);
    const clip = `${set}${pan > 0 ? 'R' : 'L'}${variant}`;
    if (this.play(clip, {
      gain: granular ? volume * .78 : volume,
      rate: granular ? .92 + Math.random() * .1 : rate,
      pan,
      send: .06,
      lowpass: kind === 'snow' ? 2600 : kind === 'grass' ? 3400 : 0,
    })) {
      if (kind === 'snow' || kind === 'grass') this.tone(74, .07, volume * .3, 44);
      if (kind === 'asphalt') this.burst(.03, volume * .5, 2600, 'highpass', .8);
      return;
    }

    // ---- synth fallback ----
    if (granular) {
      this.burst(kind === 'snow' ? .16 : .12, volume, kind === 'snow' ? 2100 : 950, 'highpass', .5);
      this.tone(78, .065, volume * .35, 45); return;
    }
    if (kind === 'metal') { this.click(volume * .5, 1.1); this.tone(420, .13, volume * .5, 270, 'triangle'); return; }
    if (kind === 'wood') { this.burst(.07, volume, 650); this.tone(155, .09, volume * .6, 90); return; }
    this.burst(.055, volume, kind === 'asphalt' ? 850 : 1600, 'bandpass', .7);
    this.tone(kind === 'asphalt' ? 85 : 130, .06, volume * .5, 65);
  }

  impact(surface: SurfaceKind, gain = 1) {
    if (surface === 'metal') {
      if (this.click(.22 * gain, 1.35)) { this.tone(1400, .16, .06 * gain, 580, 'triangle'); return; }
      this.burst(.07, .16 * gain, 4200, 'highpass'); this.tone(1400, .16, .07 * gain, 580, 'triangle');
    } else if (surface === 'glass') {
      this.burst(.18, .13 * gain, 6500, 'highpass', 2);
    } else if (surface === 'wood') {
      if (this.click(.18 * gain, .8)) return;
      this.burst(.12, .12 * gain, 900, 'bandpass', .7);
    } else {
      if (this.play('sand' + (Math.random() < .5 ? 'L' : 'R') + (1 + Math.floor(Math.random() * 3)), {gain: .16 * gain, rate: 1.5, send: .05, lowpass: 2200})) return;
      this.burst(surface === 'fabric' ? .07 : .12, .12 * gain, 1800, 'bandpass', .7);
    }
  }
}
