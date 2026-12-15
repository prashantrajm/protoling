import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

export const reservedNames = new Set([
  'p',
  'assets',
  'src',
  'projects',
  'public',
  'node_modules',
  '__protoling',
])

const slug = /^[a-z0-9][a-z0-9-]*$/

export function discoverProjects(root: string): string[] {
  const dir = path.join(root, 'projects')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => existsSync(path.join(dir, name, 'app', 'route.tsx')))
    .map((name) => {
      if (!slug.test(name)) {
        throw new Error(
          `[protoling] Project folder "${name}" must be lowercase letters, digits and dashes.`,
        )
      }
      if (reservedNames.has(name)) {
        throw new Error(
          `[protoling] "${name}" is reserved by Protoling. Rename projects/${name}.`,
        )
      }
      return name
    })
    .sort()
}
