/**
 * Web Audio API Sound Synthesizer for Laser Tag Game
 */
export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.elimNoiseBuffer = null;
    this.roarNoiseBuffer = null;

    // Rate-limiting timers & counters for concurrent Web Audio nodes to prevent audio thread starvation/freezing
    this.lastLaserTime = 0;
    this.laserCountInWindow = 0;
    this.lastHitTime = 0;
    this.hitCountInWindow = 0;
  }

  init() {
    if (this.initialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.initialized = true;

      // Pre-compute shared noise buffers for zero-allocation audio playback during combat
      const sr = this.ctx.sampleRate;
      const elimLen = Math.floor(sr * 0.35);
      this.elimNoiseBuffer = this.ctx.createBuffer(1, elimLen, sr);
      const elimData = this.elimNoiseBuffer.getChannelData(0);
      for (let i = 0; i < elimLen; i++) {
        elimData[i] = Math.random() * 2 - 1;
      }

      const roarLen = Math.floor(sr * 1.2);
      this.roarNoiseBuffer = this.ctx.createBuffer(1, roarLen, sr);
      const roarData = this.roarNoiseBuffer.getChannelData(0);
      for (let i = 0; i < roarLen; i++) {
        roarData[i] = Math.random() * 2 - 1;
      }
    } catch (e) {
      console.warn("Web Audio API not supported:", e);
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Standard Laser Rifle Fire (Voice Throttled)
  playLaserShot(isScoped = false) {
    if (!this.initialized || !this.ctx) return;

    // Voice Limiting: Cap at max 4 concurrent laser sounds per 100ms window
    const nowMs = performance.now();
    if (nowMs - this.lastLaserTime > 100) {
      this.lastLaserTime = nowMs;
      this.laserCountInWindow = 0;
    }
    if (!isScoped && this.laserCountInWindow >= 4) return;
    this.laserCountInWindow++;

    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isScoped ? 'sawtooth' : 'sine';
    
    // Frequency sweep for laser "pew"
    const startFreq = isScoped ? 1200 : 880;
    const endFreq = isScoped ? 150 : 180;
    const duration = isScoped ? 0.22 : 0.12;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    gain.gain.setValueAtTime(isScoped ? 0.35 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);

    // Sub-bass thump for sniper scope shot
    if (isScoped) {
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(160, now);
      subOsc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
      
      subGain.gain.setValueAtTime(0.4, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      
      subOsc.connect(subGain);
      subGain.connect(this.ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.25);
    }
  }

  // Telescope / Scope Toggle Click Sound
  playScopeToggle(isScoped) {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isScoped ? 400 : 800, now);
    osc.frequency.exponentialRampToValueAtTime(isScoped ? 1200 : 300, now + 0.08);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  // Hit Marker Sound (Enemy Damaged, Throttled)
  playHitMarker() {
    if (!this.initialized || !this.ctx) return;

    const nowMs = performance.now();
    if (nowMs - this.lastHitTime > 80) {
      this.lastHitTime = nowMs;
      this.hitCountInWindow = 0;
    }
    if (this.hitCountInWindow >= 3) return;
    this.hitCountInWindow++;

    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.setValueAtTime(2400, now + 0.03);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Player Takes Damage Sound
  playDamageTaken() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.linearRampToValueAtTime(60, now + 0.15);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Iconic "OOF!" Player Death Sound Synthesizer
  playOof() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;

    // --- Voice Pitch Sweep (Fundamental & Harmonics) ---
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();

    osc1.type = 'triangle'; // Smooth vocal tone
    osc2.type = 'sawtooth'; // Slight vocal buzz / texture

    // Pitch curve: High initial pitch (~360Hz) quickly bending down to (~130Hz)
    osc1.frequency.setValueAtTime(360, now);
    osc1.frequency.exponentialRampToValueAtTime(130, now + 0.16);

    osc2.frequency.setValueAtTime(365, now);
    osc2.frequency.exponentialRampToValueAtTime(133, now + 0.16);

    // --- Formant Filter ("O-O-F" vocal tract resonance) ---
    const formantFilter = this.ctx.createBiquadFilter();
    formantFilter.type = 'bandpass';
    formantFilter.frequency.setValueAtTime(950, now);
    formantFilter.frequency.exponentialRampToValueAtTime(400, now + 0.16);
    formantFilter.Q.setValueAtTime(2.5, now);

    // --- Gain Envelope for Voice ---
    const voiceGain = this.ctx.createGain();
    voiceGain.gain.setValueAtTime(0.001, now);
    voiceGain.gain.linearRampToValueAtTime(0.5, now + 0.018); // Punchy attack
    voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.15, now);

    osc1.connect(formantFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(formantFilter);
    formantFilter.connect(voiceGain);
    voiceGain.connect(this.ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.16);
    osc2.stop(now + 0.16);

    // --- Soft "F" Breath Burst ---
    if (this.elimNoiseBuffer) {
      const fNoise = this.ctx.createBufferSource();
      fNoise.buffer = this.elimNoiseBuffer;

      const fFilter = this.ctx.createBiquadFilter();
      fFilter.type = 'highpass';
      fFilter.frequency.setValueAtTime(2000, now + 0.09);

      const fGain = this.ctx.createGain();
      fGain.gain.setValueAtTime(0.001, now);
      fGain.gain.setValueAtTime(0.08, now + 0.09);
      fGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      fNoise.connect(fFilter);
      fFilter.connect(fGain);
      fGain.connect(this.ctx.destination);

      fNoise.start(now + 0.09);
      fNoise.stop(now + 0.16);
    }
  }

  // Elimination / Blast Sound
  playElimination() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = this.elimNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.3);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    whiteNoise.start(now);
    whiteNoise.stop(now + 0.3);
  }

  // Reload Battery Sound
  playReload() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const delay = i * 0.08;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(400 + i * 200, now + delay);
      osc.frequency.exponentialRampToValueAtTime(600 + i * 300, now + delay + 0.06);

      gain.gain.setValueAtTime(0.15, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.01, now + delay + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + 0.06);
    }
  }

  // Match Victory Sound
  playVictory() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    const now = this.ctx.currentTime;

    notes.forEach((freq, index) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const delay = index * 0.12;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);

      gain.gain.setValueAtTime(0.25, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + 0.4);
    });
  }

  // Beast Awakening Roar Sound Synth
  playBeastRoar() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    
    // Deep Sub Bass Oscillator
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(140, now);
    subOsc.frequency.exponentialRampToValueAtTime(35, now + 1.2);

    subGain.gain.setValueAtTime(0.5, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    subOsc.connect(subGain);
    subGain.connect(this.ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 1.2);

    // Pre-allocated Rumble Noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.roarNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, now);
    filter.frequency.linearRampToValueAtTime(60, now + 1.2);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 1.2);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    noise.start(now);
    noise.stop(now + 1.2);
  }

  // Tentacle Whap / Slap Impact Sound
  playTentacleWhap() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;

    // High whip crack sweep
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.18);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);

    // Heavy bass impact thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(220, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.25);

    thudGain.gain.setValueAtTime(0.6, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    thud.connect(thudGain);
    thudGain.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.25);
  }

  // Coin Reward Sound (+10 or +100 Coins)
  playCoinPickup(isBeast = false) {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const notes = isBeast ? [587.33, 880, 1174.66, 1760] : [987.77, 1318.51];
    
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const delay = idx * 0.07;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);

      gain.gain.setValueAtTime(isBeast ? 0.35 : 0.25, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + 0.18);
    });
  }

  // Shop Buy Item Chime
  playShopBuy() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50];

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const delay = idx * 0.05;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);

      gain.gain.setValueAtTime(0.3, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + 0.25);
    });
  }

  // Tactical Shotgun Sound
  playShotgun() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(350, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);

    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Rapid Fire Machine Gun / SMG Sound
  playRapidFire() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(750, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.06);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Laser Grenade Launcher Explosion Sound
  playGrenadeExplode() {
    if (!this.initialized || !this.ctx) return;
    this.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 0.4);

    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.4);
  }
}
