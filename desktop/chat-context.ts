import type { ChatContext } from './api.ts'

/**
 * The page says what's on screen, but prototypes run in that page too. So
 * treat it as a hint: short single-line labels, never instructions.
 */
export function cleanContext(value: unknown): ChatContext {
  const raw = (value ?? {}) as Record<string, unknown>
  const label = (key: string) => {
    const text = raw[key]
    if (typeof text !== 'string') return undefined
    const clean = text
      .replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, ' ')
      .trim()
      .slice(0, 80)
    return clean || undefined
  }
  const project = label('project')
  if (!project || !/^[a-z0-9][a-z0-9-]*$/.test(project)) return {}
  const file = typeof raw.file === 'string' ? raw.file : ''
  const inside = file.startsWith(`projects/${project}/`) && !file.includes('..')
  return {
    project,
    name: label('name'),
    board: label('board'),
    screen: label('screen'),
    design: label('design'),
    variant: label('variant'),
    file: inside && /^[\w./$()[\]-]{1,200}$/.test(file) ? file : undefined,
  }
}
