import { Code } from 'lucide-react'
import { toast } from 'sonner'
import type { ScreenSnapshot } from './bridge'
import type { MenuEntry } from './menu'
import { generateHandoff, handoffTargets } from './motion/handoff'

/** "Copy handoff ▸ SwiftUI…": a screen's motion as code for engineers. */
export function handoffEntry(screen: ScreenSnapshot | null | undefined): MenuEntry[] {
  if (!screen) return []
  // The screen's own tokens, plus how it's presented.
  const tokens = screen.transition
    ? { ...screen.tokens, present: screen.transition }
    : screen.tokens
  if (Object.keys(tokens).length === 0) return []
  const variant = screen.variants.find(
    (v) => v.id === screen.variantId && v.id !== 'default',
  )?.name
  return [
    {
      label: 'Copy handoff',
      icon: Code,
      submenu: handoffTargets.map(({ id, label }) => ({
        label,
        onSelect: async () => {
          const code = generateHandoff(id, tokens, { name: screen.name, variant })
          await navigator.clipboard.writeText(code)
          toast.success(`${label} motion code for ${screen.name} copied`)
        },
      })),
    },
  ]
}
