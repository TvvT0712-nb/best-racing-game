// Synthesised sound, no audio files: a two-oscillator engine hum whose
// pitch follows speed, a filtered-noise skid, and short beeps for the
// countdown, the lap and the finish. Everything starts on a user gesture.
export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    skidSrc: null,
    started: false,
  };
}

export function ensureAudio(audio) {
  if (audio.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    osc.connect(engineGain);
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 30;
    const g2 = ctx.createGain();
    g2.gain.value = 0.4;
    osc2.connect(g2);
    g2.connect(engineGain);
    osc.start();
    osc2.start();
    // Skid: looped white noise through a band-pass.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = buf;
    skidSrc.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.8;
    const skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(filter);
    filter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();
    audio.engineOsc = osc;
    audio.engineOsc2 = osc2;
    audio.engineGain = engineGain;
    audio.skidSrc = skidSrc;
    audio.skidGain = skidGain;
    audio.started = true;
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    // Sound is garnish: a game with no audio device still plays.
    audio.started = false;
  }
}

export function updateEngineSound(audio, speed, topSpeed, drifting, racing) {
  if (!audio.started || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const frac = Math.max(0, Math.min(1, speed / topSpeed));
  const target = audio.muted || !racing ? 0 : 0.05 + frac * 0.06;
  audio.engineGain.gain.setTargetAtTime(target, t, 0.08);
  audio.engineOsc.frequency.setTargetAtTime(55 + frac * 165, t, 0.08);
  audio.engineOsc2.frequency.setTargetAtTime(28 + frac * 82, t, 0.08);
  const skid = audio.muted || !racing ? 0 : drifting ? 0.12 : 0;
  audio.skidGain.gain.setTargetAtTime(skid, t, 0.05);
}

export function beep(audio, freq, dur = 0.12, type = 'sine', vol = 0.2) {
  if (!audio.started || !audio.ctx || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Ignore: a beep never blocks the game.
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.engineGain && audio.ctx) {
    audio.engineGain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
  }
  return audio.muted;
}
