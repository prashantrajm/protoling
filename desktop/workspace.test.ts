// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { prepareWorkspace } from './workspace'

let source: string
let wanted: string
const write = (file: string, text: string) => {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const read = (file: string) => readFileSync(path.join(wanted, file), 'utf8')

beforeEach(() => {
  const dir = mkdtempSync(path.join(tmpdir(), 'workspace-'))
  source = path.join(dir, 'app')
  wanted = path.join(dir, 'Protoling')
  write(path.join(source, 'src/a.ts'), 'one')
  write(path.join(source, 'old.ts'), 'old')
  write(path.join(source, 'protoling.config.ts'), 'default')
  write(path.join(source, 'projects/orbit/project.json'), 'example')
})

test('an update replaces the app but keeps your work', async () => {
  expect(await prepareWorkspace(source, wanted, '1')).toBe(wanted)
  expect(read('projects/orbit/project.json')).toBe('example')
  write(path.join(wanted, 'projects/orbit/project.json'), 'mine')
  write(path.join(wanted, 'projects/new/project.json'), 'mine')
  write(path.join(wanted, 'protoling.config.ts'), 'mine')
  write(path.join(wanted, 'notes.txt'), 'mine')

  write(path.join(source, 'src/a.ts'), 'two')
  rmSync(path.join(source, 'old.ts'))
  await prepareWorkspace(source, wanted, '2')
  expect(read('src/a.ts')).toBe('two')
  expect(existsSync(path.join(wanted, 'old.ts'))).toBe(false)
  for (const file of [
    'projects/orbit/project.json',
    'projects/new/project.json',
    'protoling.config.ts',
    'notes.txt',
  ])
    expect(read(file)).toBe('mine')
})

test('does nothing when already up to date, and retries when interrupted', async () => {
  await prepareWorkspace(source, wanted, '1')
  write(path.join(wanted, 'src/a.ts'), 'edited')
  await prepareWorkspace(source, wanted, '1')
  expect(read('src/a.ts')).toBe('edited')
  write(path.join(wanted, '.protoling'), '{"build":null,"entries":["src"]}')
  await prepareWorkspace(source, wanted, '1')
  expect(read('src/a.ts')).toBe('one')
})

test('leaves a folder it did not make alone', async () => {
  write(path.join(wanted, 'src/a.ts'), 'someone else')
  expect(await prepareWorkspace(source, wanted, '1')).toBe(`${wanted} 2`)
  expect(read('src/a.ts')).toBe('someone else')
})
