const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs').promises

function createWindow () {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.loadFile('index.html')
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

// Simple file-based persistence in app userData
const STORE_FILENAME = 'rounds.json'
function storePath() {
  return path.join(app.getPath('userData'), STORE_FILENAME)
}

ipcMain.handle('store-load', async () => {
  try {
    const p = storePath()
    const raw = await fs.readFile(p, 'utf8')
    return JSON.parse(raw)
  } catch (e) {
    // if file doesn't exist or parse fails, return empty array
    return []
  }
})

ipcMain.handle('store-save', async (_, rounds) => {
  try {
    const p = storePath()
    await fs.mkdir(path.dirname(p), { recursive: true })
    await fs.writeFile(p, JSON.stringify(rounds, null, 2), 'utf8')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e.message }
  }
})
