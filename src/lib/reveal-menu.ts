import { FolderSearch } from 'lucide-react'
import { desktop } from './desktop'
import type { MenuEntry } from './menu'

/** Only the desktop app can open a folder. */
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
