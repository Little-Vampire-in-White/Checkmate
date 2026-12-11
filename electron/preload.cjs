const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  askProlog: (difficulty, fen) => ipcRenderer.invoke('ask-prolog', { difficulty, fen }),
  setHardMode: (locked) => ipcRenderer.invoke('set-hard-mode', locked),
  isHardModeLocked: () => ipcRenderer.invoke('is-hard-mode-locked'),
  unlockHardMode: () => ipcRenderer.invoke('unlock-hard-mode'),
  showWindowsMessage: (title, body) => ipcRenderer.invoke('show-windows-message', { title, body }),
  completeHardVictory: () => ipcRenderer.invoke('complete-hard-victory'),
  choosePrologMove: (difficulty, moves) => ipcRenderer.invoke('choose-prolog-move', { difficulty, moves }),
})
