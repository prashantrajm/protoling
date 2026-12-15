// The only bridge between the page and the desktop app; see api.ts.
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
  chat: {
    agents: () => ipcRenderer.invoke('chat:agents'),
    get: (key) => ipcRenderer.invoke('chat:get', key),
    send: (key, agent, text, context) =>
      ipcRenderer.send('chat:send', key, agent, text, context),
    stop: (key) => ipcRenderer.send('chat:stop', key),
    clear: (key) => ipcRenderer.send('chat:clear', key),
    onChange: listen('chat'),
  },
})
