const axios = require("axios");
const { exec }  = require("child_process");
const path      = require("path");

const PS_SCRIPT = path.join(__dirname, "get-state.ps1");

function parseSpotifyWindowTitle(rawTitle) {
  const title = String(rawTitle || "").trim();
  if (!title) return null;

  // Examples:
  // "My Love - song by Westlife | Spotify"
  // "Artist - Track | Spotify" (older variants)
  const byPattern = /^(.*?)\s*-\s*song by\s*(.*?)\s*\|\s*Spotify/i;
  const byMatch = title.match(byPattern);
  if (byMatch) {
    return {
      title: byMatch[1].trim(),
      artist: byMatch[2].trim()
    };
  }

  const genericPattern = /^(.*?)\s*-\s*(.*?)\s*\|\s*Spotify/i;
  const genericMatch = title.match(genericPattern);
  if (genericMatch) {
    return {
      title: genericMatch[1].trim(),
      artist: genericMatch[2].trim()
    };
  }

  // Some desktop builds expose plain "Artist - Track" with no suffix.
  const parts = title.split(" - ").map((x) => x.trim()).filter(Boolean);
  if (parts.length === 2) {
    return {
      artist: parts[0],
      title: parts[1]
    };
  }

  return null;
}

function getSpotifyStateFromWindowTitle() {
  return new Promise((resolve) => {
    const cmd = "powershell -NonInteractive -Command \"$p = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1 -ExpandProperty MainWindowTitle; if ($p) { Write-Output $p }\"";
    exec(cmd, { timeout: 4000 }, (err, stdout) => {
      if (err || !stdout.trim()) return resolve(null);
      const parsed = parseSpotifyWindowTitle(stdout.trim());
      if (!parsed || !parsed.title || !parsed.artist) return resolve(null);
      resolve({
        title: parsed.title,
        artist: parsed.artist,
        posMs: 0,
        status: "Playing",
        fromWindowTitle: true
      });
    });
  });
}

function cleanupTitle(title) {
  if (!title) return "";
  return String(title)
    .replace(/\s*\((feat\.|ft\.|with)[^)]+\)/gi, "")
    .replace(/\s*\[(feat\.|ft\.|with)[^\]]+\]/gi, "")
    .replace(/\s*\((remaster(ed)?|live|radio edit|version)[^)]+\)/gi, "")
    .replace(/\s*\[(remaster(ed)?|live|radio edit|version)[^\]]+\]/gi, "")
    .replace(/\s+-\s+(remaster(ed)?|live|radio edit|version).*$/gi, "")
    .trim();
}

function includesNormalized(haystack, needle) {
  const h = String(haystack || "").toLowerCase();
  const n = String(needle || "").toLowerCase();
  return !!n && h.includes(n);
}

function pickBestResult(results, title, artist) {
  if (!Array.isArray(results) || !results.length) return null;

  const lowerTitle = String(title || "").toLowerCase();
  const lowerArtist = String(artist || "").toLowerCase();

  let best = null;
  let bestScore = -1;

  for (const row of results) {
    const rowTitle = String(row.trackName || "").toLowerCase();
    const rowArtist = String(row.artistName || "").toLowerCase();

    let score = 0;
    if (row.syncedLyrics) score += 2;
    if (rowTitle === lowerTitle) score += 4;
    if (rowArtist === lowerArtist) score += 3;
    if (includesNormalized(rowTitle, lowerTitle) || includesNormalized(lowerTitle, rowTitle)) score += 1;
    if (includesNormalized(rowArtist, lowerArtist) || includesNormalized(lowerArtist, rowArtist)) score += 1;

    if (score > bestScore) {
      best = row;
      bestScore = score;
    }
  }

  return best;
}

// Returns { title, artist, posMs, status } or null
function getSpotifyState() {
  return new Promise((resolve) => {
    exec(
      `powershell -ExecutionPolicy Bypass -NonInteractive -File "${PS_SCRIPT}"`,
      { timeout: 5000 },
      async (err, stdout) => {
        if (err || !stdout.trim()) {
          const fallbackState = await getSpotifyStateFromWindowTitle();
          return resolve(fallbackState || null);
        }
        try {
          const data = JSON.parse(stdout.trim());
          const hasMeta = !!String(data.title || "").trim() || !!String(data.artist || "").trim();
          if (data.playing && hasMeta) return resolve(data);

          const fallbackState = await getSpotifyStateFromWindowTitle();
          if (fallbackState) {
            resolve({
              title: fallbackState.title,
              artist: fallbackState.artist,
              posMs: Number.isFinite(data.posMs) ? data.posMs : 0,
              status: data.status || fallbackState.status,
              fromWindowTitle: true
            });
            return;
          }
          resolve(data.playing ? data : null);
        } catch {
          const fallbackState = await getSpotifyStateFromWindowTitle();
          resolve(fallbackState || null);
        }
      }
    );
  });
}

// Returns { synced: string|null, plain: string|null } or null
async function getLyrics(title, artist) {
  try {
    const cleanTitle = cleanupTitle(title);
    const titleVariants = [String(title || "").trim(), cleanTitle].filter(Boolean);
    const artistName = String(artist || "").trim();

    for (const trackName of titleVariants) {
      try {
        const exact = await axios.get("https://lrclib.net/api/get", {
          params: { track_name: trackName, artist_name: artistName },
          timeout: 5000
        });
        if (exact.data) {
          return {
            synced: exact.data.syncedLyrics || null,
            plain: exact.data.plainLyrics || null
          };
        }
      } catch {
        // Fall through to search fallback when exact matching fails.
      }
    }

    for (const trackName of titleVariants) {
      const q = `${trackName} ${artistName}`.trim();
      const res = await axios.get("https://lrclib.net/api/search", {
        params: { q },
        timeout: 5000
      });

      const best = pickBestResult(res.data, trackName, artistName);
      if (best) {
        return { synced: best.syncedLyrics || null, plain: best.plainLyrics || null };
      }
    }

    return null;
  } catch { return null; }
}

// Parses LRC into [{ timeMs, text }] sorted ascending
function parseLRC(lrc) {
  const lines = [];
  for (const rawLine of String(lrc || "").split(/\r?\n/)) {
    const timeTagRegex = /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g;
    const tags = [...rawLine.matchAll(timeTagRegex)];
    if (!tags.length) continue;

    const text = rawLine.replace(timeTagRegex, "").trim();
    for (const tag of tags) {
      const min = parseInt(tag[1], 10);
      const sec = parseFloat(tag[2]);
      const timeMs = (min * 60 + sec) * 1000;
      lines.push({ timeMs, text });
    }
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

module.exports = { getSpotifyState, getLyrics, parseLRC };