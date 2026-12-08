// Every sound is synthesised with WebAudio at run time: a kick thump, a
// whistle, a goal horn and a crowd swell. No audio files are shipped, so
// the game loads nothing over the network and works offline.
export function createAudio() {
  let context = null;
  let muted = false;
  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }
  function tone(freq, dur, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }
  function noise(dur, gainValue, lowFreq) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = lowFreq;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }
  return {
    unlock() { ensure(); if (context && context.state === 'suspended') context.resume(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    kick(power) { tone(160 - power * 60, 0.09, 'sine', 0.35, 55); noise(0.05, 0.12, 900); },
    pass() { tone(320, 0.07, 'triangle', 0.18, 520); },
    bounce() { tone(220, 0.05, 'sine', 0.12, 140); },
    whistle(times) {
      for (let i = 0; i < times; i += 1) {
        setTimeout(() => tone(2350, 0.35, 'square', 0.07), i * 450);
      }
    },
    goal() {
      tone(392, 0.5, 'sawtooth', 0.14, 392);
      tone(523, 0.6, 'sawtooth', 0.14, 523);
      noise(1.4, 0.22, 1100);
    },
    cheer() { noise(1.1, 0.16, 1400); },
  };
}
