import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
  nativeTheme,
  type Rectangle,
  screen,
  session,
  shell,
  type UtilityProcess,
  utilityProcess,
  type WebContents,
  WebContentsView,
} from 'electron'
import { saveLayout } from '../vite/designs.ts'
import { detectAgents } from './agents.ts'
import type { AgentId, ChatContext, Command, PageState } from './api.ts'
import { Chats } from './chat.ts'
import { cleanContext } from './chat-context.ts'
import { takeScreenshot } from './screenshot.ts'
import type { ServerMessage } from './server.ts'
import { startTools } from './tools.ts'
import { prepareWorkspace } from './workspace.ts'

const mac = process.platform === 'darwin'
const appFolder = path.resolve(import.meta.dirname, '..')
let root = appFolder
// Fixed, because saved preferences belong to the page's address. If it's
// taken, Vite picks the next free one.
const preferredPort = Number(process.env.PROTOLING_PORT ?? (app.isPackaged ? 4880 : 4870))

let server: UtilityProcess | null = null
let origin = ''
let phoneAccess = false
let chats: Chats | null = null
let chatView: WebContentsView | null = null
let context: ChatContext = {}
let mainWindow: BrowserWindow | null = null
let setupWindow: BrowserWindow | null = null
let page: PageState = {
  theme: 'system',
  slowMotion: false,
  sidebar: true,
  chat: true,
  view: 'project',
}

app.setName('Protoling')
if (process.env.PROTOLING_USER_DATA)
  app.setPath('userData', process.env.PROTOLING_USER_DATA)
// Apart from `bun run app`, so both can be open with their own chats.
else if (app.isPackaged)
  app.setPath('userData', path.join(app.getPath('appData'), 'app.protoling.desktop'))

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.focus()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('activate', () => {
    if (!mainWindow && origin) openMainWindow()
  })
  app.on('before-quit', () => {
    chats?.stopAll()
    void stopServer()
  })
  app.on('web-contents-created', (_, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (isOwn(url))
        return {
          action: 'allow',
          overrideBrowserWindowOptions: { ...windowOptions, width: 560, height: 960 },
        }
      openOutside(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event) => {
      if (isOwn(event.url)) return
      event.preventDefault()
      openOutside(event.url)
    })
  })
  void app.whenReady().then(start)
}

const windowOptions = {
  webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
}

async function start() {
  session.defaultSession.setPermissionRequestHandler((_, permission, allow) =>
    allow(permission === 'clipboard-sanitized-write' || permission === 'fullscreen'),
  )
  try {
    if (app.isPackaged) root = await openWorkspace()
    listenToPage()
    buildMenu()
    await startServer()
    openMainWindow()
  } catch (error) {
    dialog.showErrorBox('Protoling could not start', String(error))
    app.exit(1)
  }
}

async function openWorkspace(): Promise<string> {
  const { build } = JSON.parse(
    readFileSync(path.join(appFolder, 'package.json'), 'utf8'),
  ) as { build: string }
  const wanted =
    process.env.PROTOLING_WORKSPACE ?? path.join(app.getPath('home'), 'Protoling')
  return prepareWorkspace(appFolder, wanted, build, showSetup)
}

function showSetup() {
  const dark = nativeTheme.shouldUseDarkColors
  const window = new BrowserWindow({
    width: 320,
    height: 120,
    frame: false,
    resizable: false,
    backgroundColor: dark ? '#0b0b0c' : '#f0f0f2',
    ...windowOptions,
  })
  const page = `<body style="margin:0;height:100vh;display:grid;place-items:center;font:13px system-ui;color:${dark ? '#eee' : '#222'};-webkit-app-region:drag">Setting up Protoling…`
  void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`)
  setupWindow = window
}

function openMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 940,
    ...savedBounds(),
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Protoling',
    // Matches --sidebar in styles.css, so nothing flashes before the page draws.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b0b0c' : '#f0f0f2',
    ...(mac
      ? {
          titleBarStyle: 'hidden' as const,
          trafficLightPosition: { x: 16, y: 15 },
        }
      : {}),
    webPreferences: {
      ...windowOptions.webPreferences,
      preload: path.join(appFolder, 'desktop', 'preload.cjs'),
    },
  })
  mainWindow = window
  window.once('ready-to-show', () => {
    window.show()
    setupWindow?.destroy()
    setupWindow = null
  })
  window.on('close', () => saveBounds(window.getNormalBounds()))
  window.on('closed', () => {
    chatView?.webContents.close()
    chatView = null
    mainWindow = null
  })
  const sendFullScreen = () =>
    window.webContents.send('full-screen', window.isFullScreen())
  window.on('enter-full-screen', sendFullScreen)
  window.on('leave-full-screen', sendFullScreen)
  window.webContents.on('did-finish-load', sendFullScreen)
  addTextMenu(window.webContents)
  void window.loadURL(origin)
}

function addTextMenu(contents: WebContents) {
  contents.on('context-menu', (_, { isEditable, selectionText }) => {
    const items: MenuItemConstructorOptions[] = isEditable
      ? [
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { type: 'separator' },
          { role: 'selectAll' },
        ]
      : selectionText.trim()
        ? [{ role: 'copy' }]
        : []
    if (items.length) Menu.buildFromTemplate(items).popup()
  })
}

/**
 * Chat can start agents that edit files, so it gets its own view, bridge and
 * storage. Prototypes run in the main page and have no way to reach it.
 */
function placeChat(bounds: Rectangle | null) {
  if (!mainWindow) return
  if (!chatView) {
    if (!bounds) return
    chatView = new WebContentsView({
      webPreferences: {
        ...windowOptions.webPreferences,
        partition: 'persist:chat',
        preload: path.join(appFolder, 'desktop', 'chat-preload.cjs'),
      },
    })
    chatView.webContents.session.setPermissionRequestHandler((_, __, allow) =>
      allow(false),
    )
    chatView.setBackgroundColor('#00000000')
    chatView.setBorderRadius(12)
    chatView.setVisible(false)
    addTextMenu(chatView.webContents)
    // Links in replies open in the browser. A prototype opened from here could
    // reach the chat, so this view never shows any other page.
    chatView.webContents.setWindowOpenHandler(({ url }) => {
      openOutside(url)
      return { action: 'deny' }
    })
    chatView.webContents.on('will-navigate', (event) => {
      if (event.url !== `${origin}/chat.html`) event.preventDefault()
    })
    mainWindow.contentView.addChildView(chatView)
    void chatView.webContents.loadURL(`${origin}/chat.html`)
  } else if (bounds && !chatView.getVisible()) chatView.webContents.focus()
  if (bounds) chatView.setBounds(bounds)
  chatView.setVisible(bounds !== null)
}

const boundsFile = () => path.join(app.getPath('userData'), 'window.json')

function savedBounds(): Partial<Rectangle> {
  try {
    const saved = JSON.parse(readFileSync(boundsFile(), 'utf8')) as Rectangle
    const { workArea } = screen.getDisplayMatching(saved)
    const visible =
      saved.x < workArea.x + workArea.width - 100 &&
      saved.x + saved.width > workArea.x + 100 &&
      saved.y >= workArea.y &&
      saved.y < workArea.y + workArea.height - 100
    return visible ? saved : { width: saved.width, height: saved.height }
  } catch {
    return {}
  }
}

function saveBounds(bounds: Rectangle) {
  try {
    writeFileSync(boundsFile(), JSON.stringify(bounds))
  } catch {}
}

function listenToPage() {
  const from = (
    contents: WebContents | undefined,
    event: IpcMainEvent | IpcMainInvokeEvent,
  ) =>
    event.sender === contents &&
    event.senderFrame === event.sender.mainFrame &&
    isOwn(event.senderFrame?.url ?? '')
  // The main page also runs prototypes, so it only gets harmless requests.
  const trusted = (event: IpcMainEvent) => from(mainWindow?.webContents, event)
  const trustedChat = (event: IpcMainEvent | IpcMainInvokeEvent) =>
    from(chatView?.webContents, event)

  ipcMain.on('state', (event, next: PageState) => {
    if (!trusted(event)) return
    page = next
    nativeTheme.themeSource = next.theme
    buildMenu()
  })

  ipcMain.on('context', (event, next: unknown) => {
    if (!trusted(event)) return
    context = cleanContext(next)
    chatView?.webContents.send('context', context)
  })
  ipcMain.on('save-layout', (event, project: string, layout: unknown) => {
    if (!trusted(event)) return
    try {
      saveLayout(root, project, layout)
    } catch (error) {
      console.error('Could not save the layout', error)
    }
  })
  ipcMain.on('place-chat', (event, bounds: Rectangle | null) => {
    if (!trusted(event)) return
    if (!bounds) return placeChat(null)
    const { x, y, width, height } = bounds
    if (![x, y, width, height].every(Number.isFinite)) return
    placeChat({
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
    })
  })

  const tools = startTools({
    root,
    origin: () => origin,
    screenshot: takeScreenshot,
    trash: (file) => shell.trashItem(file),
  })
  const all = new Chats(
    root,
    path.join(app.getPath('userData'), 'chats.json'),
    tools,
    (chat) => chatView?.webContents.send('chat', chat),
  )
  chats = all
  ipcMain.handle('chat:agents', (event) => (trustedChat(event) ? detectAgents() : []))
  ipcMain.handle('chat:context', (event) => (trustedChat(event) ? context : {}))
  ipcMain.handle('chat:get', (event, key: string) =>
    trustedChat(event) ? all.get(key) : null,
  )
  ipcMain.on('chat:send', (event, key: string, agent: AgentId, text: string) => {
    // The project can change between typing and sending; the key decides.
    const about =
      (context.project ?? '') === key ? context : { project: key || undefined }
    if (trustedChat(event)) void all.send(key, agent, text, about)
  })
  ipcMain.on('chat:stop', (event, key: string) => {
    if (trustedChat(event)) all.stop(key)
  })
  ipcMain.on('chat:clear', (event, key: string) => {
    if (trustedChat(event)) all.clear(key)
  })

  ipcMain.on('reveal', (event, relative: string) => {
    if (!trusted(event)) return
    const projects = path.join(root, 'projects')
    const target = path.resolve(root, relative)
    if (target.startsWith(projects + path.sep)) shell.showItemInFolder(target)
  })
}

function startServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(
      path.join(root, 'desktop', 'server.ts'),
      [root, String(preferredPort), phoneAccess ? 'network' : 'local'],
      { cwd: root, stdio: 'inherit', serviceName: 'Protoling server' },
    )
    server = child
    let ready = false
    child.on('message', (message: ServerMessage) => {
      if (message.type === 'error') return reject(new Error(message.message))
      ready = true
      origin = `http://localhost:${message.port}`
      resolve()
    })
    child.on('exit', (code) => {
      // stopServer() clears `server` first, so this is only an unexpected exit.
      if (server !== child) return
      server = null
      if (!ready) return reject(new Error(`The local server exited with code ${code}.`))
      dialog.showErrorBox(
        'Protoling’s local server stopped',
        'Your files are safe. Quit and reopen Protoling to continue.',
      )
    })
  })
}

function stopServer(): Promise<void> {
  const child = server
  server = null
  if (!child) return Promise.resolve()
  return new Promise((resolve) => {
    child.once('exit', () => resolve())
    child.kill()
  })
}

/** Off by default: while on, anyone on the same network can open your prototypes. */
async function setPhoneAccess(on: boolean) {
  const here = mainWindow ? new URL(mainWindow.webContents.getURL()) : null
  phoneAccess = on
  buildMenu(false)
  try {
    await stopServer()
    await startServer()
    if (here) await mainWindow?.loadURL(origin + here.pathname + here.search)
    void chatView?.webContents.loadURL(`${origin}/chat.html`)
  } catch (error) {
    dialog.showErrorBox('Could not restart the local server', String(error))
  }
  buildMenu()
}

function isOwn(url: string): boolean {
  return URL.canParse(url) && new URL(url).origin === origin
}

function openOutside(url: string) {
  if (/^(https?|mailto):/.test(url)) void shell.openExternal(url)
}

function buildMenu(phoneEnabled = true) {
  const command = (
    label: string,
    id: Command,
    more: MenuItemConstructorOptions = {},
  ): MenuItemConstructorOptions => ({
    id,
    label,
    click: () => {
      if (id === 'search' || id === 'phone') mainWindow?.webContents.focus()
      mainWindow?.webContents.send('command', id)
    },
    ...more,
  })
  const onBoard = page.view === 'board'
  const onScreen = page.view !== 'project'
  const separator = { type: 'separator' } as const

  const template: MenuItemConstructorOptions[] = [
    ...(mac ? [{ role: 'appMenu' } as const] : []),
    {
      label: 'File',
      submenu: [
        {
          label: mac ? 'Show Projects in Finder' : 'Show Projects Folder',
          click: () => void shell.openPath(path.join(root, 'projects')),
        },
        separator,
        command('Open on Phone…', 'phone'),
        {
          id: 'phone-access',
          label: 'Allow Phones on This Wi-Fi',
          type: 'checkbox',
          checked: phoneAccess,
          enabled: phoneEnabled,
          click: () => void setPhoneAccess(!phoneAccess),
        },
        separator,
        { role: mac ? 'close' : 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        command('Sidebar', 'sidebar', {
          type: 'checkbox',
          checked: page.sidebar,
          accelerator: 'CmdOrCtrl+\\',
        }),
        command('Chat', 'chat', {
          type: 'checkbox',
          checked: page.chat,
          accelerator: 'CmdOrCtrl+J',
        }),
        separator,
        command('Zoom In', 'zoom-in', {
          enabled: onBoard,
          accelerator: 'CmdOrCtrl+Plus',
        }),
        // ⌘= without Shift, which is what people actually press.
        command('Zoom In', 'zoom-in', {
          id: 'zoom-in-equals',
          enabled: onBoard,
          accelerator: 'CmdOrCtrl+=',
          visible: false,
        }),
        command('Zoom Out', 'zoom-out', {
          enabled: onBoard,
          accelerator: 'CmdOrCtrl+-',
        }),
        command('Actual Size', 'zoom-actual', {
          enabled: onBoard,
          accelerator: 'CmdOrCtrl+0',
        }),
        command('Zoom to Fit', 'zoom-fit', {
          enabled: onBoard,
          accelerator: 'CmdOrCtrl+9',
        }),
        separator,
        {
          label: 'Appearance',
          submenu: (['system', 'light', 'dark'] as const).map((theme) =>
            command(theme[0].toUpperCase() + theme.slice(1), `theme-${theme}`, {
              type: 'radio',
              checked: page.theme === theme,
            }),
          ),
        },
        { role: 'togglefullscreen' },
        separator,
        {
          label: 'Developer',
          submenu: [
            { role: 'reload', accelerator: 'CmdOrCtrl+Alt+Shift+R' },
            { role: 'toggleDevTools' },
          ],
        },
      ],
    },
    {
      label: 'Go',
      submenu: [
        command('Search…', 'search', { accelerator: 'CmdOrCtrl+K' }),
        separator,
        command('Back', 'back', { accelerator: 'CmdOrCtrl+[' }),
        command('Forward', 'forward', { accelerator: 'CmdOrCtrl+]' }),
      ],
    },
    {
      label: 'Playback',
      submenu: [
        command('Replay', 'replay', { enabled: onScreen, accelerator: 'CmdOrCtrl+R' }),
        command('Slow Motion', 'slow-motion', {
          type: 'checkbox',
          checked: page.slowMotion,
          accelerator: 'CmdOrCtrl+Alt+R',
        }),
      ],
    },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
