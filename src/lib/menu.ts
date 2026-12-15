import type { LucideIcon } from 'lucide-react'
import { create } from 'zustand'

export type MenuEntry =
  | 'separator'
  | {
      label: string
      icon?: LucideIcon
      shortcut?: string
      onSelect?: () => void
      checked?: boolean
      disabled?: boolean
      submenu?: MenuEntry[]
    }

export const useContextMenu = create<{
  menu: { entries: MenuEntry[]; x: number; y: number } | null
  close: () => void
}>((set) => ({ menu: null, close: () => set({ menu: null }) }))
