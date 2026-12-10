// Web Audio API sound synthesizer — no external files needed
const AudioEngine = (() => {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let enabled = true;
  let musicPlaying = false;
  let musicTimeout = null;
  let currentMusicNotes = [];
  let musicNoteIndex = 0;
  let musicInterval = null;
  let bgmVolume = 0.3;
  let sfxVolume = 0.5;

  function init() {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(ctx.destination);

      musicGain = ctx.createGain();
      musicGain.gain.value = bgmVolume;
      musicGain.connect(masterGain);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = sfxVolume;
      sfxGain.connect(masterGain);

      console.log('[Audio] Initialized');
      return true;
    } catch(e) {
      console.warn('[Audio] Failed to init:', e.message);
      return false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function setEnabled(val) {
    enabled = val;
    if (masterGain) masterGain.gain.value = val ? 1 : 0;
  }

  function isEnabled() { return enabled; }

  function adsBlockAudio() {
    try { return typeof YandexSDK !== 'undefined' && YandexSDK.isSoundBlocked(); }
    catch (e) { return false; }
  }

  function playTone(freq, duration, type='square', gain=0.3, dest=null) {
    if (!ctx || !enabled || adsBlockAudio()) return;
    resume();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g);
    g.connect(dest || sfxGain);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  }

  function playNoise(duration, gain=0.2) {
    if (!ctx || !enabled || adsBlockAudio()) return;
    resume();
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1000;
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    src.start(ctx.currentTime);
    src.stop(ctx.currentTime + duration);
  }

  // Sound effects
  function sfxShoot() {
    playTone(800, 0.08, 'square', 0.15);
    playTone(600, 0.06, 'square', 0.1);
  }

  function sfxHit() {
    playTone(200, 0.1, 'sawtooth', 0.2);
    playNoise(0.05, 0.1);
  }

  function sfxExplosion() {
    playNoise(0.3, 0.3);
    playTone(80, 0.3, 'sawtooth', 0.3);
    playTone(60, 0.4, 'triangle', 0.2);
  }

  function sfxPlace() {
    playTone(400, 0.1, 'triangle', 0.15);
    setTimeout(() => playTone(600, 0.1, 'triangle', 0.15), 80);
  }

  function sfxUpgrade() {
    playTone(300, 0.12, 'triangle', 0.2);
    setTimeout(() => playTone(500, 0.1, 'triangle', 0.2), 100);
    setTimeout(() => playTone(800, 0.15, 'triangle', 0.2), 200);
  }

  function sfxCoin() {
    playTone(1200, 0.08, 'square', 0.12);
    setTimeout(() => playTone(1600, 0.1, 'square', 0.12), 60);
  }

  function sfxWaveStart() {
    playTone(300, 0.2, 'triangle', 0.2);
    setTimeout(() => playTone(400, 0.15, 'triangle', 0.2), 150);
    setTimeout(() => playTone(600, 0.25, 'triangle', 0.3), 300);
  }

  function sfxGameOver() {
    playTone(300, 0.3, 'sawtooth', 0.3);
    setTimeout(() => playTone(200, 0.3, 'sawtooth', 0.3), 250);
    setTimeout(() => playTone(100, 0.5, 'sawtooth', 0.4), 500);
  }

  function sfxCombo(level) {
    const base = 400 + level * 100;
    playTone(base, 0.12, 'square', 0.15);
    setTimeout(() => playTone(base * 1.25, 0.1, 'square', 0.15), 80);
    setTimeout(() => playTone(base * 1.5, 0.15, 'square', 0.2), 160);
  }

  function sfxClick() {
    playTone(1000, 0.05, 'sine', 0.08);
  }

  function sfxBoss() {
    playTone(100, 0.5, 'sawtooth', 0.4);
    playNoise(0.2, 0.25);
  }

  function sfxIce() {
    playTone(2000, 0.15, 'sine', 0.12);
    playNoise(0.1, 0.08);
  }

  function sfxHeal() {
    playTone(500, 0.15, 'sine', 0.15);
    setTimeout(() => playTone(700, 0.15, 'sine', 0.15), 120);
    setTimeout(() => playTone(900, 0.2, 'sine', 0.2), 240);
  }

  // Background music — simple procedural melody
  const bgmMelody = [
    // C major scale pattern
    [262, 0.25], [330, 0.25], [392, 0.25], [523, 0.25],
    [392, 0.25], [330, 0.25], [294, 0.25], [262, 0.25],
    [330, 0.25], [392, 0.25], [330, 0.25], [294, 0.25],
    [262, 0.25], [294, 0.25], [330, 0.25], [392, 0.25],
    [523, 0.5], [494, 0.25], [440, 0.25],
    [392, 0.5], [330, 0.25], [294, 0.25],
    [262, 0.5], [330, 0.25], [262, 0.25],
    [294, 0.5], [330, 0.25], [392, 0.25],
  ];

  function startMusic() {
    if (musicPlaying || !ctx || !enabled) return;
    musicPlaying = true;
    musicNoteIndex = 0;

    function playNext() {
      if (!musicPlaying || YandexSDK.isSoundBlocked()) {
        musicInterval = setTimeout(playNext, 500);
        return;
      }
      const [freq, dur] = bgmMelody[musicNoteIndex % bgmMelody.length];
      playTone(freq, dur * 0.9, 'triangle', 0.15, musicGain);
      musicNoteIndex++;
      musicInterval = setTimeout(playNext, dur * 1000);
    }
    playNext();
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicInterval) { clearTimeout(musicInterval); musicInterval = null; }
  }

  function setMusicVolume(v) {
    bgmVolume = v;
    if (musicGain) musicGain.gain.value = v;
  }

  function setSfxVolume(v) {
    sfxVolume = v;
    if (sfxGain) sfxGain.gain.value = v;
  }

  return {
    init, resume, setEnabled, isEnabled,
    sfxShoot, sfxHit, sfxExplosion, sfxPlace, sfxUpgrade, sfxCoin,
    sfxWaveStart, sfxGameOver, sfxCombo, sfxClick, sfxBoss, sfxIce, sfxHeal,
    startMusic, stopMusic, setMusicVolume, setSfxVolume
  };
})();