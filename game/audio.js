// Original procedural WebAudio synthesizer: canyon wind bed, Hijaz pluck motif, and game SFX.

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let windFilter = null;
  let windGain = null;
  let muted = false;
  let unlocked = false;
  let noteTimer = 0;
  let noteStep = 0;
  let driftCooldown = 0;

  // D Hijaz / warm Silk-Road modal scale frequencies (Hz).
  const SCALE = [293.66, 311.13, 369.99, 392.00, 440.00, 466.16, 554.37, 587.33];
  const MOTIF = [0, 4, 2, 1, 0, 3, 2, 4, 5, 4, 2, 0];

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.45;
      masterGain.connect(ctx.destination);

      // Continuous filtered canyon wind noise buffer.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 2.2;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 1.6;

      windGain = ctx.createGain();
      windGain.gain.value = 0.04;

      src.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      src.start();
      unlocked = true;
    } catch {
      unlocked = false;
    }
  }

  function setMuted(flag) {
    muted = flag;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function update(wind, activeMode, dt) {
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    if (driftCooldown > 0) driftCooldown -= dt;

    // Live wind ambience tracks GALE / BREEZE / LULL seamlessly.
    const cutoff = 180 + wind.speed * 780;
    const targetGain = activeMode === 'playing' ? 0.03 + wind.speed * 0.14 : 0.025;
    windFilter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.15);
    windGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.15);

    if (activeMode !== 'playing' || muted) return;
    noteTimer -= dt;
    if (noteTimer <= 0) {
      noteTimer = wind.state === 'LULL' ? 2.4 : wind.state === 'GALE' ? 1.15 : 1.7;
      const freq = SCALE[MOTIF[noteStep % MOTIF.length]];
      noteStep += 1;
      playPluck(freq, 0.045, 0.9);
    }
  }

  function playPluck(freq, volume = 0.08, dur = 0.7) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  function playFootstep(surface = 'sand') {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = surface === 'mirage' ? 320 : surface === 'salt' ? 145 : 105;
    osc.frequency.setValueAtTime(base + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  function playDriftTick() {
    if (!ctx || muted || driftCooldown > 0) return;
    driftCooldown = 0.14;
    playPluck(180 + Math.random() * 45, 0.025, 0.16);
  }

  function playBoost() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.35);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, now);
    lp.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  function playMount(boarding) {
    playPluck(boarding ? 293.66 : 220, 0.09, 0.3);
    if (boarding) setTimeout(() => playPluck(440, 0.09, 0.38), 75);
  }

  function playWindBell() {
    playPluck(784, 0.075, 1.35);
    playPluck(1174.66, 0.045, 1.1);
  }

  function playShard() {
    playPluck(587.33, 0.1, 0.55);
    setTimeout(() => playPluck(739.99, 0.09, 0.65), 80);
    setTimeout(() => playPluck(880, 0.1, 0.8), 160);
  }

  function playVista() {
    playPluck(440, 0.09, 1.0);
    setTimeout(() => playPluck(554.37, 0.09, 1.1), 130);
    setTimeout(() => playPluck(659.25, 0.1, 1.4), 260);
  }

  function playBeamIgnite(power = 1.0) {
    const notes = power >= 1 ? [293.66, 369.99, 440, 587.33, 739.99] : [392, 493.88, 587.33];
    notes.forEach((f, idx) => {
      setTimeout(() => playPluck(f, 0.11, 1.6), idx * 90);
    });
  }

  function playVictory() {
    const chord = [293.66, 369.99, 440, 587.33, 739.99, 880, 1174.66];
    chord.forEach((f, idx) => {
      setTimeout(() => playPluck(f, 0.12, 2.2), idx * 120);
    });
  }

  return {
    unlock,
    update,
    setMuted,
    toggleMute,
    isMuted,
    playFootstep,
    playDriftTick,
    playBoost,
    playMount,
    playWindBell,
    playShard,
    playVista,
    playBeamIgnite,
    playVictory,
  };
}
