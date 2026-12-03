// WebAudio synth, code only — no audio files, no network. A sawtooth engine
// hum that rises with speed, filtered noise for the skid, a short chime for
// a lap and a low thud plus a high crack for a wall hit. Everything is
// created lazily on the first user gesture so the page never needs autoplay
// permission up front, and the mix ducks for half a beat on a hard impact.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidNoise: null,
    skidGain: null,
    skidFilter: null,
    muted: false,
    ready: false,
  };
}

/** Create the context and the always-on nodes. Safe to call repeatedly. */
export function ensureAudio(audio) {
  if (audio.ready) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(ctx.destination);
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 55;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    // Skid: looped white noise through a band-pass, gain driven by drift.
    const len = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    audio.skidNoise = ctx.createBufferSource();
    audio.skidNoise.buffer = buffer;
    audio.skidNoise.loop = true;
    audio.skidFilter = ctx.createBiquadFilter();
    audio.skidFilter.type = 'bandpass';
    audio.skidFilter.frequency.value = 900;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidNoise.connect(audio.skidFilter);
    audio.skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    audio.skidNoise.start();
    audio.ready = true;
  } catch {
    audio.ready = false;
  }
}

function resume(audio) {
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
}

/** Engine pitch follows speed; the pitch steps up a little each lap and
// each position gained, so the race sounds faster as it gets closer. */
export function updateEngine(audio, speed01, lap, position) {
  if (!audio.ready || audio.muted) return;
  resume(audio);
  const t = audio.ctx.currentTime;
  const lapLift = (lap - 1) * 6;
  const posLift = (4 - position) * 3;
  const freq = 52 + speed01 * 165 + lapLift + posLift;
  audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  audio.engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.075, t, 0.09);
}

/** Skid noise amount: 0 when gripping, 1 in a full drift. */
export function updateSkid(audio, amount) {
  if (!audio.ready || audio.muted) return;
  audio.skidGain.gain.setTargetAtTime(Math.min(1, amount) * 0.14, audio.ctx.currentTime, 0.05);
}

/** Two-note lap chime, brighter on the final lap. */
export function playLapChime(audio, finalLap) {
  if (!audio.ready || audio.muted) return;
  resume(audio);
  const t = audio.ctx.currentTime;
  const notes = finalLap ? [660, 880, 990] : [523, 659];
  notes.forEach((freq, i) => {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + i * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.22, t + i * 0.09 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.32);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t + i * 0.09);
    osc.stop(t + i * 0.09 + 0.36);
  });
}

/** Wall hit: a low thud plus a high crack, and the music ducks half a beat. */
export function playScrape(audio, hard) {
  if (!audio.ready || audio.muted) return;
  resume(audio);
  const t = audio.ctx.currentTime;
  const thud = audio.ctx.createOscillator();
  const thudGain = audio.ctx.createGain();
  thud.type = 'sine';
  thud.frequency.setValueAtTime(hard ? 90 : 120, t);
  thud.frequency.exponentialRampToValueAtTime(45, t + 0.14);
  thudGain.gain.setValueAtTime(hard ? 0.5 : 0.28, t);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  thud.connect(thudGain);
  thudGain.connect(audio.master);
  thud.start(t);
  thud.stop(t + 0.18);
  if (audio.master) {
    audio.master.gain.setTargetAtTime(0.22, t, 0.02);
    audio.master.gain.setTargetAtTime(0.5, t + 0.22, 0.12);
  }
}

/** Green-light go beep. */
export function playGo(audio) {
  if (!audio.ready || audio.muted) return;
  resume(audio);
  const t = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + 0.14);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}
