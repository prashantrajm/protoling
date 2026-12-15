// The main page's bridge; see DesktopApi in api.ts. Prototypes run in that page,
// so nothing here may change files or start programs. Chat has its own.
// CommonJS because sandboxed preload scripts can't be modules.
const { contextBridge, ipcRenderer } = require('electron')

const listen = (channel) => (listener) => {
  const handler = (_event, value) => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('protoling', {
  platform: process.platform,
  onCommand: listen('command'),
  onFullScreen: listen('full-screen'),
  setState: (state) => ipcRenderer.send('state', state),
  reveal: (path) => ipcRenderer.send('reveal', path),
  setContext: (context) => ipcRenderer.send('context', context),
  saveLayout: (project, layout) => ipcRenderer.send('save-layout', project, layout),
  placeChat: (bounds) => ipcRenderer.send('place-chat', bounds),
})
