import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { listDesigns, readDesignFile, saveLayout } from './designs'

let root: string
let folder: string
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'designs-'))
  folder = path.join(root, 'projects', 'orbit', 'designs')
  mkdirSync(folder, { recursive: true })
})
const write = (file: string, text = '') => writeFileSync(path.join(folder, file), text)

test('lists HTML files with their titles', () => {
  write('home.html', '<title>Home, calm</title>')
  write('plain.html')
  write('Not A Slug.html')
  expect(
    listDesigns(root, 'orbit')
      .map((d) => d.title)
      .sort(),
  ).toEqual(['Home, calm', 'plain'])
  expect(listDesigns(root, 'missing')).toEqual([])
})

test('new designs go beside placed ones without overlapping', () => {
  write('a.html')
  write('b.html')
  write('c.html')
  saveLayout(root, 'orbit', { a: { x: 10, y: 50, width: 800, height: 600 } })
  const [first, second] = listDesigns(root, 'orbit').filter((d) => d.name !== 'a')
  expect(first).toMatchObject({ x: 890, y: 50 })
  expect(second.x).toBeGreaterThan(first.x + first.width)
})

test('layout keeps other designs and refuses nonsense', () => {
  write('a.html')
  write('b.html')
  const box = { x: 1, y: 2, width: 300, height: 400 }
  saveLayout(root, 'orbit', { a: box, gone: box })
  saveLayout(root, 'orbit', { a: { x: 'no' }, b: box })
  expect(JSON.parse(readFileSync(path.join(folder, 'layout.json'), 'utf8'))).toEqual({
    a: box,
    b: box,
  })
  expect(() => saveLayout(root, '../orbit', { a: box })).toThrow()
})

test('serves only known files inside the folder', () => {
  write('home.html', 'hi')
  writeFileSync(path.join(root, 'projects', 'orbit', 'secret.html'), 'no')
  write('notes.txt', 'no')
  expect(readDesignFile(root, 'orbit', 'home.html')?.body.toString()).toBe('hi')
  expect(readDesignFile(root, 'orbit', '../secret.html')).toBeNull()
  expect(readDesignFile(root, 'orbit', 'notes.txt')).toBeNull()
  expect(readDesignFile(root, '..', 'home.html')).toBeNull()
})
