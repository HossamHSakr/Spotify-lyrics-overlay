# Spotify Lyrics Overlay

A lightweight desktop overlay for synchronized Spotify lyrics on Windows.

## Features

- Always-on-top lyrics overlay window
- Transparent background for clean desktop/stream layout
- Auto font sizing based on overlay width and content
- Smooth lyric line transitions
- Draggable frameless window
- Bottom-right resize grip
- Double-click resize grip to cycle lyric font colors (6 presets)
- Manual sync adjustment hotkeys for timing fine-tune

## Requirements

- Windows 10/11
- Spotify Desktop App
- Node.js 18+

## Installation

1. Open this project folder.
2. Install dependencies:

   npm install

## Run

- Option 1: Use Run.cmd
- Option 2: Run from terminal:

  npm start

## How To Use

1. Start Spotify and play any track.
2. Start the overlay app.
3. Move the overlay to your preferred position.
4. Drag the bottom-right corner grip to resize.
5. Double-click the bottom-right corner grip to switch lyric text color.

## Keyboard Controls

- Right Arrow: Shift lyrics forward by +0.5s
- Left Arrow: Shift lyrics backward by -0.5s
- R: Reset manual sync offset

## Notes About Sync

- The app uses Windows media session data when available.
- On some Windows/Spotify builds, playback position is limited. In that case, use the manual sync keys above.

## Troubleshooting

If lyrics do not appear:

1. Confirm Spotify desktop app is running and music is playing.
2. Wait a few seconds after track change.
3. Try a different song (some songs have no synced lyrics in public sources).
4. Use manual sync keys if timing looks offset.

## Project Files

- main.js: Electron window and app startup settings
- renderer.js: Overlay UI logic, polling, display, controls
- lyrics.js: Spotify state + lyrics fetching + LRC parsing
- get-state.ps1: Windows media session state reader
- style.css: Overlay styling
- index.html: UI markup

## Credit

This project is gerated by VS AI code By "Hossam Hassan Sakr".
