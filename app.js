/* =====================================================
   PerverGuess — Multi-Mode Music Guessing Game Engine
   Modes:
   - classic (default Time Attack 30s / 60s)
   - Category 1 (Süre ve Kesit): heardle, reverse, random_snippet, speedrun
   - Category 2 (Ses Manipülasyonu): speed_mod, lofi, stem
   - Category 3 (Bilgi ve Söz): lyrics, emoji
   ===================================================== */

(() => {
  "use strict";

  // ==================== MODE REGISTRY ====================
  const HEARDLE_STEPS = [1, 2, 4, 7, 11, 15];
  const HEARDLE_MAX_SEC = 15;
  const SNIPPET_LEN_SEC = 5;
  const SPEEDRUN_START_SEC = 60;
  const SPEEDRUN_BONUS_SEC = 5;
  const SPEEDRUN_LEVELS = {
    fast: { label: "HIZLI", startRate: 1.5, step: 0.1, maxRate: 3.0 },
    turbo: { label: "TURBO", startRate: 2.0, step: 0.15, maxRate: 3.0 },
    extreme: { label: "3X CHALLENGE", startRate: 3.0, step: 0, maxRate: 3.0 },
  };

  const MODES = {
    classic: {
      id: "classic",
      name: "Klasik",
      label: "Klasik (Time Attack)",
      category: "default",
      usesAudio: true,
      timed: true,
      allowRewind: true,
      note: "",
    },
    heardle: {
      id: "heardle",
      name: "Kademeli Süre",
      label: "Kademeli Süre (Heardle)",
      category: "time",
      usesAudio: true,
      timed: false,
      allowRewind: false,
      note: "Her yanlışta veya Pas Geç'te süre uzar: 1s → 2s → 4s → 7s → 11s → 15s",
    },
    reverse: {
      id: "reverse",
      name: "Tersine Sarılmış",
      label: "Tersine Sarılmış (Reverse)",
      category: "time",
      usesAudio: true,
      timed: false,
      allowRewind: false,
      note: "Şarkının nakarat/orta kısmından 5 saniyelik kesit tersten çalınır.",
    },
    random_snippet: {
      id: "random_snippet",
      name: "Rastgele Kesit",
      label: "Rastgele Kesit (5 sn)",
      category: "time",
      usesAudio: true,
      timed: false,
      allowRewind: false,
      note: "Şarkının %20 ile %80'i arasından rastgele sadece 5 saniye çalınır.",
    },
    speedrun: {
      id: "speedrun",
      name: "Speedrun",
      label: "Speedrun (60sn)",
      category: "time",
      usesAudio: true,
      timed: true,
      allowRewind: true,
      note: "60 sn ile başla! Şarkılar 3x'e kadar hızlanır ve anında geçer (+5 sn).",
    },
    speed_mod: {
      id: "speed_mod",
      name: "Slowed / Sped Up",
      label: "Slowed / Sped Up",
      category: "audio",
      usesAudio: true,
      timed: false,
      allowRewind: true,
      note: "",
    },
    lofi: {
      id: "lofi",
      name: "Bozuk Ses",
      label: "Bozuk Ses (Lo-fi / 8-Bit)",
      category: "audio",
      usesAudio: true,
      timed: false,
      allowRewind: true,
      note: "",
    },
    stem: {
      id: "stem",
      name: "Enstrümantal / A Capella",
      label: "Enstrümantal / A Capella",
      category: "audio",
      usesAudio: true,
      timed: false,
      allowRewind: true,
      note: "",
    },
    lyrics: {
      id: "lyrics",
      name: "Sözden Bul",
      label: "Sözden Bul (Lyrics)",
      category: "clue",
      usesAudio: false,
      timed: false,
      allowRewind: false,
      note: "Ses yok! 1–2 satırlık şarkı sözünden bul. Yanlışta veya İpucu'nda harfler açılır.",
    },
    emoji: {
      id: "emoji",
      name: "Emoji ile Tahmin",
      label: "Emoji ile Tahmin",
      category: "clue",
      usesAudio: false,
      timed: false,
      allowRewind: false,
      note: "Ses yok! Emojilerden şarkıyı tahmin et. Yanlışta veya İpucu'nda harf/sanatçı açılır.",
    },
  };

  // ==================== DOM REFERENCES ====================
  const $ = (id) => document.getElementById(id);

  const views = {
    home: $("view-home"),
    countdown: $("view-countdown"),
    game: $("view-game"),
    results: $("view-results"),
  };

  const dom = {
    topProgress: $("topProgress"),
    topProgressFill: $("topProgressFill"),
    volumeToggle: $("volumeToggle"),
    iconSoundOn: $("iconSoundOn"),
    iconSoundOff: $("iconSoundOff"),
    musicVolume: $("musicVolume"),
    toastLayer: $("toastLayer"),
    screenFlash: $("screenFlash"),

    // Home / Mode selector
    urlField: $("urlField"),
    playlistInput: $("playlistInput"),
    clearUrlBtn: $("clearUrlBtn"),
    loadBtn: $("loadBtn"),
    playlistStatus: $("playlistStatus"),
    statusText: $("statusText"),
    loadProgressWrap: $("loadProgressWrap"),
    loadProgressFill: $("loadProgressFill"),
    demoBtn: $("demoBtn"),
    curatedBtn: $("curatedBtn"),
    modeButtons: Array.from(document.querySelectorAll("[data-mode]")),
    durationButtons: Array.from(document.querySelectorAll(".duration-option")),
    roundButtons: Array.from(document.querySelectorAll(".round-option")),
    speedPreButtons: Array.from(document.querySelectorAll("[data-speed-rate]")),
    lofiPreButtons: Array.from(document.querySelectorAll("[data-lofi-type]")),
    stemPreButtons: Array.from(document.querySelectorAll("[data-stem-type]")),
    speedrunPreButtons: Array.from(document.querySelectorAll("[data-speedrun-level]")),
    optClassic: $("opt-classic"),
    optSpeedMod: $("opt-speed_mod"),
    optLofi: $("opt-lofi"),
    optStem: $("opt-stem"),
    optSpeedrun: $("opt-speedrun"),
    optNote: $("opt-note"),
    optRounds: $("opt-rounds"),
    startBtn: $("startBtn"),
    startBtnLabel: $("startBtnLabel"),

    // Countdown
    countdownModeTag: $("countdownModeTag"),
    countdownNumber: $("countdownNumber"),

    // Game HUD
    hudLeftLabel: $("hudLeftLabel"),
    hudTimer: $("hudTimer"),
    activeModePill: $("activeModePill"),
    streakPill: $("streakPill"),
    streakCount: $("streakCount"),
    remainingLabel: $("remainingLabel"),
    hudScore: $("hudScore"),
    hudCorrectSub: $("hudCorrectSub"),

    // Live mode bar
    gameModeBar: $("gameModeBar"),
    liveSpeedToggle: $("liveSpeedToggle"),
    liveLofiToggle: $("liveLofiToggle"),
    liveStemToggle: $("liveStemToggle"),
    liveSpeedButtons: Array.from(document.querySelectorAll("[data-live-speed]")),
    liveLofiButtons: Array.from(document.querySelectorAll("[data-live-lofi]")),
    liveStemButtons: Array.from(document.querySelectorAll("[data-live-stem]")),
    modeStatusBadge: $("modeStatusBadge"),

    // Stage
    lastReveal: $("lastReveal"),
    lastRevealBadge: $("lastRevealBadge"),
    lastRevealText: $("lastRevealText"),
    visualizerShell: $("visualizerShell"),
    visualizerCanvas: $("visualizerCanvas"),
    audioPlayStateBtn: $("audioPlayStateBtn"),
    audioLoader: $("audioLoader"),
    audioLoaderText: $("audioLoaderText"),

    // Heardle bar
    heardleBarWrap: $("heardleBarWrap"),
    heardleUnlocked: $("heardleUnlocked"),
    heardlePlayhead: $("heardlePlayhead"),
    heardleStepLabel: $("heardleStepLabel"),

    // Snippet bar
    snippetBarWrap: $("snippetBarWrap"),
    snippetBarFill: $("snippetBarFill"),
    snippetWindowLabel: $("snippetWindowLabel"),
    snippetTimeLabel: $("snippetTimeLabel"),

    // Non-audio clue stage
    clueStage: $("clueStage"),
    lyricsCard: $("lyricsCard"),
    lyricsClueText: $("lyricsClueText"),
    lyricsLoader: $("lyricsLoader"),
    emojiCard: $("emojiCard"),
    emojiClueText: $("emojiClueText"),
    hintRevealBox: $("hintRevealBox"),

    // Guess & actions
    guessBox: $("guessBox"),
    guessInput: $("guessInput"),
    submitGuessBtn: $("submitGuessBtn"),
    autocompleteList: $("autocompleteList"),
    replayBtn: $("replayBtn"),
    replayBtnLabel: $("replayBtnLabel"),
    rewindBtn: $("rewindBtn"),
    hintBtn: $("hintBtn"),
    skipBtn: $("skipBtn"),
    skipBtnLabel: $("skipBtnLabel"),
    changeModeBtn: $("changeModeBtn"),
    quitBtn: $("quitBtn"),

    // Results
    resultsTag: $("resultsTag"),
    resultsModeBadge: $("resultsModeBadge"),
    resultsScore: $("resultsScore"),
    resultsScoreLabel: $("resultsScoreLabel"),
    resultsPlaylistName: $("resultsPlaylistName"),
    statCorrectCount: $("statCorrectCount"),
    statAccuracy: $("statAccuracy"),
    statBestCombo: $("statBestCombo"),
    statBestStreak: $("statBestStreak"),
    replayRoundBtn: $("replayRoundBtn"),
    newPlaylistBtn: $("newPlaylistBtn"),
    summaryCount: $("summaryCount"),
    summaryList: $("summaryList"),
  };

  // ==================== STATE ====================
  const state = {
    playlistName: "",
    playlistId: "",
    tracks: [],
    duration: 60, // for classic mode (30 or 60)
    totalRounds: 10, // 5, 10, 15, or 20 (hidden in speedrun)
    sfxEnabled: true,
    volume: 0.8,

    // Mode configuration
    mode: "classic",
    speedRate: 0.6,        // 0.6 (slowed) or 1.5 (sped up)
    speedrunLevel: "extreme", // fast | turbo | extreme (3x)
    lofiType: "underwater", // underwater (400Hz) or bit8
    stemType: "instrumental", // instrumental or acapella

    // Round state
    phase: "home",         // home | countdown | playing | results
    pool: [],
    totalInRound: 0,
    askedCount: 0,
    currentTrack: null,
    currentClipStart: 0,
    currentSnippetLen: 0,
    currentTrackAskedAt: 0,
    currentWrongCount: 0,
    currentHintLevel: 0,
    heardleStepIndex: 0,

    // Unified Scoring & Combo
    points: 0,
    correctCount: 0,
    streak: 0,
    bestStreak: 0,
    bestCombo: 1,
    attempts: 0,
    solveTimes: [],
    history: [],           // { track, status, elapsed, pointsEarned }

    // Timers & handles
    endTime: 0,
    timerTotalSec: 60,
    timerRaf: null,
    progressRaf: null,
    countdownTimer: null,
    snippetStopTimer: null,
    lastRevealTimeout: null,
    loadingTracksAbort: null,
    lyricsAbort: null,
    reverseAbort: null,
    audioLoadSeq: 0,       // prevents stale async callbacks

    // UI helpers
    acMatches: [],
    acSelectedIndex: -1,
    activeSummaryTrackId: null,
    audioErrorCount: 0,
    lastLoadedUrl: "",
  };

  // ==================== AUDIO ELEMENTS & WEB AUDIO FX BUS ====================
  const audio = new Audio();
  audio.crossOrigin = "anonymous";
  audio.preload = "auto";
  audio.volume = state.volume;

  const summaryAudio = new Audio();
  summaryAudio.preload = "none";
  summaryAudio.volume = state.volume;

  let audioCtx = null;
  let analyser = null;
  let dataArray = null;
  let mediaSourceNode = null;
  let modeInputGain = null;
  let masterGain = null;
  let activeFxNodes = [];
  let activeBufferSource = null;
  let reverseBuffer = null;
  let reverseStartCtxTime = 0;
  let reverseSliceStart = 0;
  let reverseSliceLen = SNIPPET_LEN_SEC;
  let isReversePlaying = false;
  let vizRaf = null;
  let vizFallbackPhase = 0;

  // In-memory Blob prefetch cache for zero-latency transitions (especially Speedrun)
  const prefetchBlobUrls = new Map(); // rawUrl -> blobUrl
  const prefetchInFlight = new Map(); // rawUrl -> AbortController

  function getSpeedrunConfig() {
    return SPEEDRUN_LEVELS[state.speedrunLevel] || SPEEDRUN_LEVELS.turbo;
  }

  function getSpeedrunPlaybackRate() {
    const cfg = getSpeedrunConfig();
    const rate = cfg.startRate + state.correctCount * cfg.step;
    return Math.min(cfg.maxRate, Math.round(rate * 100) / 100);
  }

  function clearPrefetchCache() {
    for (const ctrl of prefetchInFlight.values()) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    prefetchInFlight.clear();
    for (const blobUrl of prefetchBlobUrls.values()) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }
    prefetchBlobUrls.clear();
  }

  function prefetchUpcomingTracks(count = 2) {
    if (!MODES[state.mode].usesAudio || state.mode === "reverse") return;
    const upcoming = state.pool.slice(-count).reverse();
    for (const t of upcoming) {
      const url = t?.previewUrl;
      if (!url || prefetchBlobUrls.has(url) || prefetchInFlight.has(url)) continue;
      const ctrl = new AbortController();
      prefetchInFlight.set(url, ctrl);
      fetch(resolvePlayableUrl(url), { signal: ctrl.signal })
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          prefetchInFlight.delete(url);
          if (blob && state.phase === "playing") {
            prefetchBlobUrls.set(url, URL.createObjectURL(blob));
          }
        })
        .catch(() => {
          prefetchInFlight.delete(url);
        });
    }
  }

  function apiUrl(path) {
    return `api/${path.replace(/^\/+/, "")}`;
  }

  function resolvePlayableUrl(rawUrl) {
    if (!rawUrl) return "";
    if (/^https?:\/\//i.test(rawUrl)) {
      return apiUrl(`audio?url=${encodeURIComponent(rawUrl)}`);
    }
    return rawUrl;
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    if (!masterGain && audioCtx) {
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      dataArray = new Uint8Array(analyser.frequencyBinCount);

      modeInputGain = audioCtx.createGain();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = state.sfxEnabled ? state.volume : 0;

      modeInputGain.connect(analyser);
      analyser.connect(masterGain);
      masterGain.connect(audioCtx.destination);
    }
    if (!mediaSourceNode && audioCtx) {
      try {
        mediaSourceNode = audioCtx.createMediaElementSource(audio);
        mediaSourceNode.connect(modeInputGain);
      } catch {
        // Fallback if already attached
      }
    }
    return audioCtx;
  }

  function updateMasterVolume() {
    const effVol = state.sfxEnabled ? state.volume : 0;
    audio.volume = effVol;
    summaryAudio.volume = effVol;
    if (masterGain && audioCtx) {
      masterGain.gain.setValueAtTime(effVol, audioCtx.currentTime);
    }
  }

  function clearFxGraph() {
    if (modeInputGain) {
      try {
        modeInputGain.disconnect();
      } catch {
        // ignore
      }
    }
    for (const node of activeFxNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    activeFxNodes = [];
    if (modeInputGain && analyser) {
      modeInputGain.connect(analyser);
    }
  }

  function makeBitcrushCurve(steps = 12) {
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.round(x * steps) / steps;
    }
    return curve;
  }

  let activeLoadedHandler = null;
  let activeErrorHandler = null;

  function setPitchPreserve(val) {
    if ("preservesPitch" in audio) audio.preservesPitch = val;
    if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = val;
    if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = val;
  }

  function applyPlaybackRate() {
    if (state.mode === "speed_mod") {
      setPitchPreserve(false);
      audio.defaultPlaybackRate = state.speedRate;
      audio.playbackRate = state.speedRate;
    } else if (state.mode === "speedrun") {
      const rate = getSpeedrunPlaybackRate();
      setPitchPreserve(true);
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    } else {
      setPitchPreserve(true);
      audio.defaultPlaybackRate = 1.0;
      audio.playbackRate = 1.0;
    }
  }

  function detachTrackListeners() {
    if (activeLoadedHandler) {
      audio.removeEventListener("loadedmetadata", activeLoadedHandler);
      activeLoadedHandler = null;
    }
    if (activeErrorHandler) {
      audio.removeEventListener("error", activeErrorHandler);
      activeErrorHandler = null;
    }
  }

  function configureAudioGraphForMode(usingRealStem = false) {
    const ctx = ensureAudioContext();
    if (!ctx || !modeInputGain || !analyser) return;

    clearFxGraph();
    applyPlaybackRate();

    if (state.mode === "lofi") {
      try {
        modeInputGain.disconnect();
      } catch {
        // ignore
      }
      if (state.lofiType === "underwater") {
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.setValueAtTime(400, ctx.currentTime);
        lowpass.Q.setValueAtTime(2.6, ctx.currentTime);
        modeInputGain.connect(lowpass);
        lowpass.connect(analyser);
        activeFxNodes.push(lowpass);
      } else {
        // 8-Bit / Lo-fi crunch
        const highpass = ctx.createBiquadFilter();
        highpass.type = "highpass";
        highpass.frequency.setValueAtTime(190, ctx.currentTime);

        const shaper = ctx.createWaveShaper();
        shaper.curve = makeBitcrushCurve(8);
        shaper.oversample = "none";

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.setValueAtTime(1850, ctx.currentTime);
        lowpass.Q.setValueAtTime(1.4, ctx.currentTime);

        modeInputGain.connect(highpass);
        highpass.connect(shaper);
        shaper.connect(lowpass);
        lowpass.connect(analyser);
        activeFxNodes.push(highpass, shaper, lowpass);
      }
      return;
    }

    if (state.mode === "stem" && !usingRealStem) {
      // Mid/Side phase cancellation simulation for non-separated tracks
      try {
        modeInputGain.disconnect();
      } catch {
        // ignore
      }
      const splitter = ctx.createChannelSplitter(2);
      modeInputGain.connect(splitter);

      if (state.stemType === "instrumental") {
        // L - R cancels center-panned vocals; mix gentle low-end mono back for drums/bass
        const leftGain = ctx.createGain();
        leftGain.gain.value = 1.05;
        const rightInvert = ctx.createGain();
        rightInvert.gain.value = -1.05;
        const diffBus = ctx.createGain();
        diffBus.gain.value = 1.25;

        const bassSum = ctx.createGain();
        bassSum.gain.value = 0.5;
        const bassFilter = ctx.createBiquadFilter();
        bassFilter.type = "lowpass";
        bassFilter.frequency.setValueAtTime(170, ctx.currentTime);
        const bassOut = ctx.createGain();
        bassOut.gain.value = 0.85;

        splitter.connect(leftGain, 0);
        splitter.connect(rightInvert, 1);
        leftGain.connect(diffBus);
        rightInvert.connect(diffBus);
        diffBus.connect(analyser);

        splitter.connect(bassSum, 0);
        splitter.connect(bassSum, 1);
        bassSum.connect(bassFilter);
        bassFilter.connect(bassOut);
        bassOut.connect(analyser);

        activeFxNodes.push(splitter, leftGain, rightInvert, diffBus, bassSum, bassFilter, bassOut);
      } else {
        // A Capella simulation: sum mid channel (L+R)*0.5 and isolate vocal frequency band
        const midSum = ctx.createGain();
        midSum.gain.value = 0.7;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(240, ctx.currentTime);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(3600, ctx.currentTime);
        const boost = ctx.createBiquadFilter();
        boost.type = "peaking";
        boost.frequency.setValueAtTime(1500, ctx.currentTime);
        boost.gain.setValueAtTime(6, ctx.currentTime);
        boost.Q.setValueAtTime(0.9, ctx.currentTime);

        splitter.connect(midSum, 0);
        splitter.connect(midSum, 1);
        midSum.connect(hp);
        hp.connect(lp);
        lp.connect(boost);
        boost.connect(analyser);

        activeFxNodes.push(splitter, midSum, hp, lp, boost);
      }
    }
  }

  // Stop active reverse BufferSourceNode
  function stopReverseSource() {
    isReversePlaying = false;
    if (activeBufferSource) {
      try {
        activeBufferSource.onended = null;
        activeBufferSource.stop();
        activeBufferSource.disconnect();
      } catch {
        // ignore already stopped
      }
      activeBufferSource = null;
    }
  }

  // Strict global cleanup called on every mode change, round end, quit, or navigation
  function cleanupAudioAndTimers() {
    state.audioLoadSeq++;

    if (state.timerRaf) {
      cancelAnimationFrame(state.timerRaf);
      state.timerRaf = null;
    }
    if (state.progressRaf) {
      cancelAnimationFrame(state.progressRaf);
      state.progressRaf = null;
    }
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }
    if (state.snippetStopTimer) {
      clearTimeout(state.snippetStopTimer);
      state.snippetStopTimer = null;
    }
    if (state.lyricsAbort) {
      state.lyricsAbort.abort();
      state.lyricsAbort = null;
    }
    if (state.reverseAbort) {
      state.reverseAbort.abort();
      state.reverseAbort = null;
    }

    stopReverseSource();
    reverseBuffer = null;
    clearPrefetchCache();

    detachTrackListeners();
    audio.pause();
    audio.defaultPlaybackRate = 1.0;
    audio.playbackRate = 1.0;
    setPitchPreserve(true);
    clearFxGraph();
    stopVisualizer();
    stopSummaryAudio();
    dom.audioLoader.classList.add("hidden");
    dom.audioLoaderText.textContent = "";
    dom.lyricsLoader.classList.add("hidden");
  }

  // Synthesized SFX
  function playSfx(type) {
    if (!state.sfxEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const makeTone = (freq, startOffset, dur, wave, vol, endFreq = null) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + dur);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (type === "correct") {
      makeTone(523.25, 0, 0.24, "triangle", 0.14);
      makeTone(659.25, 0.055, 0.24, "triangle", 0.14);
      makeTone(783.99, 0.11, 0.26, "triangle", 0.14);
    } else if (type === "wrong") {
      makeTone(165, 0, 0.2, "sawtooth", 0.1, 110);
    } else if (type === "skip") {
      makeTone(420, 0, 0.13, "sine", 0.06, 240);
    } else if (type === "tick") {
      makeTone(660, 0, 0.09, "sine", 0.07);
    } else if (type === "go") {
      makeTone(880, 0, 0.26, "triangle", 0.13);
    } else if (type === "bonus") {
      makeTone(784, 0, 0.12, "sine", 0.08);
      makeTone(1046.5, 0.07, 0.18, "sine", 0.09);
    }
  }

  // ==================== TURKISH & FUZZY TEXT NORMALIZATION ====================
  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .replace(/İ/g, "i")
      .replace(/I/g, "i")
      .replace(/ı/g, "i")
      .toLowerCase()
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c")
      .replace(/â/g, "a")
      .replace(/î/g, "i")
      .replace(/û/g, "u")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’"`]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function stripAnnotations(title) {
    return String(title || "")
      .replace(/\s*\([^)]*(feat|ft\.?|remix|remaster|live|acoustic|edit|version|radio|prod\.?)[^)]*\)/gi, "")
      .replace(/\s*\[[^\]]*\]/g, "")
      .replace(/\s*-\s*(remaster(ed)?|single|radio edit|live|acoustic|version|remix).*$/gi, "")
      .trim();
  }

  function prepareTrack(raw) {
    const cleanTitle = stripAnnotations(raw.title) || raw.title;
    return {
      ...raw,
      cleanTitle,
      normTitle: normalizeText(raw.title),
      normCleanTitle: normalizeText(cleanTitle),
      normArtist: normalizeText(raw.artist),
      normCombined: normalizeText(`${raw.title} ${raw.artist}`),
    };
  }

  function scoreMatch(track, rawQuery) {
    const q = normalizeText(rawQuery);
    if (!q) return 0;

    if (track.normCleanTitle === q || track.normTitle === q) return 1000;
    if (track.normCleanTitle.startsWith(q) || track.normTitle.startsWith(q)) return 800;
    if (track.normTitle.includes(q)) return 620;
    if (track.normArtist.startsWith(q)) return 460;
    if (track.normArtist.includes(q)) return 380;

    const tokens = q.split(" ").filter(Boolean);
    if (tokens.length > 1) {
      if (tokens.every((t) => track.normTitle.includes(t))) return 700;
      if (tokens.every((t) => track.normCombined.includes(t))) return 540;
    }

    let qi = 0;
    const hay = track.normCleanTitle || track.normTitle;
    for (let i = 0; i < hay.length && qi < q.length; i++) {
      if (hay[i] === q[qi]) qi++;
    }
    if (qi === q.length && q.length >= 3) {
      return 240 - Math.min(80, hay.length - q.length);
    }

    return 0;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  function isGuessCorrect(track, rawInput) {
    const q = normalizeText(rawInput);
    if (!q) return false;
    if (q === track.normTitle || q === track.normCleanTitle) return true;
    if (q === normalizeText(`${track.title} - ${track.artist}`)) return true;
    if (q === normalizeText(`${track.title} ${track.artist}`)) return true;
    if (q === normalizeText(`${track.artist} - ${track.title}`)) return true;
    const target = track.normCleanTitle;
    if (target.length >= 6 && Math.abs(target.length - q.length) <= 1) {
      if (levenshtein(target, q) <= 1) return true;
    }
    return false;
  }

  // ==================== UNIFIED SCORING & COMBO ====================
  function comboMultiplierForStreak(streak) {
    if (streak >= 9) return 3;
    if (streak >= 6) return 2.5;
    if (streak >= 4) return 2;
    if (streak >= 2) return 1.5;
    return 1;
  }

  function calculatePoints(elapsedSec, hintLevel, heardleStepIdx, streakAfter) {
    const base = 100;
    const mode = state.mode;
    let bonus = 0;

    if (mode === "heardle") {
      const table = [150, 120, 90, 60, 30, 0];
      bonus = table[Math.min(heardleStepIdx, table.length - 1)] || 0;
    } else if (mode === "lyrics" || mode === "emoji") {
      bonus = hintLevel === 0 ? 50 : hintLevel === 1 ? 25 : 0;
    } else {
      bonus = Math.max(0, Math.round(50 * Math.max(0, 1 - elapsedSec / 15)));
      if (mode === "speedrun") {
        bonus += Math.round((getSpeedrunPlaybackRate() - 1) * 50);
      }
    }

    const mult = comboMultiplierForStreak(streakAfter);
    return Math.round((base + bonus) * mult);
  }

  // ==================== UI HELPERS ====================
  function showView(name) {
    if (name !== "game" && name !== "countdown") {
      cleanupAudioAndTimers();
    }
    state.phase = name === "game" ? "playing" : name;
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle("view-active", key === name);
    });
    const modeCfg = MODES[state.mode];
    dom.topProgress.classList.toggle("visible", name === "game" && modeCfg.timed);
    if (name !== "results") stopSummaryAudio();
  }

  function setStatus(type, text, showProgress = false, progressPct = 0) {
    dom.playlistStatus.className = `playlist-status ${type || ""}`;
    dom.statusText.textContent = text || "";
    dom.urlField.classList.toggle("error", type === "error");
    dom.loadProgressWrap.classList.toggle("hidden", !showProgress);
    dom.loadProgressFill.style.width = `${Math.max(0, Math.min(100, progressPct))}%`;
  }

  function triggerFlash(kind) {
    dom.screenFlash.className = "screen-flash";
    void dom.screenFlash.offsetWidth;
    dom.screenFlash.classList.add(kind === "correct" ? "flash-correct" : "flash-wrong");
  }

  function showToast(text, kind = "streak") {
    const el = document.createElement("div");
    const cls =
      kind === "streak"
        ? "toast-streak"
        : kind === "bonus"
        ? "toast-bonus"
        : "toast-info";
    el.className = `toast ${cls}`;
    el.textContent = text;
    dom.toastLayer.appendChild(el);
    setTimeout(() => el.remove(), 1450);
  }

  function formatTimer(secondsFloat) {
    const clamped = Math.max(0, Math.ceil(secondsFloat));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function looksLikeSpotifyInput(val) {
    const s = val.trim();
    return (
      /spotify\.com\/(?:intl-[a-z]{2}\/)?(?:embed\/)?playlist\/[A-Za-z0-9]+/i.test(s) ||
      /spotify:playlist:[A-Za-z0-9]+/i.test(s) ||
      /spotify\.link\/[A-Za-z0-9]+/i.test(s) ||
      /^[A-Za-z0-9]{22}$/.test(s)
    );
  }

  function updateStartButtonState() {
    const modeCfg = MODES[state.mode];
    const hasTracks = state.tracks.length > 0;
    const playableForMode = modeCfg.usesAudio
      ? state.tracks.some((t) => Boolean(t.previewUrl))
      : hasTracks;

    // Allow starting Lyrics/Emoji even before picking a playlist by auto-loading curated list
    if (!hasTracks && !modeCfg.usesAudio) {
      dom.startBtn.disabled = false;
      dom.startBtn.classList.add("pulse-ready");
      dom.startBtnLabel.textContent = "Seçkiyle Başlat";
      return;
    }

    dom.startBtn.disabled = !playableForMode;
    dom.startBtn.classList.toggle("pulse-ready", playableForMode);
    dom.startBtnLabel.textContent = `${modeCfg.name} Başlat`;
  }

  // ==================== MODE SELECTION & HASH ROUTING ====================
  function selectMode(modeId, pushHash = true) {
    if (!MODES[modeId]) modeId = "classic";
    cleanupAudioAndTimers();
    state.mode = modeId;

    dom.modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === modeId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    // Show contextual sub-options
    dom.optClassic.classList.toggle("hidden", modeId !== "classic");
    dom.optSpeedMod.classList.toggle("hidden", modeId !== "speed_mod");
    dom.optLofi.classList.toggle("hidden", modeId !== "lofi");
    dom.optStem.classList.toggle("hidden", modeId !== "stem");
    dom.optSpeedrun.classList.toggle("hidden", modeId !== "speedrun");

    const note = MODES[modeId].note;
    dom.optNote.classList.toggle("hidden", !note);
    dom.optNote.textContent = note;

    // Hide round selector in Speedrun (time-attack endless until 00:00)
    dom.optRounds.classList.toggle("hidden", modeId === "speedrun");

    if (pushHash && window.location.hash !== `#${modeId}`) {
      window.history.replaceState(null, "", `#${modeId}`);
    }

    updateStartButtonState();
  }

  window.addEventListener("hashchange", () => {
    const hashMode = window.location.hash.replace(/^#/, "");
    if (MODES[hashMode] && hashMode !== state.mode) {
      if (state.phase === "playing" || state.phase === "countdown") {
        showView("home");
      }
      selectMode(hashMode, false);
    }
  });

  // ==================== PLAYLIST LOADING ====================
  async function loadPlaylistFromEndpoint(endpoint, labelPrefix, inputReset = false) {
    if (state.loadingTracksAbort) state.loadingTracksAbort.abort();
    const controller = new AbortController();
    state.loadingTracksAbort = controller;

    state.tracks = [];
    dom.startBtn.disabled = true;
    dom.startBtn.classList.remove("pulse-ready");
    dom.loadBtn.disabled = true;
    dom.loadBtn.textContent = "Yükleniyor…";
    setStatus("loading", `${labelPrefix} yükleniyor…`, true, 25);

    try {
      const res = await fetch(endpoint, { signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Liste yüklenemedi.");
      if (!Array.isArray(data.tracks) || data.tracks.length === 0) {
        throw new Error("Bu listede şarkı bulunamadı.");
      }

      state.playlistName = data.name || labelPrefix;
      state.playlistId = data.id || "";
      state.tracks = data.tracks.map(prepareTrack);
      if (inputReset) {
        dom.playlistInput.value = "";
        dom.clearUrlBtn.classList.add("hidden");
      }

      const skipped = Math.max(0, (data.total || state.tracks.length) - state.tracks.length);
      const suffix = skipped > 0 ? ` (${skipped} eşleşmedi)` : "";
      setStatus("ready", `${state.tracks.length} şarkı yüklendi — ${state.playlistName}${suffix}`, false, 100);
      updateStartButtonState();
      return true;
    } catch (err) {
      if (err.name === "AbortError") return false;
      setStatus("error", err.message || "Playlist yüklenirken hata oluştu.");
      state.lastLoadedUrl = "";
      updateStartButtonState();
      return false;
    } finally {
      if (state.loadingTracksAbort === controller) {
        dom.loadBtn.disabled = false;
        dom.loadBtn.textContent = "Yükle";
      }
    }
  }

  function loadSpotifyPlaylist(rawUrl) {
    const url = rawUrl.trim();
    if (!url) {
      setStatus("error", "Lütfen geçerli bir Spotify playlist linki gir.");
      return;
    }
    state.lastLoadedUrl = url;
    loadPlaylistFromEndpoint(apiUrl(`playlist?url=${encodeURIComponent(url)}`), "Playlist", false);
  }

  function loadDemoPlaylist() {
    state.lastLoadedUrl = "demo";
    return loadPlaylistFromEndpoint(apiUrl("demo"), "Örnek hit listesi", true);
  }

  function loadCuratedPlaylist() {
    state.lastLoadedUrl = "curated";
    return loadPlaylistFromEndpoint(apiUrl("curated"), "Söz & Emoji seçkisi", true);
  }

  // ==================== VISUALIZER ====================
  function startVisualizer() {
    stopVisualizer();
    if (!MODES[state.mode].usesAudio) return;

    const canvas = dom.visualizerCanvas;
    const ctx = canvas.getContext("2d");

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (rect.width > 0 && rect.height > 0) {
        const targetW = Math.round(rect.width * dpr);
        const targetH = Math.round(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
    }

    function draw() {
      if (state.phase !== "playing" || !MODES[state.mode].usesAudio) return;
      resize();
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barCount = 42;
      const gap = w * 0.008;
      const usableW = w * 0.86;
      const startX = (w - usableW) / 2;
      const barW = Math.max(3, (usableW - gap * (barCount - 1)) / barCount);
      const centerY = h / 2;

      const isPlayingNow = state.mode === "reverse" ? isReversePlaying : !audio.paused;
      let hasLiveEnergy = false;
      if (analyser && dataArray && isPlayingNow) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < dataArray.length; i++) {
          if (dataArray[i] > 4) {
            hasLiveEnergy = true;
            break;
          }
        }
      }

      vizFallbackPhase += isPlayingNow ? 0.085 : 0.02;

      const grad = ctx.createLinearGradient(startX, 0, startX + usableW, 0);
      grad.addColorStop(0, state.mode === "lofi" ? "#6366f1" : "#9333ea");
      grad.addColorStop(0.5, state.mode === "reverse" ? "#f472b6" : "#c084fc");
      grad.addColorStop(1, "#00e5ff");
      ctx.fillStyle = grad;

      for (let i = 0; i < barCount; i++) {
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const envelope = Math.pow(1 - distFromCenter * 0.72, 1.35);

        let level;
        if (hasLiveEnergy) {
          const bin = Math.min(dataArray.length - 1, Math.floor(distFromCenter * (dataArray.length * 0.65)));
          level = (dataArray[bin] / 255) * envelope;
        } else if (isPlayingNow) {
          const wave1 = Math.sin(vizFallbackPhase * 1.4 + i * 0.42);
          const wave2 = Math.cos(vizFallbackPhase * 0.9 - i * 0.25);
          level = (0.28 + 0.46 * Math.abs(wave1 * 0.65 + wave2 * 0.35)) * envelope;
        } else {
          level = 0.05 + 0.04 * Math.sin(vizFallbackPhase + i * 0.5);
        }

        const barH = Math.max(h * 0.045, level * h * 0.78);
        const x = startX + i * (barW + gap);
        const y = centerY - barH / 2;
        const r = Math.min(barW / 2, barH / 2);

        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, r);
        ctx.fill();
      }

      vizRaf = requestAnimationFrame(draw);
    }

    vizRaf = requestAnimationFrame(draw);
  }

  function stopVisualizer() {
    if (vizRaf) {
      cancelAnimationFrame(vizRaf);
      vizRaf = null;
    }
  }

  // ==================== STEM BADGE & LIVE TOGGLES ====================
  function updateModeStatusBadge(text, cls = "") {
    if (!text) {
      dom.modeStatusBadge.classList.add("hidden");
      dom.modeStatusBadge.textContent = "";
      dom.modeStatusBadge.className = "mode-status-badge hidden";
      return;
    }
    dom.modeStatusBadge.textContent = text;
    dom.modeStatusBadge.className = `mode-status-badge ${cls}`.trim();
    dom.modeStatusBadge.classList.remove("hidden");
  }

  function syncLiveModeBar() {
    const mode = state.mode;
    const showBar = ["speed_mod", "lofi", "stem", "reverse", "random_snippet", "speedrun"].includes(mode);
    dom.gameModeBar.classList.toggle("hidden", !showBar);

    dom.liveSpeedToggle.classList.toggle("hidden", mode !== "speed_mod");
    dom.liveLofiToggle.classList.toggle("hidden", mode !== "lofi");
    dom.liveStemToggle.classList.toggle("hidden", mode !== "stem");

    dom.liveSpeedButtons.forEach((b) =>
      b.classList.toggle("active", parseFloat(b.dataset.liveSpeed) === state.speedRate)
    );
    dom.liveLofiButtons.forEach((b) =>
      b.classList.toggle("active", b.dataset.liveLofi === state.lofiType)
    );
    dom.liveStemButtons.forEach((b) =>
      b.classList.toggle("active", b.dataset.liveStem === state.stemType)
    );

    if (mode === "speedrun") {
      const cfg = getSpeedrunConfig();
      const rate = getSpeedrunPlaybackRate();
      const isMax = rate >= cfg.maxRate;
      const cls = isMax ? "speedrun-max" : "speedrun-hot";
      updateModeStatusBadge(
        `${isMax ? "🔥 MAX" : "⚡"} ${cfg.label} • ${rate.toFixed(2)}x HIZ`,
        cls
      );
    } else if (mode === "reverse") {
      updateModeStatusBadge("⏪ Tersten çalınıyor — 5 saniyelik nakarat/orta kesit", "info");
    } else if (mode === "random_snippet") {
      updateModeStatusBadge("🎲 Şarkının %20–%80 arasından rastgele 5 saniye", "info");
    } else if (mode === "speed_mod" || mode === "lofi") {
      updateModeStatusBadge("");
    } else if (mode === "stem" && state.currentTrack) {
      const realUrl =
        state.stemType === "instrumental"
          ? state.currentTrack.instrumentalUrl
          : state.currentTrack.acapellaUrl;
      if (realUrl) {
        updateModeStatusBadge("✓ Gerçek ayrılmış ses aktif", "real-stem");
      } else {
        updateModeStatusBadge("⚠ Bu şarkıda sadece simülasyon aktif", "");
      }
    } else {
      updateModeStatusBadge("");
    }
  }

  // ==================== HEARDLE & SNIPPET PROGRESS BARS ====================
  function updateHeardleUi(currentPlaySec = 0) {
    const unlockedSec = HEARDLE_STEPS[state.heardleStepIndex] || HEARDLE_MAX_SEC;
    dom.heardleUnlocked.style.width = `${(unlockedSec / HEARDLE_MAX_SEC) * 100}%`;
    dom.heardlePlayhead.style.width = `${(Math.min(unlockedSec, currentPlaySec) / HEARDLE_MAX_SEC) * 100}%`;
    dom.heardleStepLabel.textContent = `Adım ${state.heardleStepIndex + 1}/${HEARDLE_STEPS.length} — ${unlockedSec} sn açık`;
  }

  function startHeardleProgressLoop() {
    if (state.progressRaf) cancelAnimationFrame(state.progressRaf);
    const loop = () => {
      if (state.phase !== "playing" || state.mode !== "heardle") return;
      const unlockedSec = HEARDLE_STEPS[state.heardleStepIndex] || HEARDLE_MAX_SEC;
      const played = Math.max(0, audio.currentTime - state.currentClipStart);
      updateHeardleUi(played);
      if (!audio.paused && played >= unlockedSec) {
        audio.pause();
        updateHeardleUi(unlockedSec);
        return;
      }
      state.progressRaf = requestAnimationFrame(loop);
    };
    state.progressRaf = requestAnimationFrame(loop);
  }

  function startSnippetProgressLoop(labelText) {
    if (state.progressRaf) cancelAnimationFrame(state.progressRaf);
    dom.snippetWindowLabel.textContent = labelText;

    const loop = () => {
      if (state.phase !== "playing") return;
      let played = 0;
      if (state.mode === "reverse") {
        played = isReversePlaying && audioCtx
          ? Math.max(0, audioCtx.currentTime - reverseStartCtxTime)
          : 0;
      } else {
        played = Math.max(0, audio.currentTime - state.currentClipStart);
      }
      const clamped = Math.min(SNIPPET_LEN_SEC, played);
      dom.snippetBarFill.style.width = `${(clamped / SNIPPET_LEN_SEC) * 100}%`;
      dom.snippetTimeLabel.textContent = `${clamped.toFixed(1)} / ${SNIPPET_LEN_SEC.toFixed(1)} sn`;
      if ((state.mode === "reverse" && !isReversePlaying) || (state.mode !== "reverse" && audio.paused)) {
        return;
      }
      state.progressRaf = requestAnimationFrame(loop);
    };
    state.progressRaf = requestAnimationFrame(loop);
  }

  // ==================== AUDIO PLAYBACK PER MODE ====================
  function playHtml5Track(track, seq) {
    const isStem = state.mode === "stem";
    const stemUrl = isStem
      ? state.stemType === "instrumental"
        ? track.instrumentalUrl
        : track.acapellaUrl
      : null;
    const usingRealStem = Boolean(stemUrl);
    const chosenUrl = stemUrl || track.previewUrl;

    if (!chosenUrl) {
      advanceToNextTrack(false);
      return;
    }

    configureAudioGraphForMode(usingRealStem);
    syncLiveModeBar();

    dom.audioLoader.classList.remove("hidden");
    dom.audioLoaderText.textContent = "";

    detachTrackListeners();
    audio.pause();
    const prefetched = !usingRealStem ? prefetchBlobUrls.get(chosenUrl) : null;
    audio.src = prefetched || resolvePlayableUrl(chosenUrl);
    audio.volume = state.sfxEnabled ? state.volume : 0;

    // Prefetch upcoming tracks in background so transitions feel instant
    prefetchUpcomingTracks(state.mode === "speedrun" ? 3 : 1);

    const handleLoaded = () => {
      detachTrackListeners();
      if (seq !== state.audioLoadSeq || state.currentTrack !== track || state.phase !== "playing") return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 6 ? audio.duration : 30;
      let startAt = 0;

      if (state.mode === "heardle") {
        startAt = 0;
        state.currentClipStart = 0;
        state.currentSnippetLen = HEARDLE_STEPS[state.heardleStepIndex];
        updateHeardleUi(0);
      } else if (state.mode === "random_snippet") {
        const minStart = dur * 0.2;
        const maxStart = Math.max(minStart, Math.min(dur * 0.8, dur - SNIPPET_LEN_SEC - 0.5));
        startAt = minStart + Math.random() * Math.max(0, maxStart - minStart);
        state.currentClipStart = startAt;
        state.currentSnippetLen = SNIPPET_LEN_SEC;
      } else if (state.mode === "speedrun") {
        // Leave enough clip duration at 3x so song doesn't loop immediately
        const minTail = Math.min(dur * 0.5, 12);
        const maxStart = Math.max(0, dur - minTail);
        startAt = Math.random() * maxStart;
        state.currentClipStart = startAt;
        state.currentSnippetLen = 0;
      } else {
        const maxStart = Math.max(0, dur - 6);
        startAt = Math.random() * maxStart;
        state.currentClipStart = startAt;
        state.currentSnippetLen = 0;
      }

      try {
        audio.currentTime = startAt;
      } catch {
        // ignore
      }

      // Re-apply AFTER audio.load() because HTML5 load() resets playbackRate to defaultPlaybackRate (1.0)
      applyPlaybackRate();
      audio
        .play()
        .then(() => {
          if (seq === state.audioLoadSeq && state.phase === "playing") {
            applyPlaybackRate();
          }
        })
        .catch(() => {});
      dom.audioLoader.classList.add("hidden");
      state.audioErrorCount = 0;

      if (state.mode === "heardle") {
        startHeardleProgressLoop();
      } else if (state.mode === "random_snippet") {
        if (state.snippetStopTimer) clearTimeout(state.snippetStopTimer);
        state.snippetStopTimer = setTimeout(() => {
          if (seq === state.audioLoadSeq && state.phase === "playing") {
            audio.pause();
            dom.snippetBarFill.style.width = "100%";
            dom.snippetTimeLabel.textContent = `${SNIPPET_LEN_SEC.toFixed(1)} / ${SNIPPET_LEN_SEC.toFixed(1)} sn`;
          }
        }, SNIPPET_LEN_SEC * 1000 + 80);
        startSnippetProgressLoop(
          `Rastgele 5 sn kesit (${Math.round((startAt / dur) * 100)}% noktasından)`
        );
      }
    };

    const handleError = () => {
      detachTrackListeners();
      if (seq !== state.audioLoadSeq || state.currentTrack !== track || state.phase !== "playing") return;
      dom.audioLoader.classList.add("hidden");
      state.audioErrorCount++;
      if (state.audioErrorCount <= 3) {
        advanceToNextTrack(false);
      } else {
        showToast("Ses önizlemesi yüklenemedi", "info");
      }
    };

    activeLoadedHandler = handleLoaded;
    activeErrorHandler = handleError;
    audio.addEventListener("loadedmetadata", handleLoaded, { once: true });
    audio.addEventListener("error", handleError, { once: true });
    audio.load();
    applyPlaybackRate();
  }

  async function playReverseTrack(track, seq) {
    stopReverseSource();
    audio.pause();
    const ctx = ensureAudioContext();
    if (!ctx || !track.previewUrl) {
      advanceToNextTrack(false);
      return;
    }
    clearFxGraph();
    syncLiveModeBar();

    if (state.reverseAbort) state.reverseAbort.abort();
    const controller = new AbortController();
    state.reverseAbort = controller;

    dom.audioLoader.classList.remove("hidden");
    dom.audioLoaderText.textContent = "Ses ters çevriliyor…";
    dom.snippetBarFill.style.width = "0%";
    dom.snippetTimeLabel.textContent = `0.0 / ${SNIPPET_LEN_SEC.toFixed(1)} sn`;

    try {
      const res = await fetch(resolvePlayableUrl(track.previewUrl), { signal: controller.signal });
      if (!res.ok) throw new Error("Audio download failed");
      const arrBuf = await res.arrayBuffer();
      if (seq !== state.audioLoadSeq || state.phase !== "playing") return;

      const decoded = await ctx.decodeAudioData(arrBuf);
      if (seq !== state.audioLoadSeq || state.phase !== "playing") return;

      // Reverse every channel in-place via Float32Array.prototype.reverse()
      for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
        decoded.getChannelData(ch).reverse();
      }
      reverseBuffer = decoded;

      // Pick a 5-second slice from the chorus/middle section (30%-55%)
      const totalDur = decoded.duration;
      reverseSliceLen = Math.min(SNIPPET_LEN_SEC, totalDur);
      const midMin = totalDur * 0.28;
      const midMax = Math.max(midMin, Math.min(totalDur * 0.58, totalDur - reverseSliceLen));
      reverseSliceStart = midMin + Math.random() * Math.max(0, midMax - midMin);

      dom.audioLoader.classList.add("hidden");
      dom.audioLoaderText.textContent = "";
      state.audioErrorCount = 0;
      triggerReverseSnippetPlayback();
    } catch (err) {
      if (err.name === "AbortError") return;
      dom.audioLoader.classList.add("hidden");
      dom.audioLoaderText.textContent = "";
      state.audioErrorCount++;
      if (state.audioErrorCount <= 3) {
        advanceToNextTrack(false);
      } else {
        showToast("Tersten oynatma için ses çözülemedi", "info");
      }
    }
  }

  function triggerReverseSnippetPlayback() {
    if (!reverseBuffer || !audioCtx || !analyser || state.phase !== "playing") return;
    stopReverseSource();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

    const src = audioCtx.createBufferSource();
    src.buffer = reverseBuffer;
    src.connect(analyser);
    activeBufferSource = src;
    isReversePlaying = true;
    reverseStartCtxTime = audioCtx.currentTime;

    src.onended = () => {
      if (activeBufferSource === src) {
        isReversePlaying = false;
        dom.snippetBarFill.style.width = "100%";
        dom.snippetTimeLabel.textContent = `${reverseSliceLen.toFixed(1)} / ${SNIPPET_LEN_SEC.toFixed(1)} sn`;
      }
    };

    src.start(0, reverseSliceStart, reverseSliceLen);
    startSnippetProgressLoop("⏪ Tersten 5 sn nakarat/orta kesit");
  }

  function replayCurrentClip() {
    if (!state.currentTrack || state.phase !== "playing" || !MODES[state.mode].usesAudio) return;

    if (state.mode === "reverse") {
      triggerReverseSnippetPlayback();
      return;
    }

    if (state.snippetStopTimer) {
      clearTimeout(state.snippetStopTimer);
      state.snippetStopTimer = null;
    }

    try {
      audio.currentTime = state.currentClipStart;
    } catch {
      // ignore
    }
    applyPlaybackRate();
    audio.play().catch(() => {});

    if (state.mode === "heardle") {
      startHeardleProgressLoop();
    } else if (state.mode === "random_snippet") {
      const seq = state.audioLoadSeq;
      state.snippetStopTimer = setTimeout(() => {
        if (seq === state.audioLoadSeq && state.phase === "playing") {
          audio.pause();
          dom.snippetBarFill.style.width = "100%";
        }
      }, SNIPPET_LEN_SEC * 1000 + 80);
      startSnippetProgressLoop("Rastgele 5 sn kesit");
    }
  }

  function rewindCurrentClip(seconds = 3) {
    if (!state.currentTrack || state.phase !== "playing" || !MODES[state.mode].allowRewind) return;
    try {
      audio.currentTime = Math.max(0, audio.currentTime - seconds);
    } catch {
      // ignore
    }
    applyPlaybackRate();
    audio.play().catch(() => {});
  }

  // Defensive playbackRate sync on every play event
  audio.addEventListener("play", () => {
    if (state.phase === "playing" && (state.mode === "speedrun" || state.mode === "speed_mod")) {
      applyPlaybackRate();
    }
  });

  // Loop preview smoothly in continuous audio modes
  audio.addEventListener("ended", () => {
    if (
      state.phase === "playing" &&
      state.currentTrack &&
      !["heardle", "random_snippet", "reverse"].includes(state.mode) &&
      MODES[state.mode].usesAudio
    ) {
      replayCurrentClip();
    }
  });

  // ==================== CATEGORY 3: LYRICS & EMOJI CLUES ====================
  function buildMaskedTitle(title, revealLevel) {
    const clean = stripAnnotations(title) || title;
    const chars = Array.from(clean);
    let letterIdx = 0;
    return chars
      .map((ch) => {
        if (/\s/.test(ch)) return "   ";
        if (!/[A-Za-zÇĞİÖŞÜçğıöşü0-9]/.test(ch)) return ch;
        const idx = letterIdx++;
        if (revealLevel === 1) return idx === 0 ? ch.toUpperCase() : "_";
        if (revealLevel === 2) return idx % 2 === 0 ? ch : "_";
        return idx % 3 !== 2 ? ch : "_";
      })
      .join(" ");
  }

  function renderHintBox() {
    if (!state.currentTrack || state.currentHintLevel <= 0) {
      dom.hintRevealBox.classList.add("hidden");
      dom.hintRevealBox.textContent = "";
      return;
    }
    const track = state.currentTrack;
    const artistFirst = track.artist.split(",")[0].trim();
    const parts = [];
    parts.push(`Şarkı: ${buildMaskedTitle(track.title, state.currentHintLevel)}`);
    if (state.currentHintLevel === 1) {
      parts.push(`Sanatçı baş harfi: ${artistFirst[0]?.toUpperCase() || "?"}…`);
    } else if (state.currentHintLevel >= 2) {
      parts.push(`Sanatçı: ${artistFirst}`);
    }
    dom.hintRevealBox.textContent = parts.join("  •  ");
    dom.hintRevealBox.classList.remove("hidden");
  }

  function revealNextHint() {
    if (!state.currentTrack || state.phase !== "playing") return;
    if (state.currentHintLevel < 3) {
      state.currentHintLevel++;
      renderHintBox();
    }
  }

  async function renderClueTrack(track, seq) {
    state.currentHintLevel = 0;
    renderHintBox();
    dom.lyricsCard.classList.toggle("hidden", state.mode !== "lyrics");
    dom.emojiCard.classList.toggle("hidden", state.mode !== "emoji");

    if (state.mode === "emoji") {
      dom.emojiClueText.textContent = track.emojiHint || "🎧 🎵 ✨";
      return;
    }

    // Lyrics mode
    if (track.lyricsHint) {
      dom.lyricsLoader.classList.add("hidden");
      dom.lyricsClueText.textContent = `“${track.lyricsHint}”`;
      return;
    }

    dom.lyricsClueText.textContent = "";
    dom.lyricsLoader.classList.remove("hidden");

    if (state.lyricsAbort) state.lyricsAbort.abort();
    const controller = new AbortController();
    state.lyricsAbort = controller;

    try {
      const res = await fetch(
        apiUrl(`lyrics?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`),
        { signal: controller.signal }
      );
      const data = await res.json().catch(() => ({}));
      if (seq !== state.audioLoadSeq || state.currentTrack !== track || state.phase !== "playing") return;

      dom.lyricsLoader.classList.add("hidden");
      if (data.lyricsHint) {
        track.lyricsHint = data.lyricsHint;
        dom.lyricsClueText.textContent = `“${data.lyricsHint}”`;
      } else {
        dom.lyricsClueText.textContent = "Bu şarkı için söz bulunamadı — ipucu açıldı:";
        state.currentHintLevel = 1;
        renderHintBox();
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      dom.lyricsLoader.classList.add("hidden");
      dom.lyricsClueText.textContent = "Söz yüklenemedi — ipucunu kullanabilirsin:";
      state.currentHintLevel = 1;
      renderHintBox();
    }
  }

  // ==================== ROUND LIFECYCLE ====================
  async function handleStartClick() {
    if (state.tracks.length === 0 && !MODES[state.mode].usesAudio) {
      const ok = await loadCuratedPlaylist();
      if (!ok) return;
    }
    startCountdown();
  }

  function startCountdown() {
    const modeCfg = MODES[state.mode];
    const validTracks = modeCfg.usesAudio
      ? state.tracks.filter((t) => Boolean(t.previewUrl))
      : state.tracks;

    if (validTracks.length === 0) {
      setStatus("error", "Bu mod için çalınabilir şarkı bulunamadı.");
      return;
    }

    cleanupAudioAndTimers();
    if (modeCfg.usesAudio) ensureAudioContext();

    dom.countdownModeTag.textContent = modeCfg.label;
    showView("countdown");

    let count = 3;
    const renderCount = (val) => {
      dom.countdownNumber.textContent = String(val);
      dom.countdownNumber.classList.remove("pop");
      void dom.countdownNumber.offsetWidth;
      dom.countdownNumber.classList.add("pop");
    };

    renderCount(count);
    playSfx("tick");

    const stepMs = state.mode === "speedrun" ? 380 : 620;
    state.countdownTimer = setInterval(() => {
      count--;
      if (count > 0) {
        renderCount(count);
        playSfx("tick");
      } else {
        clearInterval(state.countdownTimer);
        state.countdownTimer = null;
        playSfx("go");
        beginRound();
      }
    }, stepMs);
  }

  function configureGameStageForMode() {
    const modeCfg = MODES[state.mode];
    const isAudio = modeCfg.usesAudio;
    const isHeardle = state.mode === "heardle";
    const isSnippet = state.mode === "random_snippet" || state.mode === "reverse";
    const isClue = !isAudio;

    dom.activeModePill.textContent = modeCfg.name;
    dom.hudLeftLabel.textContent = modeCfg.timed ? "SÜRE" : "TUR";

    // Stage visibility
    dom.visualizerShell.classList.toggle("hidden", !isAudio);
    dom.heardleBarWrap.classList.toggle("hidden", !isHeardle);
    dom.snippetBarWrap.classList.toggle("hidden", !isSnippet);
    dom.clueStage.classList.toggle("hidden", !isClue);

    // Action button visibility
    dom.replayBtn.classList.toggle("hidden", !isAudio);
    dom.rewindBtn.classList.toggle("hidden", !modeCfg.allowRewind);
    dom.hintBtn.classList.toggle("hidden", !isClue);
    dom.skipBtnLabel.textContent = isHeardle ? "+Süre / Pas Geç" : "Geç / Yeni Şarkı";
    dom.replayBtnLabel.textContent = isSnippet ? "Kesiti Tekrarla" : "Tekrar";

    syncLiveModeBar();
  }

  function beginRound() {
    const modeCfg = MODES[state.mode];
    const eligible = modeCfg.usesAudio
      ? state.tracks.filter((t) => Boolean(t.previewUrl))
      : state.tracks.slice();

    const shuffled = shuffle(eligible);
    state.pool =
      state.mode === "speedrun"
        ? shuffled
        : shuffled.slice(0, Math.min(state.totalRounds, shuffled.length));
    state.totalInRound = state.pool.length;
    state.askedCount = 0;
    state.currentTrack = null;
    state.points = 0;
    state.correctCount = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.bestCombo = 1;
    state.attempts = 0;
    state.solveTimes = [];
    state.history = [];
    state.audioErrorCount = 0;
    state.heardleStepIndex = 0;
    state.currentWrongCount = 0;
    state.currentHintLevel = 0;

    dom.hudScore.textContent = "0";
    dom.hudCorrectSub.textContent = "0 doğru";
    dom.hudTimer.className = "hud-value hud-timer";
    dom.topProgressFill.style.width = "100%";
    dom.topProgressFill.className = "top-progress-fill";
    dom.streakPill.classList.add("hidden");
    dom.lastReveal.classList.add("hidden");
    clearGuessInput();

    showView("game");
    configureGameStageForMode();

    if (modeCfg.usesAudio) startVisualizer();

    if (modeCfg.timed) {
      const startSec = state.mode === "speedrun" ? SPEEDRUN_START_SEC : state.duration;
      state.timerTotalSec = startSec;
      state.endTime = performance.now() + startSec * 1000;
      dom.hudTimer.textContent = formatTimer(startSec);

      const tickTimer = () => {
        if (state.phase !== "playing") return;
        const remainingMs = state.endTime - performance.now();
        const remainingSec = Math.max(0, remainingMs / 1000);
        const pct = Math.max(0, Math.min(100, (remainingSec / state.timerTotalSec) * 100));

        dom.hudTimer.textContent = formatTimer(remainingSec);
        dom.topProgressFill.style.width = `${pct}%`;

        const warn = remainingSec <= 10 && remainingSec > 5;
        const danger = remainingSec <= 5;
        dom.hudTimer.classList.toggle("warning", warn);
        dom.hudTimer.classList.toggle("danger", danger);
        dom.topProgressFill.classList.toggle("warning", warn);
        dom.topProgressFill.classList.toggle("danger", danger);

        if (remainingMs <= 0) {
          finishRound("timeout");
          return;
        }
        state.timerRaf = requestAnimationFrame(tickTimer);
      };
      state.timerRaf = requestAnimationFrame(tickTimer);
    }

    advanceToNextTrack(true);
    dom.guessInput.focus();
  }

  function updateHudCounters() {
    const remaining = state.pool.length + (state.currentTrack ? 1 : 0);
    if (state.mode === "speedrun") {
      dom.remainingLabel.textContent = `${remaining} şarkı kaldı`;
    } else if (MODES[state.mode].timed) {
      dom.remainingLabel.textContent = `Tur ${state.askedCount} / ${state.totalInRound}`;
    } else {
      dom.hudTimer.textContent = `${state.askedCount} / ${state.totalInRound}`;
      dom.remainingLabel.textContent = `Tur ${state.askedCount} / ${state.totalInRound}`;
    }
    dom.hudScore.textContent = String(state.points);
    dom.hudCorrectSub.textContent = `${state.correctCount} doğru`;

    const mult = comboMultiplierForStreak(state.streak);
    if (state.streak >= 2) {
      dom.streakCount.textContent = `${state.streak}x • x${mult}`;
      dom.streakPill.classList.remove("hidden");
    } else {
      dom.streakPill.classList.add("hidden");
    }
  }

  function advanceToNextTrack(initial = false) {
    clearGuessInput();
    if (state.snippetStopTimer) {
      clearTimeout(state.snippetStopTimer);
      state.snippetStopTimer = null;
    }
    if (state.progressRaf) {
      cancelAnimationFrame(state.progressRaf);
      state.progressRaf = null;
    }
    stopReverseSource();

    if (state.pool.length === 0) {
      if (!initial) finishRound("completed");
      return;
    }

    const next = state.pool.pop();
    state.currentTrack = next;
    state.askedCount++;
    state.currentTrackAskedAt = performance.now();
    state.heardleStepIndex = 0;
    state.currentWrongCount = 0;
    state.currentHintLevel = 0;

    if (state.mode === "heardle") {
      dom.skipBtnLabel.textContent = "+Süre Aç";
      updateHeardleUi(0);
    }

    updateHudCounters();

    const seq = ++state.audioLoadSeq;
    if (!MODES[state.mode].usesAudio) {
      renderClueTrack(next, seq);
    } else if (state.mode === "reverse") {
      playReverseTrack(next, seq);
    } else {
      playHtml5Track(next, seq);
    }
  }

  function showLastReveal(track, isCorrect = true, pointsEarned = 0) {
    dom.lastRevealBadge.textContent = isCorrect ? "✓" : "→";
    dom.lastRevealText.textContent = isCorrect
      ? `${track.title} — ${track.artist} (+${pointsEarned}p)`
      : `${track.title} — ${track.artist}`;
    dom.lastReveal.classList.remove("hidden");
    if (state.lastRevealTimeout) clearTimeout(state.lastRevealTimeout);
    state.lastRevealTimeout = setTimeout(() => {
      dom.lastReveal.classList.add("hidden");
    }, 2400);
  }

  function handleCorrectGuess(track) {
    const elapsedSec = (performance.now() - state.currentTrackAskedAt) / 1000;
    state.correctCount++;
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const mult = comboMultiplierForStreak(state.streak);
    state.bestCombo = Math.max(state.bestCombo, mult);
    state.attempts++;
    state.solveTimes.push(elapsedSec);

    const earned = calculatePoints(elapsedSec, state.currentHintLevel, state.heardleStepIndex, state.streak);
    state.points += earned;
    state.history.push({ track, status: "correct", elapsed: elapsedSec, pointsEarned: earned });

    if (state.mode === "speedrun") {
      state.endTime += SPEEDRUN_BONUS_SEC * 1000;
      state.timerTotalSec = Math.max(state.timerTotalSec, (state.endTime - performance.now()) / 1000);
      const nextRate = getSpeedrunPlaybackRate();
      showToast(`+${SPEEDRUN_BONUS_SEC} sn • ${nextRate.toFixed(2)}x ⚡`, "bonus");
      playSfx("bonus");
    }

    dom.hudScore.classList.remove("bump");
    void dom.hudScore.offsetWidth;
    dom.hudScore.classList.add("bump");

    if (state.streak === 3 || state.streak === 5 || (state.streak > 5 && state.streak % 5 === 0)) {
      showToast(`🔥 ${state.streak}x Seri! (x${mult})`, "streak");
    }

    dom.guessBox.classList.remove("state-wrong");
    dom.guessBox.classList.add("state-correct");
    setTimeout(() => dom.guessBox.classList.remove("state-correct"), 320);

    triggerFlash("correct");
    playSfx("correct");
    showLastReveal(track, true, earned);

    advanceToNextTrack(false);
    dom.guessInput.focus();
  }

  function unlockNextHeardleStepOrSkip() {
    if (state.heardleStepIndex < HEARDLE_STEPS.length - 1) {
      state.heardleStepIndex++;
      const nextSec = HEARDLE_STEPS[state.heardleStepIndex];
      dom.skipBtnLabel.textContent =
        state.heardleStepIndex === HEARDLE_STEPS.length - 1 ? "Geç / Yeni Şarkı" : "+Süre Aç";
      updateHeardleUi(0);
      showToast(`+${nextSec} sn açıldı`, "info");
      replayCurrentClip();
      return true;
    }
    return false;
  }

  function handleWrongGuess() {
    state.attempts++;
    state.currentWrongCount++;

    dom.guessBox.classList.remove("state-correct", "state-wrong");
    void dom.guessBox.offsetWidth;
    dom.guessBox.classList.add("state-wrong");
    setTimeout(() => dom.guessBox.classList.remove("state-wrong"), 380);

    triggerFlash("wrong");
    playSfx("wrong");

    if (state.mode === "heardle") {
      if (!unlockNextHeardleStepOrSkip()) {
        // Failed on final 15s step
        const track = state.currentTrack;
        state.history.push({ track, status: "skipped", elapsed: null, pointsEarned: 0 });
        state.streak = 0;
        showLastReveal(track, false);
        advanceToNextTrack(false);
        dom.guessInput.focus();
        return;
      }
    } else if (state.mode === "lyrics" || state.mode === "emoji") {
      revealNextHint();
    }

    dom.guessInput.select();
  }

  function skipCurrentTrack() {
    if (state.phase !== "playing" || !state.currentTrack) return;

    if (state.mode === "heardle" && state.heardleStepIndex < HEARDLE_STEPS.length - 1) {
      playSfx("skip");
      unlockNextHeardleStepOrSkip();
      dom.guessInput.focus();
      return;
    }

    const track = state.currentTrack;
    state.history.push({ track, status: "skipped", elapsed: null, pointsEarned: 0 });
    state.streak = 0;
    showLastReveal(track, false);
    playSfx("skip");
    advanceToNextTrack(false);
    dom.guessInput.focus();
  }

  function submitGuess(forcedTrack = null) {
    if (state.phase !== "playing" || !state.currentTrack) return;

    if (forcedTrack) {
      if (forcedTrack.id === state.currentTrack.id || isGuessCorrect(state.currentTrack, forcedTrack.title)) {
        handleCorrectGuess(state.currentTrack);
      } else {
        handleWrongGuess();
      }
      return;
    }

    const raw = dom.guessInput.value.trim();
    if (!raw) return;

    if (state.acSelectedIndex >= 0 && state.acMatches[state.acSelectedIndex]) {
      submitGuess(state.acMatches[state.acSelectedIndex]);
      return;
    }

    if (isGuessCorrect(state.currentTrack, raw)) {
      handleCorrectGuess(state.currentTrack);
    } else {
      handleWrongGuess();
    }
  }

  function finishRound(reason = "timeout") {
    const endingTrack = state.currentTrack;
    cleanupAudioAndTimers();
    closeAutocomplete();

    if (reason === "timeout" && endingTrack) {
      state.history.push({ track: endingTrack, status: "timeout", elapsed: null, pointsEarned: 0 });
    }
    state.currentTrack = null;

    dom.resultsTag.textContent =
      reason === "completed"
        ? state.mode === "speedrun"
          ? "TÜM LİSTE BİTTİ!"
          : "TÜM TURLAR BİTTİ!"
        : "OYUN BİTTİ";
    dom.resultsTag.classList.toggle("completed", reason === "completed");
    dom.resultsModeBadge.textContent = MODES[state.mode].label;
    dom.resultsScore.textContent = String(state.points);
    dom.resultsScoreLabel.textContent = `Toplam Puan (${state.correctCount} Doğru)`;
    dom.resultsPlaylistName.textContent = state.playlistName;

    const accuracy = state.attempts > 0 ? Math.round((state.correctCount / state.attempts) * 100) : 0;
    dom.statCorrectCount.textContent = String(state.correctCount);
    dom.statAccuracy.textContent = `${accuracy}%`;
    dom.statBestCombo.textContent = `x${state.bestCombo}`;
    dom.statBestStreak.textContent = String(state.bestStreak);

    renderSummaryList();
    showView("results");
  }

  // ==================== RESULTS SUMMARY LIST ====================
  function stopSummaryAudio() {
    summaryAudio.pause();
    state.activeSummaryTrackId = null;
    document.querySelectorAll(".summary-play-btn.playing").forEach((btn) => {
      btn.classList.remove("playing");
      btn.innerHTML = playIconSvg();
    });
  }

  function playIconSvg() {
    return `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>`;
  }

  function pauseIconSvg() {
    return `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
  }

  summaryAudio.addEventListener("ended", stopSummaryAudio);

  function renderSummaryList() {
    dom.summaryList.innerHTML = "";
    dom.summaryCount.textContent = String(state.history.length);

    if (state.history.length === 0) {
      const li = document.createElement("li");
      li.className = "summary-item skipped";
      li.style.gridTemplateColumns = "1fr";
      li.innerHTML = `<div class="summary-meta"><span class="summary-artist" style="text-align:center;">Bu turda henüz şarkı oynanmadı.</span></div>`;
      dom.summaryList.appendChild(li);
      return;
    }

    const badgeMap = {
      correct: "Bilindi",
      skipped: "Pas",
      timeout: "Bitti",
    };

    state.history.forEach((entry) => {
      const { track, status, pointsEarned } = entry;
      const hasAudio = Boolean(track.previewUrl);
      const li = document.createElement("li");
      li.className = `summary-item ${status}${hasAudio ? " has-audio" : ""}`;

      const cover = document.createElement("img");
      cover.className = "summary-cover";
      cover.src = track.cover || "";
      cover.alt = track.title;
      cover.loading = "lazy";
      if (!track.cover) cover.style.visibility = "hidden";

      const meta = document.createElement("div");
      meta.className = "summary-meta";
      const titleEl = document.createElement("span");
      titleEl.className = "summary-title";
      titleEl.textContent = track.title;
      const artistEl = document.createElement("span");
      artistEl.className = "summary-artist";
      artistEl.textContent = track.artist;
      meta.append(titleEl, artistEl);

      const badgeGroup = document.createElement("div");
      badgeGroup.className = "summary-badge-group";
      const badge = document.createElement("span");
      badge.className = "summary-badge";
      badge.textContent =
        status === "correct" && entry.elapsed != null
          ? `${badgeMap.correct} • ${entry.elapsed.toFixed(1)}s`
          : badgeMap[status];
      badgeGroup.appendChild(badge);
      if (pointsEarned > 0) {
        const pts = document.createElement("span");
        pts.className = "summary-points";
        pts.textContent = `+${pointsEarned}p`;
        badgeGroup.appendChild(pts);
      }

      li.append(cover, meta, badgeGroup);

      if (hasAudio) {
        const playBtn = document.createElement("button");
        playBtn.type = "button";
        playBtn.className = "summary-play-btn has-audio";
        playBtn.title = "Önizlemeyi dinle";
        playBtn.setAttribute("aria-label", `${track.title} önizlemesini dinle`);
        playBtn.innerHTML = playIconSvg();
        playBtn.addEventListener("click", () => {
          if (state.activeSummaryTrackId === track.id && !summaryAudio.paused) {
            stopSummaryAudio();
            return;
          }
          stopSummaryAudio();
          state.activeSummaryTrackId = track.id;
          playBtn.classList.add("playing");
          playBtn.innerHTML = pauseIconSvg();
          summaryAudio.src = resolvePlayableUrl(track.previewUrl);
          summaryAudio.volume = state.sfxEnabled ? state.volume : 0;
          summaryAudio.play().catch(stopSummaryAudio);
        });
        li.appendChild(playBtn);
      }

      dom.summaryList.appendChild(li);
    });
  }

  // ==================== AUTOCOMPLETE ====================
  function clearGuessInput() {
    dom.guessInput.value = "";
    closeAutocomplete();
  }

  function closeAutocomplete() {
    state.acMatches = [];
    state.acSelectedIndex = -1;
    dom.autocompleteList.innerHTML = "";
    dom.autocompleteList.classList.add("hidden");
    dom.guessInput.setAttribute("aria-expanded", "false");
  }

  function renderAutocomplete(query) {
    const trimmed = query.trim();
    if (!trimmed) {
      closeAutocomplete();
      return;
    }

    const scored = [];
    for (const track of state.tracks) {
      const s = scoreMatch(track, trimmed);
      if (s > 0) scored.push({ track, score: s });
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 7).map((item) => item.track);

    if (top.length === 0) {
      closeAutocomplete();
      return;
    }

    state.acMatches = top;
    state.acSelectedIndex = 0;
    dom.autocompleteList.innerHTML = "";

    top.forEach((track, idx) => {
      const li = document.createElement("li");
      li.className = `autocomplete-item${idx === 0 ? " selected" : ""}`;
      li.setAttribute("role", "option");

      const t = document.createElement("span");
      t.className = "ac-title";
      t.textContent = track.title;

      const a = document.createElement("span");
      a.className = "ac-artist";
      a.textContent = track.artist;

      li.append(t, a);
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        submitGuess(track);
      });
      dom.autocompleteList.appendChild(li);
    });

    dom.autocompleteList.classList.remove("hidden");
    dom.guessInput.setAttribute("aria-expanded", "true");
  }

  function highlightAutocomplete(index) {
    const items = dom.autocompleteList.querySelectorAll(".autocomplete-item");
    items.forEach((el, i) => {
      el.classList.toggle("selected", i === index);
      if (i === index) el.scrollIntoView({ block: "nearest" });
    });
  }

  // ==================== EVENT LISTENERS ====================
  dom.volumeToggle.addEventListener("click", () => {
    state.sfxEnabled = !state.sfxEnabled;
    dom.iconSoundOn.classList.toggle("hidden", !state.sfxEnabled);
    dom.iconSoundOff.classList.toggle("hidden", state.sfxEnabled);
    updateMasterVolume();
  });

  dom.musicVolume.addEventListener("input", () => {
    state.volume = parseFloat(dom.musicVolume.value);
    state.sfxEnabled = state.volume > 0;
    dom.iconSoundOn.classList.toggle("hidden", !state.sfxEnabled);
    dom.iconSoundOff.classList.toggle("hidden", state.sfxEnabled);
    updateMasterVolume();
  });

  // Mode cards & pre-game toggles
  dom.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectMode(btn.dataset.mode, true));
  });

  dom.durationButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.duration = parseInt(btn.dataset.duration, 10) || 60;
      dom.durationButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  dom.roundButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.totalRounds = parseInt(btn.dataset.rounds, 10) || 10;
      dom.roundButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  dom.speedPreButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.speedRate = parseFloat(btn.dataset.speedRate);
      dom.speedPreButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  dom.lofiPreButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lofiType = btn.dataset.lofiType;
      dom.lofiPreButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  dom.stemPreButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.stemType = btn.dataset.stemType;
      dom.stemPreButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  dom.speedrunPreButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.speedrunLevel = btn.dataset.speedrunLevel;
      dom.speedrunPreButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
    });
  });

  // Live in-game toggles (instant switch mid-track!)
  dom.liveSpeedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.speedRate = parseFloat(btn.dataset.liveSpeed);
      applyPlaybackRate();
      syncLiveModeBar();
      dom.guessInput.focus();
    });
  });

  dom.liveLofiButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lofiType = btn.dataset.liveLofi;
      configureAudioGraphForMode(false);
      syncLiveModeBar();
      dom.guessInput.focus();
    });
  });

  dom.liveStemButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.stemType = btn.dataset.liveStem;
      if (state.phase === "playing" && state.currentTrack) {
        const seq = ++state.audioLoadSeq;
        playHtml5Track(state.currentTrack, seq);
      } else {
        syncLiveModeBar();
      }
      dom.guessInput.focus();
    });
  });

  // Playlist input
  let autoLoadTimeout = null;
  dom.playlistInput.addEventListener("input", () => {
    const val = dom.playlistInput.value;
    dom.clearUrlBtn.classList.toggle("hidden", !val);
    if (!val.trim()) {
      setStatus("", "");
      state.tracks = [];
      state.lastLoadedUrl = "";
      updateStartButtonState();
      return;
    }
    if (looksLikeSpotifyInput(val) && val.trim() !== state.lastLoadedUrl) {
      clearTimeout(autoLoadTimeout);
      autoLoadTimeout = setTimeout(() => {
        if (dom.playlistInput.value.trim() === val.trim()) {
          loadSpotifyPlaylist(val);
        }
      }, 320);
    }
  });

  dom.playlistInput.addEventListener("paste", () => {
    setTimeout(() => {
      const val = dom.playlistInput.value.trim();
      dom.clearUrlBtn.classList.toggle("hidden", !val);
      if (looksLikeSpotifyInput(val) && val !== state.lastLoadedUrl) {
        clearTimeout(autoLoadTimeout);
        loadSpotifyPlaylist(val);
      }
    }, 60);
  });

  dom.playlistInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (state.tracks.length > 0 && dom.playlistInput.value.trim() === state.lastLoadedUrl) {
        handleStartClick();
      } else {
        loadSpotifyPlaylist(dom.playlistInput.value);
      }
    }
  });

  dom.clearUrlBtn.addEventListener("click", () => {
    dom.playlistInput.value = "";
    dom.clearUrlBtn.classList.add("hidden");
    setStatus("", "");
    state.tracks = [];
    state.lastLoadedUrl = "";
    updateStartButtonState();
    dom.playlistInput.focus();
  });

  dom.loadBtn.addEventListener("click", () => loadSpotifyPlaylist(dom.playlistInput.value));
  dom.demoBtn.addEventListener("click", loadDemoPlaylist);
  dom.curatedBtn.addEventListener("click", loadCuratedPlaylist);
  dom.startBtn.addEventListener("click", handleStartClick);

  // Guess input & shortcuts
  dom.guessInput.addEventListener("input", () => renderAutocomplete(dom.guessInput.value));

  dom.guessInput.addEventListener("keydown", (e) => {
    if (state.phase !== "playing") return;

    if (e.key === "ArrowDown" && state.acMatches.length > 0) {
      e.preventDefault();
      state.acSelectedIndex = (state.acSelectedIndex + 1) % state.acMatches.length;
      highlightAutocomplete(state.acSelectedIndex);
      return;
    }

    if (e.key === "ArrowUp" && state.acMatches.length > 0) {
      e.preventDefault();
      state.acSelectedIndex = (state.acSelectedIndex - 1 + state.acMatches.length) % state.acMatches.length;
      highlightAutocomplete(state.acSelectedIndex);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      submitGuess();
      return;
    }

    if (e.key === "Tab" || e.key === "Escape") {
      e.preventDefault();
      skipCurrentTrack();
      return;
    }

    if (e.key === "ArrowRight" && !dom.guessInput.value) {
      e.preventDefault();
      skipCurrentTrack();
      return;
    }

    if (e.key === "ArrowLeft" && !dom.guessInput.value && MODES[state.mode].allowRewind) {
      e.preventDefault();
      rewindCurrentClip(3);
      return;
    }

    if (e.code === "Space" && (e.ctrlKey || !dom.guessInput.value) && MODES[state.mode].usesAudio) {
      e.preventDefault();
      replayCurrentClip();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (state.phase !== "playing") return;
    if (document.activeElement === dom.guessInput) return;

    if (e.key === "Tab" || e.key === "Escape" || e.key === "ArrowRight") {
      e.preventDefault();
      skipCurrentTrack();
    } else if ((e.code === "Space" || e.key === "r" || e.key === "R") && MODES[state.mode].usesAudio) {
      e.preventDefault();
      replayCurrentClip();
    } else if (e.key === "ArrowLeft" && MODES[state.mode].allowRewind) {
      e.preventDefault();
      rewindCurrentClip(3);
    }
  });

  dom.submitGuessBtn.addEventListener("click", () => submitGuess());
  dom.replayBtn.addEventListener("click", () => {
    replayCurrentClip();
    dom.guessInput.focus();
  });
  dom.audioPlayStateBtn.addEventListener("click", () => {
    replayCurrentClip();
    dom.guessInput.focus();
  });
  dom.rewindBtn.addEventListener("click", () => {
    rewindCurrentClip(3);
    dom.guessInput.focus();
  });
  dom.hintBtn.addEventListener("click", () => {
    revealNextHint();
    dom.guessInput.focus();
  });
  dom.skipBtn.addEventListener("click", skipCurrentTrack);
  dom.changeModeBtn.addEventListener("click", () => {
    cleanupAudioAndTimers();
    showView("home");
    updateStartButtonState();
  });
  dom.quitBtn.addEventListener("click", () => finishRound("timeout"));

  // Results buttons
  dom.replayRoundBtn.addEventListener("click", startCountdown);
  dom.newPlaylistBtn.addEventListener("click", () => {
    cleanupAudioAndTimers();
    showView("home");
    updateStartButtonState();
  });

  // Init from URL hash if present
  const initialHash = window.location.hash.replace(/^#/, "");
  selectMode(MODES[initialHash] ? initialHash : "classic", false);
})();
