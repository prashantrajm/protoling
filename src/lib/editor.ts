import { create } from 'zustand'

/**
 * Editor preferences and playback controls, shared by every surface.
 * Theme is persisted; index.html applies it before first paint.
 */

export type Theme = 'light' | 'dark' | 'system'

const themeKey = 'protoling:theme'
/** How much slower slow motion runs. */
export const slowMotionFactor = 4

interface EditorState {
  theme: Theme
  setTheme: (theme: Theme) => void
  slowMotion: boolean
  toggleSlowMotion: () => void
  /** Bumped to replay every visible screen. */
  replayTick: number
  replayAll: () => void
  sidebarOpen: boolean
  toggleSidebar: () => void
  sidebarWidth: number
  setSidebarWidth: (width: number) => void
  chatOpen: boolean
  toggleChat: () => void
  chatWidth: number
  setChatWidth: (width: number) => void
  /** The opening animation is still covering the window. */
  booting: boolean
  setBooting: (booting: boolean) => void
  commandOpen: boolean
  setCommandOpen: (open: boolean) => void
  phoneDialogOpen: boolean
  setPhoneDialogOpen: (open: boolean) => void
}

function readTheme(): Theme {
  if (typeof localStorage === 'undefined') return 'system'
  const saved = localStorage.getItem(themeKey)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

const layoutKey = 'protoling:layout'
export const sidebarLimits = { min: 180, max: 380, initial: 232 }
export const chatLimits = { min: 280, max: 620, initial: 360 }

interface Layout {
  sidebarOpen: boolean
  sidebarWidth: number
  chatOpen: boolean
  chatWidth: number
}

function clamp(width: number, limits: { min: number; max: number }): number {
  return Math.min(limits.max, Math.max(limits.min, Math.round(width)))
}

function readLayout(): Layout {
  let saved: Partial<Layout> = {}
  try {
    saved = JSON.parse(localStorage.getItem(layoutKey) ?? '{}') as Partial<Layout>
  } catch {
    // Unreadable or unavailable: start from the defaults.
  }
  return {
    sidebarOpen: saved.sidebarOpen !== false,
    sidebarWidth: clamp(
      Number(saved.sidebarWidth) || sidebarLimits.initial,
      sidebarLimits,
    ),
    chatOpen: saved.chatOpen !== false,
    chatWidth: clamp(Number(saved.chatWidth) || chatLimits.initial, chatLimits),
  }
}

const darkQuery =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function resolvedTheme(theme: Theme): 'light' | 'dark' {
  if (theme === 'system') return darkQuery?.matches ? 'dark' : 'light'
  return theme
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', resolvedTheme(theme) === 'dark')
}

export const useEditor = create<EditorState>((set, get) => ({
  theme: readTheme(),
  setTheme: (theme) => {
    if (theme === 'system') localStorage.removeItem(themeKey)
    else localStorage.setItem(themeKey, theme)
    applyTheme(theme)
    set({ theme })
  },
  slowMotion: false,
  toggleSlowMotion: () => set({ slowMotion: !get().slowMotion }),
  replayTick: 0,
  replayAll: () => set({ replayTick: get().replayTick + 1 }),
  ...readLayout(),
  toggleSidebar: () => set({ sidebarOpen: !get().sidebarOpen }),
  setSidebarWidth: (width) => set({ sidebarWidth: clamp(width, sidebarLimits) }),
  toggleChat: () => set({ chatOpen: !get().chatOpen }),
  setChatWidth: (width) => set({ chatWidth: clamp(width, chatLimits) }),
  booting: false,
  setBooting: (booting) => set({ booting }),
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  phoneDialogOpen: false,
  setPhoneDialogOpen: (phoneDialogOpen) => set({ phoneDialogOpen }),
}))

useEditor.subscribe((state, before) => {
  const { sidebarOpen, sidebarWidth, chatOpen, chatWidth } = state
  if (
    sidebarOpen === before.sidebarOpen &&
    sidebarWidth === before.sidebarWidth &&
    chatOpen === before.chatOpen &&
    chatWidth === before.chatWidth
  )
    return
  const layout: Layout = { sidebarOpen, sidebarWidth, chatOpen, chatWidth }
  localStorage.setItem(layoutKey, JSON.stringify(layout))
})

darkQuery?.addEventListener('change', () => {
  if (useEditor.getState().theme === 'system') applyTheme('system')
})

export function useTimeScale(): number {
  return useEditor((s) => (s.slowMotion ? slowMotionFactor : 1))
}

/** Follows the OS "reduce motion" setting. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}
