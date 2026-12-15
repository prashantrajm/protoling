// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { startTools, type ToolServer } from './tools'

let tools: ToolServer
let calm: string
const screenshot = vi.fn(async () => ({ image: 'cG5n', errors: ['Oops'] }))

beforeEach(async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'tools-'))
  const project = path.join(root, 'projects', 'orbit')
  mkdirSync(path.join(project, 'designs'), { recursive: true })
  mkdirSync(path.join(project, 'app'))
  writeFileSync(path.join(project, 'app', 'route.tsx'), '')
  calm = path.join(project, 'designs', 'calm.html')
  writeFileSync(calm, '<title>Calm</title>')
  tools = await startTools({
    root,
    origin: () => 'http://localhost:4870',
    screenshot,
    trash: async (file) => rmSync(file),
  })
})

const post = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(tools.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${tools.token}`,
      ...headers,
    },
    body: JSON.stringify(body),
  })
const call = async (name: string, args: object) => {
  const body = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args },
  }
  return (await (await post(body)).json()).result
}

test('only answers agents with the token', async () => {
  const body = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
  expect((await post(body)).status).toBe(200)
  expect((await post(body, { Authorization: 'Bearer nope' })).status).toBe(401)
  expect((await post(body, { Origin: 'http://localhost:4870' })).status).toBe(401)
})

test('places, lists and deletes designs', async () => {
  await call('place_design', { project: 'orbit', design: 'calm', x: 500, width: 900 })
  const { content } = await call('list_designs', { project: 'orbit' })
  expect(JSON.parse(content[0].text)).toMatchObject([
    { name: 'calm', title: 'Calm', x: 500, y: 0, width: 900 },
  ])
  const missing = await call('delete_design', { project: 'orbit', design: '../calm' })
  expect(missing.isError).toBe(true)
  await call('delete_design', { project: 'orbit', design: 'calm' })
  expect(existsSync(calm)).toBe(false)
})

test('screenshots designs and prototypes, and nothing else', async () => {
  const shot = await call('screenshot', { project: 'orbit', design: 'calm' })
  expect(shot.content).toMatchObject([{ type: 'image' }, { text: 'Errors:\nOops' }])
  await call('screenshot', { project: 'orbit', path: '/orbit/today?v=today:soft' })
  expect(screenshot).toHaveBeenLastCalledWith(
    'http://localhost:4870/orbit/today?v=today:soft',
    { width: 402, height: 874 },
    800,
  )
  screenshot.mockClear()
  for (const address of ['https://example.com/orbit', '/p/orbit', '/orbit/../p/orbit'])
    expect((await call('screenshot', { project: 'orbit', path: address })).isError).toBe(
      true,
    )
  expect(screenshot).not.toHaveBeenCalled()
})
