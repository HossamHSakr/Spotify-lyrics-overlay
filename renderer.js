const { getSpotifyState, getLyrics, parseLRC } = require("./lyrics");

const lyricsDiv = document.getElementById("lyrics");
const resizeHandle = document.getElementById("resize-handle");

let currentTrackKey = "";
let lrcLines       = [];   // [{ timeMs, text }]
let lastPollTime   = 0;    // Date.now() when last poll completed
let lastPosMs      = 0;    // posMs from last poll
let isPlaying      = false;
let lastLine       = null;
let polling        = false;
const appStartTime = Date.now();
let manualOffsetMs = 0;
const lyricColors = ["#ffffff", "#00e5ff", "#ffea00", "#ff6ec7", "#a8ff60", "#ff8a00"];
let lyricColorIndex = 0;

function applyAutoFontSize(sampleText) {
  const h = lyricsDiv.clientHeight || 1;
  const w = lyricsDiv.clientWidth || 1;
  const text = String(sampleText || lyricsDiv.textContent || "").trim();

  const heightLimit = h * 0.42;
  const chars = Math.max(10, text.length || 10);
  const widthLimit = (w * 0.9) / (chars * 0.35);
  const size = Math.max(12, Math.min(120, Math.min(heightLimit, widthLimit)));
  lyricsDiv.style.fontSize = size + "px";
}

// ── Font scaling: resize #lyrics div → scale font ──────────────────────────
new ResizeObserver((entries) => {
  for (const e of entries) {
    if (!e.contentRect) continue;
    applyAutoFontSize();
  }
}).observe(lyricsDiv);

// ── Line display with fade transition ──────────────────────────────────────
function showLine(text) {
  if (text === lastLine) return;
  lastLine = text;
  lyricsDiv.classList.add("fade");
  setTimeout(() => {
    lyricsDiv.textContent = text;
    applyAutoFontSize(text);
    lyricsDiv.classList.remove("fade");
  }, 110);
}

// ── Find LRC line for a given position ─────────────────────────────────────
function getCurrentLine(posMs) {
  let idx = -1;
  for (let i = 0; i < lrcLines.length; i++) {
    if (lrcLines[i].timeMs <= posMs) idx = i;
    else break;
  }
  return idx;
}

// ── 100 ms UI tick: interpolate position between polls ─────────────────────
function uiTick() {
  if (!lrcLines.length || !lastPollTime) return;
  if (!isPlaying) return;
  const posMs = lastPosMs + (Date.now() - lastPollTime) + manualOffsetMs;
  const idx   = getCurrentLine(posMs);
  if (idx >= 0) {
    showLine(lrcLines[idx].text || "\u266a");
    return;
  }

  const firstTextLine = lrcLines.find((x) => x.text && x.text.trim());
  showLine(firstTextLine ? firstTextLine.text : "\u266a");
}

// ── 1.2 s poll: real state from Windows SMTC ───────────────────────────────
async function pollSpotify() {
  if (polling) return;
  polling = true;
  try {
    const state = await getSpotifyState();

    if (!state) {
      isPlaying = false;
      currentTrackKey = "";
      lrcLines = [];
      const isInitialConnectWindow = Date.now() - appStartTime < 1500;
      showLine(isInitialConnectWindow ? "Connecting to Spotify..." : "No track playing");
      return;
    }

    const key = `${state.title}\u001f${state.artist}`;
    isPlaying  = state.status === "Playing";

    const shouldKeepLocalClock =
      state.fromWindowTitle && Number(state.posMs || 0) === 0 && key === currentTrackKey && isPlaying;
    if (!shouldKeepLocalClock) {
      lastPosMs = Number(state.posMs || 0);
      lastPollTime = Date.now();
    }

    if (key === currentTrackKey) return;

    // Track changed
    currentTrackKey = key;
    lrcLines = [];
    lastLine = null;
    showLine(state.title);

    const data = await getLyrics(state.title, state.artist);
    if (data?.synced) {
      lrcLines = parseLRC(data.synced);
    } else {
      showLine(data?.plain ? "\u266a  (no synced lyrics)" : "No lyrics found");
    }
  } finally {
    polling = false;
  }
}

setInterval(uiTick,      100);
setInterval(pollSpotify, 1200);
pollSpotify();

window.addEventListener("keydown", (ev) => {
  if (ev.key === "ArrowRight") {
    manualOffsetMs += 500;
    showLine(`Sync +${(manualOffsetMs / 1000).toFixed(1)}s`);
  } else if (ev.key === "ArrowLeft") {
    manualOffsetMs -= 500;
    showLine(`Sync ${(manualOffsetMs / 1000).toFixed(1)}s`);
  } else if (ev.key.toLowerCase() === "r") {
    manualOffsetMs = 0;
    showLine("Sync reset");
  }
});

if (resizeHandle) {
  resizeHandle.addEventListener("dblclick", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    lyricColorIndex = (lyricColorIndex + 1) % lyricColors.length;
    lyricsDiv.style.color = lyricColors[lyricColorIndex];
  });

  resizeHandle.addEventListener("mousedown", (ev) => {
    ev.preventDefault();

    const startX = ev.screenX;
    const startY = ev.screenY;
    const startW = window.outerWidth;
    const startH = window.outerHeight;

    function onMove(moveEv) {
      const dx = moveEv.screenX - startX;
      const dy = moveEv.screenY - startY;
      const nextW = Math.max(300, startW + dx);
      const nextH = Math.max(80, startH + dy);
      window.resizeTo(nextW, nextH);
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });
}
