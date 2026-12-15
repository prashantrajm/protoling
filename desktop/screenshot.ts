import { BrowserWindow } from 'electron'

export interface Screenshot {
  image: string
  errors: string[]
}

const longestSide = 1568 // More pixels than this are lost on the agents.

export async function takeScreenshot(
  url: string,
  size: { width: number; height: number },
  wait: number,
): Promise<Screenshot> {
  const window = new BrowserWindow({
    ...size,
    show: false,
    frame: false,
    enableLargerThanScreen: true,
    webPreferences: {
      offscreen: true,
      sandbox: true,
      contextIsolation: true,
      partition: 'screenshot',
    },
  })
  const errors: string[] = []
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.session.setPermissionRequestHandler((_, __, allow) => allow(false))
  window.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error' && errors.length < 10) errors.push(message.slice(0, 500))
  })
  try {
    await withTimeout(window.loadURL(url), 20_000)
    await withTimeout(
      window.webContents.executeJavaScript('document.fonts.ready.then(() => {})'),
      5_000,
    )
    await new Promise((resolve) => setTimeout(resolve, wait))
    let image = await window.webContents.capturePage()
    const { width, height } = image.getSize()
    if (Math.max(width, height) > longestSide)
      image = image.resize(
        width > height ? { width: longestSide } : { height: longestSide },
      )
    if (image.isEmpty()) throw new Error('Nothing was drawn.')
    return { image: image.toPNG().toString('base64'), errors }
  } finally {
    window.destroy()
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The page took too long.')), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
