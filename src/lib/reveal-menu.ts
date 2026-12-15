import { FolderSearch } from 'lucide-react'
import { desktop } from './desktop'
import type { MenuEntry } from './menu'

export function revealEntries(path: string): MenuEntry[] {
  if (!desktop) return []
  return [
    {
      label: /Mac/.test(navigator.platform) ? 'Show in Finder' : 'Show in folder',
      icon: FolderSearch,
      onSelect: () => desktop?.reveal(path),
    },
  ]
}
