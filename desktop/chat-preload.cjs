// The chat view's bridge; see ChatApi in api.ts. Only that view gets it.
const { contextBridge, ipcRenderer } = require('electron')

const listen = (channel) => (listener) => {
  const handler = (_event, value) => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('protolingChat', {
  agents: () => ipcRenderer.invoke('chat:agents'),
  get: (key) => ipcRenderer.invoke('chat:get', key),
  context: () => ipcRenderer.invoke('chat:context'),
  send: (key, agent, text) => ipcRenderer.send('chat:send', key, agent, text),
  stop: (key) => ipcRenderer.send('chat:stop', key),
  clear: (key) => ipcRenderer.send('chat:clear', key),
  onChange: listen('chat'),
  onContext: listen('context'),
})
