import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { packager } from '@electron/packager'

if (process.platform !== 'darwin') throw new Error('A DMG can only be built on a Mac.')

const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const step = (text: string) => console.log(`• ${text}`)

const release = path.resolve('release')
const work = path.join(release, 'work')
const stage = path.join(work, 'app')
rmSync(work, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const changed = run('git', 'status', '--porcelain').trim() !== ''
const commit = run('git', 'rev-parse', '--short', 'HEAD').trim() + (changed ? '+' : '')
step(`Protoling ${pkg.version} (${commit})${changed ? ', with uncommitted changes' : ''}`)

const skip =
  /^(\.github|\.vscode|docs|vercel\.json|scripts\/(dmg|check-desktop)\.ts|.*\.test\.ts|vitest\.config\.ts)/
for (const file of run('git', 'ls-files', '-z').split('\0'))
  if (file && !skip.test(file)) cpSync(file, path.join(stage, file))

step('Installing what the app needs')
const unused = /^(electron|@electron\/.*|vitest|jsdom|@testing-library\/.*)$/
for (const name of Object.keys(pkg.devDependencies))
  if (unused.test(name)) delete pkg.devDependencies[name]
pkg.build = `${pkg.version}-${commit}-${Date.now()}`
await writeFile(path.join(stage, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`)
// The app's own code needs Electron's types, which aren't in there.
const tsconfig = readFileSync('tsconfig.json', 'utf8')
await writeFile(
  path.join(stage, 'tsconfig.json'),
  tsconfig.replace(/"include": \[[^\]]*\]/, '"include": ["src", "projects"]'),
)
execFileSync('bun', ['install', '--silent'], { cwd: stage, stdio: 'inherit' })

step('Making the app')
const icon = makeIcon('public/brand/protoling-icon.png')
const shell = path.join(work, 'shell')
mkdirSync(shell)
await writeFile(
  path.join(shell, 'package.json'),
  JSON.stringify({ name: 'protoling', version: pkg.version, main: 'index.js' }),
)
await writeFile(path.join(shell, 'index.js'), '')
const electron = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8'))
const [built] = await packager({
  dir: shell,
  out: work,
  name: 'Protoling',
  appBundleId: 'app.protoling.desktop',
  appCategoryType: 'public.app-category.graphics-design',
  appVersion: pkg.version,
  buildVersion: pkg.version,
  electronVersion: electron.version,
  platform: 'darwin',
  arch: process.arch as 'arm64' | 'x64',
  asar: false,
  icon,
  quiet: true,
})
const bundle = path.join(built, 'Protoling.app')
const resources = path.join(bundle, 'Contents', 'Resources', 'app')
rmSync(resources, { recursive: true })
renameSync(stage, resources)

// Enough for this Mac. Other Macs also want a Developer ID and notarization.
run('codesign', '--force', '--deep', '--sign', '-', bundle)
run('codesign', '--verify', '--deep', '--strict', bundle)

step('Making the DMG')
const contents = path.join(work, 'dmg')
mkdirSync(contents)
renameSync(bundle, path.join(contents, 'Protoling.app'))
symlinkSync('/Applications', path.join(contents, 'Applications'))
const dmg = path.join(release, `Protoling-${pkg.version}-${process.arch}.dmg`)
run(
  'hdiutil',
  ...['create', '-volname', 'Protoling', '-srcfolder', contents],
  ...['-fs', 'APFS', '-format', 'ULFO', '-ov', dmg],
)
rmSync(path.join(release, 'Protoling.app'), { recursive: true, force: true })
renameSync(path.join(contents, 'Protoling.app'), path.join(release, 'Protoling.app'))
rmSync(work, { recursive: true, force: true })
step(path.relative('.', dmg))

function makeIcon(image: string): string {
  const set = path.join(work, 'icon.iconset')
  mkdirSync(set)
  const padded = path.join(work, 'icon.png')
  // macOS icons leave a tenth of the canvas empty on every side.
  run('sips', '-z', '412', '412', image, '--out', padded)
  run('sips', '-p', '512', '512', padded)
  for (const size of [16, 32, 128, 256])
    for (const scale of [1, 2]) {
      const name = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`
      const pixels = String(size * scale)
      run('sips', '-z', pixels, pixels, padded, '--out', path.join(set, name))
    }
  const icon = path.join(work, 'icon.icns')
  run('iconutil', '-c', 'icns', set, '-o', icon)
  return icon
}
