import { useEffect, useState } from 'react'
import type { Design } from '../../vite/designs.ts'

export type { Box, Design } from '../../vite/designs.ts'

const base = '/__protoling/designs'

export const designUrl = (project: string, { name, version }: Design) =>
  `${base}/${project}/${name}.html?v=${version}`

/** A project's designs, updated as their files change. Null until loaded. */
export function useDesigns(project: string): Design[] | null {
  const [designs, setDesigns] = useState<Design[] | null>(null)
  useEffect(() => {
    let latest = 0
    const load = async () => {
      const request = ++latest
      const response = await fetch(`${base}/${project}`).catch(() => null)
      const next = response?.ok ? ((await response.json()) as Design[]) : null
      if (request === latest && next) setDesigns(next)
    }
    const onChange = (changed: string) => {
      if (changed === project) void load()
    }
    setDesigns(null)
    void load()
    import.meta.hot?.on('protoling:designs', onChange)
    return () => {
      latest = -1
      import.meta.hot?.off('protoling:designs', onChange)
    }
  }, [project])
  return designs
}
