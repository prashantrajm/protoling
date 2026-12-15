import { execFileSync } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import { prepareWorkspace } from '../desktop/workspace.ts'

const userData = await mkdtemp(path.join(tmpdir(), 'protoling-check-'))
// Stands in for Claude Code, so checking never spends anyone's quota. It's
// found first on the PATH, and Codex is signed out.
const bin = path.join(userData, 'bin')
await mkdir(bin)
const fake = async (name: string, code: string) => {
  await writeFile(path.join(bin, name), `#!/usr/bin/env node\n${code}`)
  await chmod(path.join(bin, name), 0o755)
}
await fake('codex', 'process.exit(1)')
await fake(
  'claude',
  `
if (process.argv[2] === 'auth') {
  console.log(JSON.stringify({ loggedIn: true }))
  process.exit()
}
const say = (e) => console.log(JSON.stringify(e))
const text = (t) => {
  say({ type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text', text: '' } } })
  say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } })
}
let input = ''
process.stdin.on('data', (d) => (input += d)).on('end', () => {
  say({ type: 'system', subtype: 'init', session_id: 's1' })
  if (input.endsWith('wait')) {
    text('Waiting')
    return setInterval(() => {}, 1000)
  }
  if (input.endsWith('look')) {
    const { url } = JSON.parse(process.argv[process.argv.indexOf('--mcp-config') + 1]).mcpServers.protoling
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + process.env.PROTOLING_TOKEN },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'screenshot', arguments: { project: 'desktop-check', design: 'calm' } } }),
    }).then((r) => r.json()).then(({ result }) => {
      const png = Buffer.from(result.content[0].data ?? '', 'base64')
      require('node:fs').writeFileSync(process.env.PROTOLING_SNAPS + '/agent-screenshot.png', png)
      text('Saw ' + png.readUInt32BE(16) / png.readUInt32BE(20))
      say({ type: 'result', is_error: false })
    })
  }
  say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/x/projects/orbit/project.json' } }] } })
  say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] } })
  text('Resumed: ' + process.argv.includes('s1') + '. **' + (input.match(/looking at: (.*)/)?.[1] ?? 'no screen') + '**')
  say({ type: 'result', is_error: false })
})
`,
)

// `bun run check:desktop <Protoling.app>` checks a built app instead.
const built = process.argv[2] && path.resolve(process.argv[2], 'Contents')
const workspace = path.join(userData, 'Protoling')
if (built) {
  const source = path.join(built, 'Resources', 'app')
  const { build } = JSON.parse(await readFile(path.join(source, 'package.json'), 'utf8'))
  await prepareWorkspace(source, workspace, build)
}
const sketches = path.resolve(built ? workspace : '.', 'projects', 'desktop-check')
const design = (name: string, html: string) =>
  writeFile(path.join(sketches, 'designs', `${name}.html`), html)
await rm(sketches, { recursive: true, force: true })
await mkdir(path.join(sketches, 'designs'), { recursive: true })
await writeFile(path.join(sketches, 'project.json'), '{ "name": "Sketches" }')
await design(
  'calm',
  `<title>Calm</title>
<body style="margin:0;font:600 34px system-ui;padding:80px 24px;background:#eef1ea">Calm
<script>try { parent.document.title = 'escaped' } catch {}</script>`,
)

const app = await _electron.launch({
  executablePath: built
    ? path.join(built, 'MacOS', 'Protoling')
    : (electronPath as unknown as string),
  args: built ? [] : ['.'],
  // Follow the real system theme; the driver pretends it's light otherwise.
  colorScheme: null,
  env: {
    ...(process.env as Record<string, string>),
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    PROTOLING_PORT: '4990',
    PROTOLING_USER_DATA: userData,
    PROTOLING_WORKSPACE: workspace,
    PROTOLING_SNAPS: path.resolve('snaps'),
  },
})
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? '✓' : '✗'} ${name}`)
  if (!ok) process.exitCode = 1
}

try {
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.getByText('Orbit').first().waitFor()
  check('projects load', true)
  check(
    'page has no Node access',
    await page.evaluate(() => {
      // TanStack defines a bare `process.env`; only Node's has versions.
      const w = window as { require?: unknown; process?: { versions?: unknown } }
      return !w.require && !w.process?.versions
    }),
  )

  const shoot = async (name: string) => {
    await page.waitForTimeout(1500)
    const file = `snaps/desktop-${name}.png`
    const id = await app.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].getMediaSourceId().split(':')[1],
    )
    try {
      execFileSync('screencapture', ['-x', '-o', `-l${id}`, file], { stdio: 'ignore' })
    } catch {
      await page.screenshot({ path: file })
    }
  }
  const menuClick = (id: string) =>
    app.evaluate(
      ({ Menu }, item) => Menu.getApplicationMenu()?.getMenuItemById(item)?.click(),
      id,
    )
  const menuItem = (id: string) =>
    app.evaluate(({ Menu }, item) => {
      const found = Menu.getApplicationMenu()?.getMenuItemById(item)
      return { checked: found?.checked, enabled: found?.enabled }
    }, id)
  const themesAgree = async () => {
    const native = await app.evaluate(
      ({ nativeTheme }) => nativeTheme.shouldUseDarkColors,
    )
    const inPage = await page.evaluate(() =>
      document.documentElement.classList.contains('dark'),
    )
    return native === inPage
  }
  check('system theme matches in the page and the window', await themesAgree())
  await menuClick('theme-light')
  await page.waitForTimeout(300)
  check('light theme matches too', await themesAgree())

  const sidebar = page.locator('.pl-sidebar')
  await app.evaluate(({ app }) => app.focus({ steal: true }))
  await shoot('project')
  check(
    'canvas zoom is off outside boards',
    (await menuItem('zoom-in')).enabled === false,
  )

  await sidebar.getByRole('link', { name: 'Play', exact: true }).click()
  const phone = page.frameLocator('iframe')
  await phone
    .getByText(/Make room/)
    .first()
    .waitFor()
  await sidebar.getByRole('link', { name: 'Today', exact: true }).click()
  await phone.getByText('Plan sprint').first().waitFor()
  check('choosing a screen in the sidebar plays it', true)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await phone
    .getByText(/Make room/)
    .first()
    .waitFor()
  await page.getByRole('button', { name: 'Forward', exact: true }).click()
  await phone.getByText('Plan sprint').first().waitFor()
  check('back and forward move the app too', true)
  await shoot('play')

  const chatPage = app.windows().find((w) => w.url().endsWith('/chat.html'))
  if (!chatPage) throw new Error('The chat view is missing')
  chatPage.on('pageerror', (e) => errors.push(e.message))
  check(
    'prototypes can’t reach the agents',
    (await page.evaluate(
      () => !JSON.stringify(Object.keys(window)).includes('protolingChat'),
    )) &&
      (await page.evaluate(
        () => !('chat' in (window as unknown as { protoling: object }).protoling),
      )),
  )
  check(
    'chat loads no prototype code',
    await chatPage.evaluate(
      () =>
        !performance
          .getEntriesByType('resource')
          .some((r) => r.name.includes('/projects/') || r.name.includes('routeTree')),
    ),
  )
  const pages = app.windows().length
  await app.evaluate(({ shell }) => {
    shell.openExternal = async () => {}
  })
  await chatPage.evaluate(() => {
    window.open('/orbit/today')
    location.href = '/orbit/today'
  })
  await chatPage.waitForTimeout(500)
  check(
    'the chat view never opens a prototype',
    chatPage.url().endsWith('/chat.html') && app.windows().length === pages,
  )
  // Playwright keeps waiting for the blocked navigation until the next one.
  await chatPage.reload()
  const chat = chatPage.getByRole('main', { name: 'Chat' })
  const message = chat.getByRole('textbox', { name: 'Message' })
  const ask = async (text: string) => {
    await message.fill(text)
    await message.press('Enter')
  }
  await ask('Hello')
  await chat.getByText('Resumed: false.').waitFor()
  check(
    'the agent knows which screen is open',
    await chat.locator('strong').getByText('Today').isVisible(),
  )
  check('its steps are shown', await chat.getByText('orbit/project.json').isVisible())
  await ask('Again')
  await chat.getByText('Resumed: true.').waitFor()
  check('a second message continues the conversation', true)
  await shoot('chat')
  await ask('wait')
  await chat.getByText('Waiting').waitFor()
  await chatPage.reload()
  await chat.getByText('Waiting').waitFor()
  check('a reply in progress survives a reload', true)
  await chat.getByRole('button', { name: 'Stop' }).click()
  await chat.getByText('Stopped.').waitFor()
  check('a reply can be stopped', true)
  await chat.getByRole('button', { name: 'New chat' }).click()
  await chat.getByText('What should change?').waitFor()
  check('a new chat starts empty', true)

  await page.getByRole('button', { name: 'Device' }).click()
  await page.getByRole('menuitem', { name: 'iPhone SE' }).click()
  await page.getByRole('button', { name: 'Device' }).getByText('iPhone SE').waitFor()
  check('the device menu changes the device', true)

  await menuClick('sidebar')
  await sidebar.waitFor({ state: 'detached' })
  await page.waitForTimeout(200)
  check('the menu bar hides the sidebar', (await menuItem('sidebar')).checked === false)
  await shoot('no-sidebar')
  await menuClick('sidebar')
  await sidebar.waitFor()

  const popup = app.waitForEvent('window')
  await page.evaluate(() => void window.open('/orbit/today', '_blank', 'noopener'))
  const preview = await popup
  await preview.getByText('Today').first().waitFor()
  check('a preview opens in its own window', true)
  check(
    'a preview has no bridge to the desktop app',
    await preview.evaluate(() => !('protoling' in window)),
  )
  await preview.close()

  await sidebar.getByRole('link', { name: 'All screens' }).click()
  await page.locator('.react-flow__node').first().waitFor()
  await shoot('board')
  const zoom = () =>
    page
      .locator('.react-flow__viewport')
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
  const before = await zoom()
  await menuClick('zoom-in')
  await page.waitForTimeout(400)
  check('the menu bar zooms the board', (await zoom()) > before)

  await page.locator('.react-flow__node').first().click({ button: 'right' })
  await page.waitForTimeout(300) // Let it finish opening before moving over it.
  await page.getByRole('menuitem', { name: 'Variant' }).hover()
  await page.getByRole('menuitem', { name: 'Soft spring' }).waitFor()
  await shoot('menu')
  await page.getByRole('menuitem', { name: 'Soft spring' }).click()
  await page
    .getByRole('button', { name: /Soft spring/ })
    .first()
    .waitFor()
  check('right-clicking a frame changes its variant', true)

  await sidebar.getByRole('link', { name: 'Sketches' }).click()
  await sidebar.getByRole('link', { name: 'Designs' }).click()
  const canvas = page.locator('.react-flow__node')
  await page.frameLocator('iframe[title="Calm"]').getByText('Calm').waitFor()
  check(
    'designs appear, kept apart from the page',
    (await canvas.count()) === 1 && (await page.title()) !== 'escaped',
  )
  await design('bold', '<title>Bold</title><h1>Bold</h1>')
  await page.frameLocator('iframe[title="Bold"]').getByText('Bold').waitFor()
  check('a new design appears as it’s made', (await canvas.count()) === 2)
  await page.waitForTimeout(700)

  const box = await canvas.first().boundingBox()
  if (!box) throw new Error('The design has no size')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 40, {
    steps: 5,
  })
  await page.mouse.up()
  await page.waitForTimeout(500)
  const layout = JSON.parse(
    await readFile(path.join(sketches, 'designs', 'layout.json'), 'utf8'),
  ) as Record<string, { x: number; y: number }>
  check(
    'moving a design saves where it is',
    layout.calm.x < 0 && layout.calm.y < 0 && 'bold' in layout,
  )
  check(
    'chat knows which design is selected',
    await chat.getByText('Calm', { exact: true }).isVisible(),
  )
  await shoot('designs')
  await ask('look')
  await chat.getByText(/Saw 0\.4/).waitFor()
  check('agents can look at a design', true)

  await menuClick('theme-dark')
  await page.waitForTimeout(300)
  check('dark theme matches too', await themesAgree())
  await shoot('designs-dark')
  await sidebar.getByRole('link', { name: 'Orbit' }).click()
  await shoot('project-dark')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('menuitem', { name: 'Appearance' }).waitFor()
  await shoot('settings-dark')
  await page.mouse.click(700, 20)
  await page.getByRole('menuitem', { name: 'Appearance' }).waitFor({ state: 'detached' })
  check('clicking the title bar closes a menu', true)

  const exposed = () =>
    page.evaluate(
      async () => (await (await fetch('/__protoling/meta')).json()).network.exposed,
    )
  check('closed to the network by default', (await exposed()) === false)
  const reloaded = page.waitForEvent('load')
  await menuClick('phone-access')
  await reloaded
  check('phone access can be turned on', (await exposed()) === true)

  check(`no page errors ${errors.join('; ')}`, errors.length === 0)
} finally {
  await app.close()
  await rm(userData, { recursive: true, force: true })
  await rm(sketches, { recursive: true, force: true })
}
