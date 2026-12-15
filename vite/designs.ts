import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { getDevice } from '../src/lib/devices.ts'

/**
 * Designs are plain HTML files in projects/<project>/designs/. Where they sit
 * on the canvas is in layout.json beside them. Files are the only truth, so
 * people, agents and the canvas can all change them.
 */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Design extends Box {
  /** File name without .html. */
  name: string
  title: string
  /** Changes when any file in the folder does, so it's shown again. */
  version: number
}

const slug = /^[a-z0-9][a-z0-9-]*$/
const gap = 80

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && slug.test(value)

export function designsFolder(root: string, project: string): string {
  if (!isSlug(project)) throw new Error(`Not a project: ${project}`)
  return path.join(root, 'projects', project, 'designs')
}

export function listDesigns(root: string, project: string): Design[] {
  const folder = designsFolder(root, project)
  let files: string[]
  try {
    files = readdirSync(folder)
  } catch {
    return []
  }
  const stats = new Map(files.map((file) => [file, statSync(path.join(folder, file))]))
  // Shared styles and images change every design that uses them.
  const shared = Math.max(
    0,
    ...files
      .filter((file) => !file.endsWith('.html') && file !== 'layout.json')
      .map((file) => stats.get(file)?.mtimeMs ?? 0),
  )
  const layout = readLayout(folder)
  const size = getDevice(projectDevice(root, project))

  const names = files
    .filter((file) => file.endsWith('.html') && isSlug(file.slice(0, -5)))
    .map((file) => file.slice(0, -5))
    // Oldest first, so a new design never moves the ones before it.
    .sort((a, b) => born(a) - born(b) || a.localeCompare(b))
  function born(name: string) {
    return stats.get(`${name}.html`)?.birthtimeMs ?? 0
  }

  // Anything without a place goes in a row to the right of the rest.
  const placed = names.flatMap((name) => (layout[name] ? [layout[name]] : []))
  let x = placed.length ? Math.max(...placed.map((b) => b.x + b.width)) + gap : 0
  const y = placed.length ? Math.min(...placed.map((b) => b.y)) : 0
  return names.map((name) => {
    let box = layout[name]
    if (!box) {
      box = { x, y, width: size.width, height: size.height }
      x += box.width + gap
    }
    const html = readFileSync(path.join(folder, `${name}.html`), 'utf8')
    const title = html.match(/<title[^>]*>([^<]*)</i)?.[1].trim()
    const edited = stats.get(`${name}.html`)?.mtimeMs ?? 0
    return { name, title: title || name, version: Math.max(edited, shared), ...box }
  })
}

/** Moves or resizes designs. Ignores names without a file and odd numbers. */
export function saveLayout(root: string, project: string, changes: unknown): void {
  const folder = designsFolder(root, project)
  const layout = readLayout(folder)
  const next: Record<string, Box> = {}
  for (const { name } of listDesigns(root, project)) {
    const changed = isRecord(changes) && Object.hasOwn(changes, name)
    const box = (changed && toBox(changes[name])) || layout[name]
    if (box) next[name] = box
  }
  const text = `${JSON.stringify(next, null, 2)}\n`
  if (Object.keys(next).length) writeFileSync(path.join(folder, 'layout.json'), text)
}

function readLayout(folder: string): Record<string, Box> {
  const layout: Record<string, Box> = {}
  try {
    const raw: unknown = JSON.parse(
      readFileSync(path.join(folder, 'layout.json'), 'utf8'),
    )
    if (!isRecord(raw)) return layout
    for (const [name, value] of Object.entries(raw)) {
      const box = toBox(value)
      if (box && isSlug(name)) layout[name] = box
    }
  } catch {
    // None yet, or someone is halfway through editing it.
  }
  return layout
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function toBox(value: unknown): Box | null {
  if (!isRecord(value)) return null
  const { x, y, width, height } = value
  if (![x, y, width, height].every(Number.isFinite)) return null
  const within = (n: unknown, min: number, max: number) =>
    Math.round(Math.min(max, Math.max(min, n as number)))
  return {
    x: within(x, -1e6, 1e6),
    y: within(y, -1e6, 1e6),
    width: within(width, 40, 8000),
    height: within(height, 40, 8000),
  }
}

export function projectDevice(root: string, project: string): string | undefined {
  try {
    const file = path.join(root, 'projects', project, 'project.json')
    return (JSON.parse(readFileSync(file, 'utf8')) as { device?: string }).device
  } catch {
    return undefined
  }
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

/** A file a design may load: one of the types above, inside its folder. */
export function readDesignFile(
  root: string,
  project: string,
  file: string,
): { type: string; body: Buffer } | null {
  const type = types[path.extname(file).toLowerCase()]
  if (!type || !isSlug(project) || file.split(/[\\/]/).some((p) => p.startsWith('.')))
    return null
  try {
    return { type, body: readFileSync(path.join(designsFolder(root, project), file)) }
  } catch {
    return null
  }
}
