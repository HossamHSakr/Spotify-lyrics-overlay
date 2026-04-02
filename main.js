const { app, BrowserWindow } = require("electron");
const path = require("path");

// 🔥 MUST be before anything
app.disableHardwareAcceleration();

// Use a guaranteed writable location for Chromium cache/profile data.
app.setPath("userData", path.join(app.getPath("temp"), "spotify-overlay-user-data"));

// 🚨 Force software rendering completely
app.commandLine.appendSwitch("disable-gpu");
app.commandLine.appendSwitch("in-process-gpu");
app.commandLine.appendSwitch("disable-gpu-compositing");
app.commandLine.appendSwitch("disable-gpu-sandbox");
app.commandLine.appendSwitch("no-sandbox");
app.commandLine.appendSwitch("use-gl", "swiftshader");

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 800,
    height: 220,
    minWidth: 300,
    minHeight: 80,

    transparent: true,

    frame: false,
    alwaysOnTop: true,
    resizable: true,

    backgroundColor: "#00000000",

    webPreferences: {
      preload: __dirname + "/preload.js",
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadFile("index.html");
}

app.whenReady().then(createWindow);