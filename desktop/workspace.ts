import { constants, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'

interface Marker {
  build: string | null
  entries: string[]
}

const yours = new Set(['projects', 'protoling.config.ts'])
const markerName = '.protoling'

// The installed app can't be written to, but Vite, the router and the agents
// need a folder they can write in. Updates replace everything except `yours`.
export async function prepareWorkspace(
  source: string,
  wanted: string,
  build: string,
  onCopy?: () => void,
): Promise<string> {
  const folder = available(wanted)
  const before = readMarker(folder)
  if (before?.build === build) return folder
  onCopy?.()

  const entries = (await readdir(source)).filter((name) => !yours.has(name))
  const old = before?.entries ?? []
  await mkdir(folder, { recursive: true })
  // An interrupted copy has no build, so the next start does it again.
  writeMarker(folder, { build: null, entries: [...new Set([...old, ...entries])] })

  for (const name of old)
    if (!yours.has(name) && path.basename(name) === name)
      await rm(path.join(folder, name), { recursive: true, force: true })
  for (const name of [...entries, ...yours]) {
    const target = path.join(folder, name)
    if (yours.has(name) && existsSync(target)) continue
    await cp(path.join(source, name), target, {
      recursive: true,
      verbatimSymlinks: true,
      mode: constants.COPYFILE_FICLONE,
    })
  }
  writeMarker(folder, { build, entries })
  return folder
}

// Never takes over a folder Protoling didn't make.
function available(wanted: string): string {
  for (let n = 1; ; n++) {
    const folder = n === 1 ? wanted : `${wanted} ${n}`
    if (!existsSync(folder) || readMarker(folder)) return folder
  }
}

function readMarker(folder: string): Marker | null {
  try {
    return JSON.parse(readFileSync(path.join(folder, markerName), 'utf8')) as Marker
  } catch {
    return null
  }
}

function writeMarker(folder: string, marker: Marker) {
  writeFileSync(path.join(folder, markerName), JSON.stringify(marker))
}
