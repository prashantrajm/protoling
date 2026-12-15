// Prototypes run in this page, so never expose anything that starts programs
// or changes code. CommonJS because sandboxed preloads can't be modules.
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
