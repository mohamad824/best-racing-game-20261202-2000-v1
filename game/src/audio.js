export function createAudioEngine() {
  return {
    ctx: null, engineOsc: null, engineOsc2: null, engineGain: null,
    skidSource: null, skidGain: null, started: false,
  };
}

export function startAudio(audio) {
  if (audio.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    const ctx = audio.ctx;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 60;
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineOsc2.frequency.value = 31;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    audio.engineOsc.connect(filter);
    audio.engineOsc2.connect(g2); g2.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(ctx.destination);
    audio.engineOsc.start();
    audio.engineOsc2.start();

    const len = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    audio.skidSource = ctx.createBufferSource();
    audio.skidSource.buffer = buffer;
    audio.skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidFilter.Q.value = 1.2;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidSource.connect(skidFilter);
    skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(ctx.destination);
    audio.skidSource.start();
    audio.started = true;
  } catch (err) {
    audio.started = false;
  }
}

export function updateEngineAudio(audio, speed, throttle, drifting, racing) {
  if (!audio.started || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const rpm = 55 + Math.abs(speed) * 3.4 + (throttle ? 22 : 0);
  audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
  audio.engineOsc2.frequency.setTargetAtTime(rpm * 0.5, t, 0.05);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.055 + Math.abs(speed) * 0.0006 : 0.015, t, 0.08);
  audio.skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, t, 0.05);
}

function beep(audio, freq, dur, delay, type) {
  if (!audio.started || !audio.ctx) return;
  const ctx = audio.ctx;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  const start = ctx.currentTime + (delay || 0);
  gain.gain.setValueAtTime(0.16, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(start); osc.stop(start + dur + 0.02);
}

export function playCountdownBeep(audio, final) {
  beep(audio, final ? 880 : 440, final ? 0.45 : 0.2, 0, 'square');
}

export function playFinishJingle(audio) {
  const notes = [523, 659, 784, 1046, 784, 1046];
  notes.forEach((n, i) => beep(audio, n, 0.28, i * 0.13, 'triangle'));
}

export function playScrapeSound(audio) {
  beep(audio, 180, 0.08, 0, 'sawtooth');
}
