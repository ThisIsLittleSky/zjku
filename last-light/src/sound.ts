import type {WeaponId} from './state.ts';
import type {SurfaceKind} from './feedback';

/**
 * Tiny WebAudio synth: everything is generated (no samples to download).
 * Gunshots are a filtered noise crack + a pitched thump + a room tail, which
 * is enough to sell weight without shipping a megabyte of wav files.
 */
export class Sound {
  context: AudioContext | null = null;
  wind: GainNode | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = .7;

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
    this.context = new Ctor();
    this.master = this.context.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.context.destination);
    this.noiseBuffer = this.makeNoise(2.5);
    this.wind = this.context.createGain();
    this.wind.gain.value = .12;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    filter.Q.value = .6;
    source.connect(filter).connect(this.wind).connect(this.master);
    source.start();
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

  private burst(duration: number, volume: number, frequency: number, type: BiquadFilterType = 'lowpass', q = 1) {
    const ctx = this.context;
    if (!ctx || !this.master || !this.noiseBuffer) return;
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
    source.connect(filter).connect(gain).connect(this.master);
    source.start(now, Math.random() * 1.4);
    source.stop(now + duration + .02);
  }

  tone(frequency: number, duration: number, volume: number, glideTo = frequency * .6, type: OscillatorType = 'sine') {
    const ctx = this.context;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, glideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.0008, now + duration);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + .02);
  }

  noise(duration: number, volume: number, frequency = 800, type: BiquadFilterType = 'bandpass') {
    this.burst(duration, volume, frequency, type, .8);
  }

  shot(weapon: WeaponId) {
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
    if (weapon === 'knife' || weapon === 'mop' || weapon === 'board') {
      this.burst(.09, .18, 2600, 'bandpass', 2.4);
      return;
    }
    if (weapon === 'bow') {
      this.burst(.10, .22, 1400, 'bandpass', 3);
      this.tone(320, .16, .1, 180, 'triangle');
    }
  }

  foot(surface: SurfaceKind | boolean, weight = 1) {
    const kind=typeof surface==='boolean'?(surface?'snow':'stone'):surface;
    const volume=.09*Math.min(1.8,weight);
    if(kind==='snow'||kind==='grass'||kind==='soil'){
      this.burst(kind==='snow'?.16:.12,volume,kind==='snow'?2100:950,'highpass',.5);
      this.tone(78,.065,volume*.35,45);return;
    }
    if(kind==='metal'){this.burst(.055,volume,1800);this.tone(420,.13,volume*.5,270,'triangle');return;}
    if(kind==='wood'){this.burst(.07,volume,650);this.tone(155,.09,volume*.6,90);return;}
    this.burst(.055,volume,kind==='asphalt'?850:1600,'bandpass',.7);
    this.tone(kind==='asphalt'?85:130,.06,volume*.5,65);
  }

  impact(surface:SurfaceKind){
    if(surface==='metal'){this.burst(.07,.16,4200,'highpass');this.tone(1400,.16,.07,580,'triangle');}
    else if(surface==='glass'){this.burst(.18,.13,6500,'highpass',2);}
    else this.burst(surface==='fabric'?.07:.12,.12,surface==='wood'?900:1800,'bandpass',.7);
  }
}
