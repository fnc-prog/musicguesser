/* =====================================================
   PerverGuess — Time-Attack Music Guessing Game Engine
   ===================================================== */

(() => {
  "use strict";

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

    // Home
    playlistForm: $("playlistForm"),
    urlField: $("urlField"),
    playlistInput: $("playlistInput"),
    clearUrlBtn: $("clearUrlBtn"),
    loadBtn: $("loadBtn"),
    playlistStatus: $("playlistStatus"),
    statusText: $("statusText"),
    loadProgressWrap: $("loadProgressWrap"),
    loadProgressFill: $("loadProgressFill"),
    demoRow: $("demoRow"),
    demoBtn: $("demoBtn"),
    durationButtons: Array.from(document.querySelectorAll(".duration-option")),
    startBtn: $("startBtn"),

    // Countdown
    countdownNumber: $("countdownNumber"),

    // Game
    hudTimer: $("hudTimer"),
    hudScore: $("hudScore"),
    streakPill: $("streakPill"),
    streakCount: $("streakCount"),
    remainingLabel: $("remainingLabel"),
    lastReveal: $("lastReveal"),
    lastRevealText: $("lastRevealText"),
    visualizerCanvas: $("visualizerCanvas"),
    audioPlayStateBtn: $("audioPlayStateBtn"),
    audioLoader: $("audioLoader"),
    guessBox: $("guessBox"),
    guessInput: $("guessInput"),
    submitGuessBtn: $("submitGuessBtn"),
    autocompleteList: $("autocompleteList"),
    replayBtn: $("replayBtn"),
    rewindBtn: $("rewindBtn"),
    skipBtn: $("skipBtn"),
    quitBtn: $("quitBtn"),

    // Results
    resultsTag: $("resultsTag"),
    resultsScore: $("resultsScore"),
    resultsPlaylistName: $("resultsPlaylistName"),
    statAccuracy: $("statAccuracy"),
    statBestStreak: $("statBestStreak"),
    statAvgTime: $("statAvgTime"),
    replayRoundBtn: $("replayRoundBtn"),
    newPlaylistBtn: $("newPlaylistBtn"),
    summaryCount: $("summaryCount"),
    summaryList: $("summaryList"),
  };

  // ==================== STATE ====================
  const state = {
    playlistName: "",
    playlistId: "",
    tracks: [],            // Playable tracks with previewUrl
    duration: 60,          // 30 or 60
    sfxEnabled: true,
    volume: 0.8,

    // Round state
    phase: "home",         // home | countdown | playing | results
    pool: [],              // Shuffled unasked tracks
    currentTrack: null,
    currentClipStart: 0,
    currentTrackAskedAt: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    attempts: 0,
    solveTimes: [],
    history: [],           // { track, status: 'correct' | 'skipped' | 'timeout', elapsed }
    endTime: 0,
    timerRaf: null,
    countdownTimer: null,
    lastRevealTimeout: null,
    loadingTracksAbort: null,
    acMatches: [],
    acSelectedIndex: -1,
    activeSummaryTrackId: null,
    audioErrorCount: 0,
    lastLoadedUrl: "",
  };

  // ==================== AUDIO ELEMENTS & ANALYSER ====================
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
  let vizRaf = null;
  let vizFallbackPhase = 0;

  // Build relative API URL so both "/" and "/musicguesser/" work cleanly
  function apiUrl(path) {
    return `api/${path.replace(/^\/+/, "")}`;
  }

  function proxyAudioUrl(rawUrl) {
    return apiUrl(`audio?url=${encodeURIComponent(rawUrl)}`);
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
    if (!mediaSourceNode && audioCtx) {
      try {
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.82;
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        mediaSourceNode = audioCtx.createMediaElementSource(audio);
        mediaSourceNode.connect(analyser);
        analyser.connect(audioCtx.destination);
      } catch {
        analyser = null;
      }
    }
    return audioCtx;
  }

  // Synthesized SFX (no external audio assets needed)
  function playSfx(type) {
    if (!state.sfxEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (type === "correct") {
      const freqs = [523.25, 659.25, 783.99];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.055 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.26);
      });
    } else if (type === "wrong") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (type === "skip") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "tick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === "go") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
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

  // Strip common suffix annotations like (feat. X), [Remix], - Remastered 2009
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
      normTitle: normalizeText(raw.title),
      normCleanTitle: normalizeText(cleanTitle),
      normArtist: normalizeText(raw.artist),
      normCombined: normalizeText(`${raw.title} ${raw.artist}`),
    };
  }

  // Fuzzy subsequence / token score for autocomplete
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
      const allInCombined = tokens.every((t) => track.normCombined.includes(t));
      if (allInCombined) return 540;
      const allInTitle = tokens.every((t) => track.normTitle.includes(t));
      if (allInTitle) return 700;
    }

    // Light subsequence match for minor typos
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

    // Small typo forgiveness on longer titles
    const target = track.normCleanTitle;
    if (target.length >= 6 && Math.abs(target.length - q.length) <= 1) {
      if (levenshtein(target, q) <= 1) return true;
    }

    return false;
  }

  // ==================== UI HELPERS ====================
  function showView(name) {
    state.phase = name === "game" ? "playing" : name;
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle("view-active", key === name);
    });
    dom.topProgress.classList.toggle("visible", name === "game");
    if (name !== "results") {
      stopSummaryAudio();
    }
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
    void dom.screenFlash.offsetWidth; // reflow
    dom.screenFlash.classList.add(kind === "correct" ? "flash-correct" : "flash-wrong");
  }

  function showToast(text, kind = "streak") {
    const el = document.createElement("div");
    el.className = `toast ${kind === "streak" ? "toast-streak" : "toast-info"}`;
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

  // ==================== PLAYLIST LOADING ====================
  async function loadSpotifyPlaylist(rawUrl) {
    const url = rawUrl.trim();
    if (!url) {
      setStatus("error", "Lütfen geçerli bir Spotify playlist linki gir.");
      return;
    }

    if (state.loadingTracksAbort) {
      state.loadingTracksAbort.abort();
    }
    const controller = new AbortController();
    state.loadingTracksAbort = controller;

    state.tracks = [];
    state.lastLoadedUrl = url;
    dom.startBtn.disabled = true;
    dom.startBtn.classList.remove("pulse-ready");
    dom.loadBtn.disabled = true;
    dom.loadBtn.textContent = "Yükleniyor…";
    setStatus("loading", "Playlist bilgileri alınıyor…", true, 12);

    try {
      const res = await fetch(apiUrl(`playlist?url=${encodeURIComponent(url)}`), {
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Playlist yüklenemedi.");
      }

      if (!Array.isArray(data.tracks) || data.tracks.length === 0) {
        throw new Error("Bu playlistte çalınabilir şarkı bulunamadı.");
      }

      state.playlistName = data.name || "Spotify Playlist";
      state.playlistId = data.id || "";
      state.tracks = data.tracks.map(prepareTrack);

      const skippedCount = Math.max(0, (data.total || state.tracks.length) - state.tracks.length);
      const suffix = skippedCount > 0 ? ` (${skippedCount} eşleşmedi)` : "";
      setStatus("ready", `${state.tracks.length} şarkı yüklendi — ${state.playlistName}${suffix}`, false, 100);

      dom.startBtn.disabled = false;
      dom.startBtn.classList.add("pulse-ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setStatus("error", err.message || "Playlist yüklenirken bir hata oluştu.");
      state.lastLoadedUrl = "";
    } finally {
      if (state.loadingTracksAbort === controller) {
        dom.loadBtn.disabled = false;
        dom.loadBtn.textContent = "Yükle";
      }
    }
  }

  async function loadDemoPlaylist() {
    if (state.loadingTracksAbort) {
      state.loadingTracksAbort.abort();
    }
    const controller = new AbortController();
    state.loadingTracksAbort = controller;

    dom.startBtn.disabled = true;
    dom.startBtn.classList.remove("pulse-ready");
    dom.loadBtn.disabled = true;
    setStatus("loading", "Örnek hit şarkılar yükleniyor…", true, 35);

    try {
      const res = await fetch(apiUrl("demo"), { signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        throw new Error(data.error || "Örnek playlist yüklenemedi.");
      }

      state.playlistName = data.name || "Global & TR Hit Karması";
      state.playlistId = "demo";
      state.tracks = data.tracks.map(prepareTrack);
      state.lastLoadedUrl = "demo";
      dom.playlistInput.value = "";
      dom.clearUrlBtn.classList.add("hidden");
      setStatus("ready", `${state.tracks.length} şarkı yüklendi — ${state.playlistName}`, false, 100);
      dom.startBtn.disabled = false;
      dom.startBtn.classList.add("pulse-ready");
    } catch (err) {
      if (err.name === "AbortError") return;
      setStatus("error", err.message || "Örnek playlist yüklenemedi.");
    } finally {
      if (state.loadingTracksAbort === controller) {
        dom.loadBtn.disabled = false;
      }
    }
  }

  // ==================== VISUALIZER ====================
  function startVisualizer() {
    stopVisualizer();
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

      let hasLiveEnergy = false;
      if (analyser && dataArray && !audio.paused) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < dataArray.length; i++) {
          if (dataArray[i] > 4) {
            hasLiveEnergy = true;
            break;
          }
        }
      }

      vizFallbackPhase += !audio.paused ? 0.085 : 0.02;

      const grad = ctx.createLinearGradient(startX, 0, startX + usableW, 0);
      grad.addColorStop(0, "#9333ea");
      grad.addColorStop(0.5, "#c084fc");
      grad.addColorStop(1, "#00e5ff");
      ctx.fillStyle = grad;

      for (let i = 0; i < barCount; i++) {
        // Mirror around center for sleek symmetrical look
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const envelope = Math.pow(1 - distFromCenter * 0.72, 1.35);

        let level;
        if (hasLiveEnergy) {
          const bin = Math.min(dataArray.length - 1, Math.floor(distFromCenter * (dataArray.length * 0.65)));
          level = (dataArray[bin] / 255) * envelope;
        } else if (!audio.paused) {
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

  // ==================== AUDIO PLAYBACK ====================
  function playTrackRandomStart(track) {
    state.currentTrack = track;
    state.currentTrackAskedAt = performance.now();
    state.currentClipStart = 0;
    dom.audioLoader.classList.remove("hidden");

    const src = proxyAudioUrl(track.previewUrl);
    audio.pause();
    audio.src = src;
    audio.volume = state.volume;

    const handleLoaded = () => {
      if (state.currentTrack !== track || state.phase !== "playing") return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 6 ? audio.duration : 30;
      // Pick a random start leaving at least 5 seconds before the end
      const maxStart = Math.max(0, dur - 6);
      const startAt = Math.random() * maxStart;
      state.currentClipStart = startAt;
      try {
        audio.currentTime = startAt;
      } catch {
        // ignore if seek not ready
      }
      audio.play().catch(() => {});
      dom.audioLoader.classList.add("hidden");
      state.audioErrorCount = 0;
    };

    const handleError = () => {
      if (state.currentTrack !== track || state.phase !== "playing") return;
      dom.audioLoader.classList.add("hidden");
      state.audioErrorCount++;
      // Try next track automatically so time isn't wasted on a broken preview link
      if (state.audioErrorCount <= 3) {
        advanceToNextTrack(false);
      } else {
        showToast("Ses önizlemesi yüklenemedi", "info");
      }
    };

    audio.addEventListener("loadedmetadata", handleLoaded, { once: true });
    audio.addEventListener("error", handleError, { once: true });
    audio.load();
  }

  function replayCurrentClip() {
    if (!state.currentTrack || state.phase !== "playing") return;
    try {
      audio.currentTime = state.currentClipStart;
    } catch {
      // ignore
    }
    audio.play().catch(() => {});
  }

  function rewindCurrentClip(seconds = 3) {
    if (!state.currentTrack || state.phase !== "playing") return;
    try {
      audio.currentTime = Math.max(0, audio.currentTime - seconds);
    } catch {
      // ignore
    }
    audio.play().catch(() => {});
  }

  // Loop preview smoothly if user takes longer than clip end
  audio.addEventListener("ended", () => {
    if (state.phase === "playing" && state.currentTrack) {
      replayCurrentClip();
    }
  });

  // ==================== GAME FLOW ====================
  function startCountdown() {
    if (state.tracks.length === 0) return;
    ensureAudioContext();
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

    if (state.countdownTimer) clearInterval(state.countdownTimer);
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
    }, 680);
  }

  function beginRound() {
    state.pool = shuffle(state.tracks);
    state.currentTrack = null;
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.attempts = 0;
    state.solveTimes = [];
    state.history = [];
    state.audioErrorCount = 0;

    dom.hudScore.textContent = "0";
    dom.hudTimer.textContent = formatTimer(state.duration);
    dom.hudTimer.className = "hud-value hud-timer";
    dom.topProgressFill.style.width = "100%";
    dom.topProgressFill.className = "top-progress-fill";
    dom.streakPill.classList.add("hidden");
    dom.lastReveal.classList.add("hidden");
    clearGuessInput();

    showView("game");
    startVisualizer();

    state.endTime = performance.now() + state.duration * 1000;
    advanceToNextTrack(true);
    dom.guessInput.focus();

    if (state.timerRaf) cancelAnimationFrame(state.timerRaf);
    const tickTimer = () => {
      if (state.phase !== "playing") return;
      const remainingMs = state.endTime - performance.now();
      const remainingSec = Math.max(0, remainingMs / 1000);
      const pct = Math.max(0, Math.min(100, (remainingSec / state.duration) * 100));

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

  function updateRemainingLabel() {
    const remaining = state.pool.length + (state.currentTrack ? 1 : 0);
    dom.remainingLabel.textContent = `${remaining} şarkı kaldı`;
  }

  function advanceToNextTrack(initial = false) {
    clearGuessInput();
    if (state.pool.length === 0) {
      if (!initial) {
        finishRound("completed");
      }
      return;
    }
    const next = state.pool.pop();
    updateRemainingLabel();
    playTrackRandomStart(next);
  }

  function showLastReveal(track) {
    dom.lastRevealText.textContent = `${track.title} — ${track.artist}`;
    dom.lastReveal.classList.remove("hidden");
    if (state.lastRevealTimeout) clearTimeout(state.lastRevealTimeout);
    state.lastRevealTimeout = setTimeout(() => {
      dom.lastReveal.classList.add("hidden");
    }, 2400);
  }

  function handleCorrectGuess(track) {
    const elapsedSec = (performance.now() - state.currentTrackAskedAt) / 1000;
    state.score++;
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.attempts++;
    state.solveTimes.push(elapsedSec);
    state.history.push({ track, status: "correct", elapsed: elapsedSec });

    dom.hudScore.textContent = String(state.score);
    dom.hudScore.classList.remove("bump");
    void dom.hudScore.offsetWidth;
    dom.hudScore.classList.add("bump");

    if (state.streak >= 2) {
      dom.streakCount.textContent = `${state.streak}x`;
      dom.streakPill.classList.remove("hidden");
    }

    if (state.streak === 3 || state.streak === 5 || (state.streak > 5 && state.streak % 5 === 0)) {
      showToast(`🔥 ${state.streak}x Seri!`, "streak");
    }

    dom.guessBox.classList.remove("state-wrong");
    dom.guessBox.classList.add("state-correct");
    setTimeout(() => dom.guessBox.classList.remove("state-correct"), 320);

    triggerFlash("correct");
    playSfx("correct");
    showLastReveal(track);

    advanceToNextTrack(false);
    dom.guessInput.focus();
  }

  function handleWrongGuess() {
    state.attempts++;
    dom.guessBox.classList.remove("state-correct", "state-wrong");
    void dom.guessBox.offsetWidth;
    dom.guessBox.classList.add("state-wrong");
    setTimeout(() => dom.guessBox.classList.remove("state-wrong"), 380);

    triggerFlash("wrong");
    playSfx("wrong");
    dom.guessInput.select();
  }

  function skipCurrentTrack() {
    if (state.phase !== "playing" || !state.currentTrack) return;
    state.history.push({ track: state.currentTrack, status: "skipped", elapsed: null });
    state.streak = 0;
    dom.streakPill.classList.add("hidden");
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

    // If user highlighted an autocomplete item, submit that item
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
    if (state.timerRaf) {
      cancelAnimationFrame(state.timerRaf);
      state.timerRaf = null;
    }
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }

    audio.pause();
    stopVisualizer();
    closeAutocomplete();

    // Include currently playing song in summary as timeout if timer expired
    if (reason === "timeout" && state.currentTrack) {
      state.history.push({ track: state.currentTrack, status: "timeout", elapsed: null });
    }
    state.currentTrack = null;

    // Populate results screen
    const tagText = reason === "completed" ? "TÜM PLAYLIST BİTTİ!" : "SÜRE DOLDU";
    dom.resultsTag.textContent = tagText;
    dom.resultsTag.classList.toggle("completed", reason === "completed");
    dom.resultsScore.textContent = String(state.score);
    dom.resultsPlaylistName.textContent = state.playlistName;

    const accuracy = state.attempts > 0 ? Math.round((state.score / state.attempts) * 100) : 0;
    const avgSec =
      state.solveTimes.length > 0
        ? `${(state.solveTimes.reduce((a, b) => a + b, 0) / state.solveTimes.length).toFixed(1)} sn`
        : "—";

    dom.statAccuracy.textContent = `${accuracy}%`;
    dom.statBestStreak.textContent = `${state.bestStreak}x`;
    dom.statAvgTime.textContent = avgSec;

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
      timeout: "Süre Bitti",
    };

    state.history.forEach((entry) => {
      const { track, status } = entry;
      const li = document.createElement("li");
      li.className = `summary-item ${status}`;

      const cover = document.createElement("img");
      cover.className = "summary-cover";
      cover.src = track.cover || "";
      cover.alt = track.title;
      cover.loading = "lazy";
      if (!track.cover) {
        cover.style.visibility = "hidden";
      }

      const meta = document.createElement("div");
      meta.className = "summary-meta";
      const titleEl = document.createElement("span");
      titleEl.className = "summary-title";
      titleEl.textContent = track.title;
      const artistEl = document.createElement("span");
      artistEl.className = "summary-artist";
      artistEl.textContent = track.artist;
      meta.append(titleEl, artistEl);

      const badge = document.createElement("span");
      badge.className = "summary-badge";
      badge.textContent =
        status === "correct" && entry.elapsed != null
          ? `${badgeMap.correct} • ${entry.elapsed.toFixed(1)}s`
          : badgeMap[status];

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "summary-play-btn";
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
        summaryAudio.src = proxyAudioUrl(track.previewUrl);
        summaryAudio.volume = state.volume;
        summaryAudio.play().catch(stopSummaryAudio);
      });

      li.append(cover, meta, badge, playBtn);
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
        e.preventDefault(); // prevent input blur before click registers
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
      if (i === index) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }

  // ==================== EVENT LISTENERS ====================
  // Sound & Volume
  dom.volumeToggle.addEventListener("click", () => {
    state.sfxEnabled = !state.sfxEnabled;
    dom.iconSoundOn.classList.toggle("hidden", !state.sfxEnabled);
    dom.iconSoundOff.classList.toggle("hidden", state.sfxEnabled);
    const effVol = state.sfxEnabled ? state.volume : 0;
    audio.volume = effVol;
    summaryAudio.volume = effVol;
  });

  dom.musicVolume.addEventListener("input", () => {
    state.volume = parseFloat(dom.musicVolume.value);
    state.sfxEnabled = state.volume > 0;
    dom.iconSoundOn.classList.toggle("hidden", !state.sfxEnabled);
    dom.iconSoundOff.classList.toggle("hidden", state.sfxEnabled);
    audio.volume = state.volume;
    summaryAudio.volume = state.volume;
  });

  // Home controls
  let autoLoadTimeout = null;
  dom.playlistInput.addEventListener("input", () => {
    const val = dom.playlistInput.value;
    dom.clearUrlBtn.classList.toggle("hidden", !val);
    if (!val.trim()) {
      setStatus("", "");
      dom.startBtn.disabled = true;
      dom.startBtn.classList.remove("pulse-ready");
      state.tracks = [];
      state.lastLoadedUrl = "";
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
        startCountdown();
      } else {
        loadSpotifyPlaylist(dom.playlistInput.value);
      }
    }
  });

  dom.clearUrlBtn.addEventListener("click", () => {
    dom.playlistInput.value = "";
    dom.clearUrlBtn.classList.add("hidden");
    setStatus("", "");
    dom.startBtn.disabled = true;
    dom.startBtn.classList.remove("pulse-ready");
    state.tracks = [];
    state.lastLoadedUrl = "";
    dom.playlistInput.focus();
  });

  dom.loadBtn.addEventListener("click", () => {
    loadSpotifyPlaylist(dom.playlistInput.value);
  });

  dom.demoBtn.addEventListener("click", loadDemoPlaylist);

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

  dom.startBtn.addEventListener("click", startCountdown);

  // In-game controls
  dom.guessInput.addEventListener("input", () => {
    renderAutocomplete(dom.guessInput.value);
  });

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

    if (e.key === "ArrowLeft" && !dom.guessInput.value) {
      e.preventDefault();
      rewindCurrentClip(3);
      return;
    }

    if (e.code === "Space" && (e.ctrlKey || !dom.guessInput.value)) {
      e.preventDefault();
      replayCurrentClip();
      return;
    }
  });

  // Global keyboard shortcuts during play when focus isn't inside the input
  document.addEventListener("keydown", (e) => {
    if (state.phase !== "playing") return;
    if (document.activeElement === dom.guessInput) return;

    if (e.key === "Tab" || e.key === "Escape" || e.key === "ArrowRight") {
      e.preventDefault();
      skipCurrentTrack();
    } else if (e.code === "Space" || e.key === "r" || e.key === "R") {
      e.preventDefault();
      replayCurrentClip();
    } else if (e.key === "ArrowLeft") {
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
  dom.skipBtn.addEventListener("click", skipCurrentTrack);
  dom.quitBtn.addEventListener("click", () => finishRound("timeout"));

  // Results actions
  dom.replayRoundBtn.addEventListener("click", startCountdown);
  dom.newPlaylistBtn.addEventListener("click", () => {
    showView("home");
    dom.playlistInput.focus();
  });

  // Initial focus
  dom.playlistInput.focus();
})();
