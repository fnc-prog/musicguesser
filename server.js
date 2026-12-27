/* =====================================================
   PerverGuess — Zero-Dependency Node.js Server & Proxy
   Handles:
   - Static files (supports both / and /musicguesser/)
   - Spotify playlist extraction (no API key required)
   - Deezer & iTunes 30s preview matching with caching
   - Safe allowlisted audio proxy with Range support
   - Demo chart endpoint
   ===================================================== */

"use strict";

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.BIND_HOST || "0.0.0.0";
const BASE_PATH = (process.env.BASE_PATH || "/musicguesser").replace(/\/+$/, "");
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

const ALLOWED_AUDIO_HOSTS = [
  "dzcdn.net",
  "deezer.com",
  "scdn.co",
  "spotifycdn.com",
  "mzstatic.com",
  "apple.com",
];

// Simple in-memory caches with TTL
const playlistCache = new Map(); // id -> { expiresAt, payload }
const trackPreviewCache = new Map(); // key -> { expiresAt, data }
const lyricsCache = new Map(); // key -> { expiresAt, hint }
const PLAYLIST_TTL_MS = 20 * 60 * 1000;
const TRACK_TTL_MS = 60 * 60 * 1000;
const LYRICS_TTL_MS = 6 * 60 * 60 * 1000;

// Load curated song metadata (lyricsHint, emojiHint, instrumentalUrl, acapellaUrl)
let curatedSongs = [];
const curatedByKey = new Map();
function loadCuratedSongs() {
  try {
    const raw = fs.readFileSync(path.join(PUBLIC_DIR, "songs.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      curatedSongs = parsed;
      curatedByKey.clear();
      for (const item of curatedSongs) {
        const key = `${normalizeForMatch(cleanTitleForSearch(item.title))}|${normalizeForMatch(primaryArtist(item.artist))}`;
        const titleOnlyKey = normalizeForMatch(cleanTitleForSearch(item.title));
        curatedByKey.set(key, item);
        if (!curatedByKey.has(`title:${titleOnlyKey}`)) {
          curatedByKey.set(`title:${titleOnlyKey}`, item);
        }
      }
    }
  } catch (err) {
    console.warn("songs.json yüklenemedi:", err.message);
  }
}

function findCuratedMeta(title, artist) {
  const key = `${normalizeForMatch(cleanTitleForSearch(title))}|${normalizeForMatch(primaryArtist(artist))}`;
  if (curatedByKey.has(key)) return curatedByKey.get(key);
  const titleKey = `title:${normalizeForMatch(cleanTitleForSearch(title))}`;
  if (curatedByKey.has(titleKey)) return curatedByKey.get(titleKey);
  return null;
}

// Thematic emoji fallback for arbitrary Spotify/Deezer tracks not in songs.json
const EMOJI_RULES = [
  [/love|ask|kalp|sevda|seviyorum|heart|kiss|opucuk|romantik/, "❤️"],
  [/night|gece|midnight|moon|ay|dark|karanlik/, "🌙"],
  [/sun|gunes|summer|yaz|hot|sicak|beach|sahil|plaj/, "☀️"],
  [/rain|yagmur|storm|firtina|cry|agla|tear|gozyasi|sad|uzgun/, "🌧️"],
  [/fire|ates|burn|yan|flame|alev|hell/, "🔥"],
  [/star|yildiz|sky|gok|space|uzay|galaxy|galaksi/, "✨"],
  [/dance|dans|party|parti|club|kulup|disco/, "💃"],
  [/money|para|rich|zengin|gold|altin|diamond|elmas|cash/, "💎"],
  [/car|araba|drive|yol|road|speed|hiz|highway/, "🚗"],
  [/city|sehir|istanbul|street|sokak|lights|isik/, "🌃"],
  [/flower|cicek|rose|gul|bahar|spring/, "🌹"],
  [/sea|deniz|ocean|okyanus|water|su|wave|dalga/, "🌊"],
  [/time|zaman|clock|saat|forever|sonsuz|memory|hatira/, "⏳"],
  [/music|muzik|song|sarki|sing|söyle|melody|rock|rap/, "🎵"],
  [/break|kirik|alone|yalniz|lonely|bye|veda|git|gone/, "💔"],
  [/king|kral|queen|kralice|crown|tac|boss/, "👑"],
  [/dream|hayal|ruya|sleep|uyku|fly|uc/, "💭"],
  [/christmas|noel|snow|kar|winter|kis/, "❄️"],
];

function deriveEmojiHint(title, artist) {
  const hay = normalizeForMatch(`${title} ${artist}`);
  const picked = [];
  for (const [re, emoji] of EMOJI_RULES) {
    if (re.test(hay) && !picked.includes(emoji)) {
      picked.push(emoji);
      if (picked.length >= 4) break;
    }
  }
  const defaults = ["🎧", "🎵", "✨", "🎤", "🎶"];
  for (const e of defaults) {
    if (picked.length >= 3) break;
    if (!picked.includes(e)) picked.push(e);
  }
  return picked.join(" ");
}

function enrichTrackMetadata(track) {
  const meta = findCuratedMeta(track.title, track.artist);
  return {
    ...track,
    instrumentalUrl: track.instrumentalUrl || meta?.instrumentalUrl || null,
    acapellaUrl: track.acapellaUrl || meta?.acapellaUrl || null,
    lyricsHint: track.lyricsHint || meta?.lyricsHint || null,
    emojiHint: track.emojiHint || meta?.emojiHint || deriveEmojiHint(track.title, track.artist),
  };
}

function maskTitleWords(line, title) {
  const words = String(cleanTitleForSearch(title) || "")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3);
  let out = String(line || "");
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "_____");
  }
  return out;
}

function extractLyricSnippet(plainLyrics, title) {
  if (!plainLyrics) return null;
  const lines = String(plainLyrics)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 14 && l.length <= 120 && !/^\[.*\]$/.test(l));
  if (lines.length === 0) return null;

  const normTitle = normalizeForMatch(cleanTitleForSearch(title));
  // Prefer consecutive 2-line snippet that doesn't literally give away the title
  const nonSpoiler = lines.filter((l) => !normTitle || !normalizeForMatch(l).includes(normTitle));
  const pool = nonSpoiler.length >= 2 ? nonSpoiler : lines;
  const start = pool.length > 4 ? Math.min(pool.length - 2, 1) : 0;
  const picked = pool.slice(start, start + 2);
  return maskTitleWords(picked.join(" / "), title);
}

async function fetchLyricsHint(title, artist) {
  const meta = findCuratedMeta(title, artist);
  if (meta?.lyricsHint) return meta.lyricsHint;

  const key = `${normalizeForMatch(cleanTitleForSearch(title))}|${normalizeForMatch(primaryArtist(artist))}`;
  const cached = lyricsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.hint;
  }

  let hint = null;
  try {
    const cleanT = cleanTitleForSearch(title) || title;
    const firstA = primaryArtist(artist);
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(firstA)}&track_name=${encodeURIComponent(cleanT)}`;
    const json = await fetchJson(url);
    hint = extractLyricSnippet(json.plainLyrics, title);
  } catch {
    // try search fallback
    try {
      const q = `${primaryArtist(artist)} ${cleanTitleForSearch(title)}`.trim();
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
      const list = await fetchJson(url);
      if (Array.isArray(list)) {
        const hit = list.find((item) => item && item.plainLyrics);
        if (hit) hint = extractLyricSnippet(hit.plainLyrics, title);
      }
    } catch {
      hint = null;
    }
  }

  lyricsCache.set(key, {
    expiresAt: Date.now() + LYRICS_TTL_MS,
    hint,
  });
  return hint;
}

function isAllowedAudioHost(hostname) {
  const lower = String(hostname || "").toLowerCase();
  return ALLOWED_AUDIO_HOSTS.some((suffix) => lower === suffix || lower.endsWith(`.${suffix}`));
}

function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

// Generic HTTPS/HTTP GET returning buffer + final URL + headers (follows redirects)
function fetchRaw(rawUrl, headers = {}, redirectsLeft = 5, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (err) {
      return reject(new Error("Geçersiz URL"));
    }

    const client = parsed.protocol === "http:" ? http : https;
    const req = client.request(
      parsed,
      {
        method: "GET",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(fetchRaw(nextUrl, headers, redirectsLeft - 1, timeoutMs));
          return;
        }

        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode || 500,
            headers: res.headers,
            body: Buffer.concat(chunks),
            finalUrl: parsed.toString(),
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("İstek zaman aşımına uğradı"));
    });
    req.on("error", reject);
    req.end();
  });
}

async function fetchText(rawUrl, headers = {}) {
  const res = await fetchRaw(rawUrl, headers);
  return { ...res, text: res.body.toString("utf8") };
}

async function fetchJson(rawUrl, headers = {}) {
  const res = await fetchText(rawUrl, { Accept: "application/json", ...headers });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HTTP ${res.status}`);
  }
  return JSON.parse(res.text);
}

// ==================== SPOTIFY PLAYLIST EXTRACTION ====================
function extractPlaylistIdFromString(str) {
  const s = String(str || "").trim();
  const patterns = [
    /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(?:embed\/)?playlist\/([A-Za-z0-9]+)/i,
    /spotify:playlist:([A-Za-z0-9]+)/i,
    /^([A-Za-z0-9]{22})$/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

async function resolvePlaylistId(rawInput) {
  const direct = extractPlaylistIdFromString(rawInput);
  if (direct) return direct;

  // Support short spotify.link / on.spotify.com links
  if (/^https?:\/\/(spotify\.link|on\.spotify\.com)\//i.test(rawInput.trim())) {
    const res = await fetchRaw(rawInput.trim(), {}, 6, 8000);
    const fromFinal = extractPlaylistIdFromString(res.finalUrl);
    if (fromFinal) return fromFinal;
    const fromBody = res.body.toString("utf8").match(/playlist\/([A-Za-z0-9]{22})/);
    if (fromBody) return fromBody[1];
  }

  return null;
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseNextDataFromEmbed(html) {
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

async function fetchSpotifyPlaylistMeta(playlistId) {
  // Primary: Spotify public embed page (__NEXT_DATA__ contains up to 100 tracks with preview URLs, titles, artists, covers)
  const embedUrl = `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`;
  const embedRes = await fetchText(embedUrl, {
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  });

  if (embedRes.status === 404) {
    throw new Error("Playlist bulunamadı. Herkese açık olduğundan emin ol.");
  }

  const nextData = parseNextDataFromEmbed(embedRes.text);
  const entity =
    nextData?.props?.pageProps?.state?.data?.entity ||
    nextData?.props?.pageProps?.entity ||
    null;

  if (entity && Array.isArray(entity.trackList) && entity.trackList.length > 0) {
    const coverDefault =
      entity.visualIdentity?.image?.[0]?.url ||
      entity.coverArt?.sources?.[0]?.url ||
      "";

    const tracks = entity.trackList
      .map((item, idx) => {
        const title = decodeHtmlEntities(item.title || "").trim();
        const artist = decodeHtmlEntities(
          String(item.subtitle || "").replace(/\u00a0/g, " ")
        ).trim();
        if (!title) return null;
        return {
          id: item.uri || `sp-${playlistId}-${idx}`,
          title,
          artist: artist || "Bilinmeyen Sanatçı",
          spotifyPreviewUrl: item.audioPreview?.url || null,
          cover: coverDefault,
        };
      })
      .filter(Boolean);

    if (tracks.length > 0) {
      return {
        id: playlistId,
        name: decodeHtmlEntities(entity.name || entity.title || "Spotify Playlist"),
        tracks,
      };
    }
  }

  throw new Error(
    "Playlist şarkıları okunamadı. Lütfen playlistin herkese açık (public) olduğundan emin ol."
  );
}

// ==================== PREVIEW MATCHING (DEEZER + ITUNES FALLBACK) ====================
function normalizeForMatch(s) {
  return String(s || "")
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTitleForSearch(title) {
  return String(title || "")
    .replace(/\s*\([^)]*(feat|ft\.?|remix|remaster|live|acoustic|edit|version|radio|prod\.?)[^)]*\)/gi, "")
    .replace(/\s*\[[^\]]*\]/g, "")
    .replace(/\s*-\s*(remaster(ed)?|single|radio edit|live|acoustic|version|remix).*$/gi, "")
    .trim();
}

function primaryArtist(artistStr) {
  return String(artistStr || "").split(",")[0].trim();
}

function scoreCandidate(wantTitle, wantArtist, candTitle, candArtist) {
  const wt = normalizeForMatch(cleanTitleForSearch(wantTitle));
  const wa = normalizeForMatch(primaryArtist(wantArtist));
  const ct = normalizeForMatch(cleanTitleForSearch(candTitle));
  const ca = normalizeForMatch(candArtist);

  let score = 0;
  if (ct === wt) score += 100;
  else if (ct.includes(wt) || wt.includes(ct)) score += 60;

  if (wa && (ca === wa || ca.includes(wa) || wa.includes(ca))) score += 70;
  else {
    const waTokens = wa.split(" ").filter((t) => t.length > 2);
    if (waTokens.some((t) => ca.includes(t))) score += 35;
  }

  return score;
}

async function findPreviewViaDeezer(title, artist) {
  const cleanedTitle = cleanTitleForSearch(title) || title;
  const firstArtist = primaryArtist(artist);
  const queries = [
    `artist:"${firstArtist}" track:"${cleanedTitle}"`,
    `${firstArtist} ${cleanedTitle}`,
  ];

  for (const q of queries) {
    try {
      const url = `https://api.deezer.com/search?limit=5&q=${encodeURIComponent(q)}`;
      const json = await fetchJson(url);
      const list = Array.isArray(json.data) ? json.data.filter((d) => d && d.preview) : [];
      if (list.length === 0) continue;

      let best = list[0];
      let bestScore = -1;
      for (const item of list) {
        const sc = scoreCandidate(title, artist, item.title, item.artist?.name || "");
        if (sc > bestScore) {
          bestScore = sc;
          best = item;
        }
      }
      if (best && best.preview && bestScore >= 35) {
        return {
          previewUrl: best.preview,
          cover:
            best.album?.cover_medium ||
            best.album?.cover_big ||
            best.album?.cover ||
            "",
          source: "deezer",
        };
      }
    } catch {
      // try next query or fallback
    }
  }
  return null;
}

async function findPreviewViaItunes(title, artist) {
  const cleanedTitle = cleanTitleForSearch(title) || title;
  const firstArtist = primaryArtist(artist);
  const term = `${firstArtist} ${cleanedTitle}`.trim();
  try {
    const url = `https://itunes.apple.com/search?media=music&entity=song&limit=5&term=${encodeURIComponent(term)}`;
    const json = await fetchJson(url);
    const list = Array.isArray(json.results) ? json.results.filter((r) => r && r.previewUrl) : [];
    if (list.length === 0) return null;

    let best = list[0];
    let bestScore = -1;
    for (const item of list) {
      const sc = scoreCandidate(title, artist, item.trackName, item.artistName);
      if (sc > bestScore) {
        bestScore = sc;
        best = item;
      }
    }
    if (best && best.previewUrl && bestScore >= 35) {
      return {
        previewUrl: best.previewUrl,
        cover: best.artworkUrl100 || "",
        source: "itunes",
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function resolveTrackPreview(track) {
  const cacheKey = `${normalizeForMatch(track.title)}|${normalizeForMatch(primaryArtist(track.artist))}`;
  const cached = trackPreviewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let found = null;

  // Prefer Spotify preview URL only if available AND valid; still look up Deezer for crisp album cover
  if (track.spotifyPreviewUrl) {
    found = {
      previewUrl: track.spotifyPreviewUrl,
      cover: track.cover || "",
      source: "spotify",
    };
  }

  // Always try Deezer if we need preview OR cover
  if (!found || !found.cover) {
    const dz = await findPreviewViaDeezer(track.title, track.artist);
    if (dz) {
      found = found
        ? { ...found, cover: found.cover || dz.cover }
        : dz;
    }
  }

  if (!found) {
    found = await findPreviewViaItunes(track.title, track.artist);
  }

  trackPreviewCache.set(cacheKey, {
    expiresAt: Date.now() + TRACK_TTL_MS,
    data: found,
  });
  return found;
}

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i], i);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, worker);
  await Promise.all(workers);
  return results;
}

// ==================== API HANDLERS ====================
async function handlePlaylistApi(req, res, parsedUrl) {
  const rawInput = parsedUrl.searchParams.get("url") || "";
  if (!rawInput.trim()) {
    return sendJson(res, 400, { error: "Spotify playlist linki gerekli." });
  }

  let playlistId;
  try {
    playlistId = await resolvePlaylistId(rawInput);
  } catch {
    playlistId = null;
  }

  if (!playlistId) {
    return sendJson(res, 400, {
      error: "Geçerli bir Spotify playlist linki bulunamadı.",
    });
  }

  const cached = playlistCache.get(playlistId);
  if (cached && cached.expiresAt > Date.now()) {
    return sendJson(res, 200, cached.payload);
  }

  try {
    const meta = await fetchSpotifyPlaylistMeta(playlistId);
    const enriched = await mapWithConcurrency(meta.tracks, 8, async (track) => {
      const preview = await resolveTrackPreview(track);
      if (!preview || !preview.previewUrl) return null;
      return enrichTrackMetadata({
        id: track.id,
        title: track.title,
        artist: track.artist,
        previewUrl: preview.previewUrl,
        cover: preview.cover || track.cover || "",
        source: preview.source,
      });
    });

    const playable = enriched.filter(Boolean);
    if (playable.length === 0) {
      return sendJson(res, 404, {
        error: "Bu playlistteki şarkılar için çalınabilir ses önizlemesi bulunamadı.",
      });
    }

    const payload = {
      id: meta.id,
      name: meta.name,
      total: meta.tracks.length,
      tracks: playable,
    };

    playlistCache.set(playlistId, {
      expiresAt: Date.now() + PLAYLIST_TTL_MS,
      payload,
    });

    return sendJson(res, 200, payload);
  } catch (err) {
    return sendJson(res, 502, {
      error: err.message || "Playlist yüklenirken hata oluştu.",
    });
  }
}

async function handleDemoApi(res) {
  const cached = playlistCache.get("__demo__");
  if (cached && cached.expiresAt > Date.now()) {
    return sendJson(res, 200, cached.payload);
  }

  try {
    // Combine Global + Turkey Deezer charts for fun variety
    const [globalRes, trRes] = await Promise.allSettled([
      fetchJson("https://api.deezer.com/chart/0/tracks?limit=25"),
      fetchJson("https://api.deezer.com/playlist/1116189071/tracks?limit=25"),
    ]);

    const seen = new Set();
    const tracks = [];
    for (const r of [trRes, globalRes]) {
      if (r.status !== "fulfilled") continue;
      const list = Array.isArray(r.value?.data) ? r.value.data : [];
      for (const item of list) {
        if (!item?.preview || seen.has(item.id)) continue;
        seen.add(item.id);
        tracks.push(
          enrichTrackMetadata({
            id: `dz-${item.id}`,
            title: item.title,
            artist: item.artist?.name || "Bilinmeyen Sanatçı",
            previewUrl: item.preview,
            cover: item.album?.cover_medium || item.album?.cover || "",
            source: "deezer",
          })
        );
      }
    }

    if (tracks.length === 0) {
      throw new Error("Örnek şarkılar alınamadı.");
    }

    const payload = {
      id: "demo",
      name: "Global & TR Hit Karması",
      total: tracks.length,
      tracks,
    };

    playlistCache.set("__demo__", {
      expiresAt: Date.now() + PLAYLIST_TTL_MS,
      payload,
    });

    return sendJson(res, 200, payload);
  } catch (err) {
    return sendJson(res, 502, { error: err.message || "Örnek liste yüklenemedi." });
  }
}

async function handleCuratedApi(res) {
  const cached = playlistCache.get("__curated__");
  if (cached && cached.expiresAt > Date.now()) {
    return sendJson(res, 200, cached.payload);
  }

  try {
    const resolved = await mapWithConcurrency(curatedSongs, 6, async (song, idx) => {
      const preview = await resolveTrackPreview(song);
      return {
        id: `cur-${idx}-${normalizeForMatch(song.title).replace(/\s+/g, "-")}`,
        title: song.title,
        artist: song.artist,
        previewUrl: preview?.previewUrl || null,
        cover: preview?.cover || "",
        source: preview?.source || "curated",
        instrumentalUrl: song.instrumentalUrl || null,
        acapellaUrl: song.acapellaUrl || null,
        lyricsHint: song.lyricsHint || null,
        emojiHint: song.emojiHint || deriveEmojiHint(song.title, song.artist),
      };
    });

    if (resolved.length === 0) {
      throw new Error("Küratörlü şarkı listesi boş.");
    }

    const payload = {
      id: "curated",
      name: "PerverGuess Seçkisi (Söz & Emoji Hazır)",
      total: resolved.length,
      tracks: resolved,
    };

    playlistCache.set("__curated__", {
      expiresAt: Date.now() + PLAYLIST_TTL_MS,
      payload,
    });
    return sendJson(res, 200, payload);
  } catch (err) {
    return sendJson(res, 502, { error: err.message || "Seçki listesi yüklenemedi." });
  }
}

async function handleLyricsApi(res, parsedUrl) {
  const title = parsedUrl.searchParams.get("title") || "";
  const artist = parsedUrl.searchParams.get("artist") || "";
  if (!title.trim()) {
    return sendJson(res, 400, { error: "title gerekli" });
  }
  const hint = await fetchLyricsHint(title, artist);
  return sendJson(res, 200, { lyricsHint: hint });
}

function handleAudioProxy(req, res, parsedUrl, redirectsLeft = 4) {
  const targetStr = parsedUrl.searchParams.get("url") || "";
  if (!targetStr) {
    res.writeHead(400);
    return res.end("Missing url");
  }

  let target;
  try {
    target = new URL(targetStr);
  } catch {
    res.writeHead(400);
    return res.end("Invalid url");
  }

  if (
    (target.protocol !== "https:" && target.protocol !== "http:") ||
    !isAllowedAudioHost(target.hostname)
  ) {
    res.writeHead(403);
    return res.end("Host not allowed");
  }

  const reqHeaders = {
    "User-Agent": "Mozilla/5.0",
    Accept: "*/*",
  };
  if (req.headers.range) {
    reqHeaders.Range = req.headers.range;
  }

  const client = target.protocol === "http:" ? http : https;
  const upstream = client.request(target, { method: "GET", headers: reqHeaders, timeout: 15000 }, (upRes) => {
    if (
      upRes.statusCode >= 300 &&
      upRes.statusCode < 400 &&
      upRes.headers.location &&
      redirectsLeft > 0
    ) {
      upRes.resume();
      const nextUrl = new URL(upRes.headers.location, target);
      if (!isAllowedAudioHost(nextUrl.hostname)) {
        res.writeHead(403);
        return res.end("Redirect host not allowed");
      }
      const nextParsed = new URL(`http://local/?url=${encodeURIComponent(nextUrl.toString())}`);
      return handleAudioProxy(req, res, nextParsed, redirectsLeft - 1);
    }

    const outHeaders = {
      "Content-Type": upRes.headers["content-type"] || "audio/mpeg",
      "Accept-Ranges": upRes.headers["accept-ranges"] || "bytes",
      "Cache-Control": "public, max-age=1800",
      "Access-Control-Allow-Origin": "*",
    };
    if (upRes.headers["content-length"]) {
      outHeaders["Content-Length"] = upRes.headers["content-length"];
    }
    if (upRes.headers["content-range"]) {
      outHeaders["Content-Range"] = upRes.headers["content-range"];
    }

    res.writeHead(upRes.statusCode || 200, outHeaders);
    upRes.pipe(res);
  });

  upstream.on("timeout", () => upstream.destroy());
  upstream.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502);
      res.end("Audio fetch error");
    }
  });
  req.on("close", () => upstream.destroy());
  upstream.end();
}

// ==================== STATIC FILE SERVER ====================
function serveStatic(res, reqPath) {
  let clean = reqPath === "/" ? "/index.html" : reqPath;
  const normalized = path.normalize(clean).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(PUBLIC_DIR, normalized);

  // Prevent exposing server code / dotfiles
  const base = path.basename(filePath);
  if (
    !filePath.startsWith(PUBLIC_DIR) ||
    base === "server.js" ||
    base === "Dockerfile" ||
    base === "docker-compose.yml" ||
    base.startsWith(".")
  ) {
    res.writeHead(404);
    return res.end("Not Found");
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      return res.end("Not Found");
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Cache-Control": [".html", ".css", ".js"].includes(ext) ? "no-cache" : "public, max-age=300",
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// ==================== MAIN ROUTER ====================
const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  let pathname = parsedUrl.pathname;

  // Strip BASE_PATH prefix when served under /musicguesser/
  if (BASE_PATH && pathname === BASE_PATH) {
    res.writeHead(301, { Location: `${BASE_PATH}/` });
    return res.end();
  }
  if (BASE_PATH && pathname.startsWith(`${BASE_PATH}/`)) {
    pathname = pathname.slice(BASE_PATH.length) || "/";
  }

  if (pathname === "/health" || pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "musicguesser" });
  }

  if (pathname === "/api/playlist" && req.method === "GET") {
    return handlePlaylistApi(req, res, parsedUrl);
  }

  if (pathname === "/api/demo" && req.method === "GET") {
    return handleDemoApi(res);
  }

  if (pathname === "/api/curated" && req.method === "GET") {
    return handleCuratedApi(res);
  }

  if (pathname === "/api/lyrics" && req.method === "GET") {
    return handleLyricsApi(res, parsedUrl);
  }

  if (pathname === "/api/audio" && req.method === "GET") {
    return handleAudioProxy(req, res, parsedUrl);
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    return res.end("Method Not Allowed");
  }

  return serveStatic(res, pathname);
});

loadCuratedSongs();

server.listen(PORT, HOST, () => {
  console.log(`PerverGuess server running on http://${HOST}:${PORT} (base path: ${BASE_PATH || "/"})`);
});
