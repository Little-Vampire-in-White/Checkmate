const { app, BrowserWindow, ipcMain, Notification } = require('electron')
const { spawn, spawnSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const http = require('node:http')

let mainWindow = null
let locked = false
let allowQuit = false
let packageServer = null

const statePath = path.join(app.getPath('userData'), 'hard-mode-state.json')

app.setName('Checkmate Night Shift')

if (process.platform === 'win32') {
  app.setAppUserModelId('com.example.checkmate-nightshift')
}

function readLockState() {
  try { return JSON.parse(fs.readFileSync(statePath, 'utf8')) } catch { return { locked: false } }
}

function writeLockState(state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true })
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2))
}

function setLoginAtUnlock(value) {
  app.setLoginItemSettings({
    openAtLogin: value,
    openAsHidden: value,
    path: process.execPath,
    args: value ? ['--hard-mode'] : []
  })
}

function createWindow() {
  const saved = readLockState()
  locked = saved.locked === true
  allowQuit = false
  if (locked) setLoginAtUnlock(true)

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#090b09',
    title: 'Checkmate — Prolog Night Shift',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true }
  })

  if (!app.isPackaged) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173')
  } else {
    startPackageServer().then((port) => mainWindow.loadURL(`http://127.0.0.1:${port}/`))
  }

  mainWindow.on('close', (event) => {
    if (allowQuit || !locked) return
    event.preventDefault()
    mainWindow.setFullScreen(true)
    mainWindow.setKiosk(true)
    mainWindow.show()
  })

  mainWindow.on('ready-to-show', () => {
    if (locked) {
      mainWindow.setKiosk(true)
      mainWindow.setClosable(false)
      mainWindow.setFullScreen(true)
      mainWindow.setAlwaysOnTop(true, 'screen-saver')
    }
  })
}

function startPackageServer() {
  const root = path.join(__dirname, '../dist')
  packageServer = http.createServer((request, response) => {
    const requestPath = decodeURIComponent((request.url || '/').split('?')[0])
    const relative = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '')
    const filePath = path.resolve(root, relative)

    if (!filePath.startsWith(root + path.sep)) {
      response.writeHead(403)
      response.end('Forbidden')
      return
    }

    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404)
        response.end('Not found')
        return
      }

      const extension = path.extname(filePath).toLowerCase()
      const types = {
        '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png'
      }
      response.writeHead(200, { 'Content-Type': types[extension] || 'application/octet-stream' })
      response.end(data)
    })
  })

  return new Promise((resolve) => packageServer.listen(0, '127.0.0.1', () => resolve(packageServer.address().port)))
}

ipcMain.handle('ask-prolog', async (_event, payload) => {
  return new Promise((resolve) => {
    const engine = path.join(__dirname, 'engine.pl')
    const executable = process.platform === 'win32' ? findPrologExecutable() : 'swipl'
    const processRef = spawn(executable, ['-q', '-g', `consult('${engine.replaceAll("\\", "/")}'), ask(${JSON.stringify(payload.difficulty)}, ${JSON.stringify(payload.fen)}, Reply), write(Reply), halt`, '-t', 'halt'])
    let output = ''

    processRef.stdout.on('data', (data) => { output += data.toString() })
    processRef.on('error', () => resolve('SWI-PROLOG OFFLINE // LOCAL FALLBACK'))
    processRef.on('close', () => resolve(output.trim().replaceAll('"', '') || 'PROLOG THINKING'))
  })
})

ipcMain.handle('set-hard-mode', (_event, enabled) => {
  locked = enabled === true
  writeLockState({ locked })
  setLoginAtUnlock(enabled)

  if (mainWindow) {
    mainWindow.setKiosk(enabled)
    mainWindow.setClosable(!enabled)
    mainWindow.setFullScreen(enabled)
    mainWindow.setAlwaysOnTop(enabled, 'screen-saver')
  }

  return locked
})

ipcMain.handle('is-hard-mode-locked', () => locked)

ipcMain.handle('unlock-hard-mode', () => {
  locked = false
  allowQuit = true
  writeLockState({ locked: false })
  setLoginAtUnlock(false)

  if (mainWindow) {
    mainWindow.setKiosk(false)
    mainWindow.setClosable(true)
    mainWindow.setFullScreen(false)
    mainWindow.setAlwaysOnTop(false)
  }

  return true
})

ipcMain.handle('show-notification', (_event, { title, body }) => {
  const notification = {
    title: title || 'Checkmate',
    body: body || 'Notification from Checkmate app',
    icon: path.join(__dirname, 'icon.png')
  }

  if (Notification.isSupported()) {
    new Notification(notification).show()
  } else {
    console.log('Notifications are not supported on this platform.')
  }
})

ipcMain.handle('show-windows-message', (_event, payload) => {
  if (!Notification.isSupported()) return false

  const notification = new Notification({
    title: payload.title,
    body: payload.body,
    silent: false,
  })
  notification.show()
  return true
})

ipcMain.handle('complete-hard-victory', () => {
  if (!app.isPackaged) return false

  locked = false
  allowQuit = true
  writeLockState({ locked: false })
  setLoginAtUnlock(false)

  if (mainWindow) {
    mainWindow.setKiosk(false)
    mainWindow.setClosable(true)
    mainWindow.setFullScreen(false)
    mainWindow.setAlwaysOnTop(false)
  }

  if (Notification.isSupported()) {
    new Notification({
      title: 'Shift Complete',
      body: 'Congratulations. You survived the final night. Removing the terminal now.',
      silent: false,
    }).show()
  }

  try {
    fs.rmSync(app.getPath('userData'), { recursive: true, force: true })
  } catch {}

  if (app.isPackaged) {
    const uninstaller = findAppUninstaller()
    if (uninstaller) {
      const child = spawn(uninstaller, ['/S'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      })
      child.unref()
    }
  }

  packageServer?.close()
  setTimeout(() => app.quit(), 900)
  return true
})

function findAppUninstaller() {
  const installDirectory = path.dirname(process.execPath)
  const candidates = [
    path.join(installDirectory, 'Uninstall Checkmate Night Shift.exe'),
    path.join(installDirectory, 'Uninstall.exe'),
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }

  for (const registryKey of [
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ]) {
    const result = spawnSync('reg.exe', ['query', registryKey, '/s', '/f', 'Checkmate Night Shift'], {
      encoding: 'utf8', windowsHide: true,
    })
    const output = `${result.stdout || ''}${result.stderr || ''}`
    const match = output.match(/UninstallString\s+REG_(?:SZ|EXPAND_SZ)\s+(.*)$/im)
    if (!match) continue

    let value = match[1].trim()
    if (value.startsWith('"')) {
      const quoteEnd = value.indexOf('"', 1)
      if (quoteEnd > 1) value = value.slice(1, quoteEnd)
    } else {
      value = value.split(/\s+/)[0]
    }
    if (fs.existsSync(value)) return value
  }

  return null
}

function findPrologExecutable() {
  const candidates = [
    'C:\\Program Files\\swipl\\bin\\swipl.exe',
    'C:\\Program Files\\swipl\\bin\\swipl-win.exe',
    'C:\\Program Files (x86)\\swipl\\bin\\swipl.exe',
    'C:\\Program Files (x86)\\swipl\\bin\\swipl-win.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'swipl', 'bin', 'swipl.exe'),
  ]
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'swipl.exe'
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(createWindow)
}

app.on('window-all-closed', () => {
  if (locked) {
    if (mainWindow) mainWindow.show()
  } else if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (!locked) packageServer?.close()
})

ipcMain.handle('choose-prolog-move', async (_event, payload) => {
  return new Promise((resolve) => {
    const engine = path.join(__dirname, 'engine.pl')
    const executable = process.platform === 'win32' ? findPrologExecutable() : 'swipl'
    const moveJson = JSON.stringify(payload.moves || [])
    const escapedJson = moveJson.replaceAll("'", "\\'")
    const processRef = spawn(executable, [
      '-q', '-g',
      `consult('${engine.replaceAll("\\", "/")}'), choose_move(${payload.difficulty || 'easy'}, '${escapedJson}', Reply), write(Reply), halt`,
      '-t', 'halt',
    ])

    let output = ''
    processRef.stdout.on('data', (data) => { output += data.toString() })
    processRef.on('error', () => resolve(null))
    processRef.on('close', () => {
      const reply = output.trim()
      resolve(reply && reply !== 'none' ? reply : null)
    })
  })
})
