import type { LucideIcon } from 'lucide-react'
import { create } from 'zustand'

export type MenuEntry =
  | 'separator'
  | {
      label: string
      icon?: LucideIcon
      /** Shown on the right, e.g. "⌘K". The key itself is handled elsewhere. */
      shortcut?: string
      onSelect?: () => void
      checked?: boolean
      disabled?: boolean
      submenu?: MenuEntry[]
    }

/** The open right-click menu, if any. Drawn once, by ContextMenuHost. */
export const useContextMenu = create<{
  menu: { entries: MenuEntry[]; x: number; y: number } | null
  close: () => void
}>((set) => ({ menu: null, close: () => set({ menu: null }) }))
