import { useCanGoBack, useLocation, useRouter } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, MessageCircle, PanelLeft } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useState } from 'react'
import { desktop, type PageState, useCommand } from '@/lib/desktop'
import { sidebarLimits, useEditor } from '@/lib/editor'
import { useOverlayPadding } from '@/lib/overlay'
import { AppSidebar } from './AppSidebar'
import { ChatSlot } from './ChatSlot'
import { ContextMenuHost } from './Menu'
import { ToolButton, ToolbarSlot } from './Toolbar'

/**
 * The window: sidebar and title bar on one surface, content in a raised panel. It stays mounted while you move
 * around; only the content, and what it puts in the title bar, changes.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const open = useEditor((s) => s.sidebarOpen)
  const width = useEditor((s) => s.sidebarWidth)
  const chatOpen = useEditor((s) => s.chatOpen)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useDesktopSync()
  const covered = useOverlayPadding().right - 8
  useEffect(() => {
    document.documentElement.style.setProperty('--pl-covered', `${covered}px`)
  }, [covered])

  return (
    <ToolbarSlot value={slot}>
      <div className="flex h-full bg-sidebar text-[13px]">
        {open && (
          <aside className="pl-sidebar relative flex shrink-0 flex-col" style={{ width }}>
            <div className="pl-titlebar pl-window-buttons flex h-11 shrink-0 items-center justify-end px-2">
              <NavigationTools />
            </div>
            <AppSidebar />
            <ResizeHandle />
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className={`pl-titlebar flex h-11 shrink-0 items-center gap-2 px-2 ${open ? '' : 'pl-window-buttons'}`}
          >
            {!open && <NavigationTools />}
            <div ref={setSlot} className="flex min-w-0 flex-1 items-center gap-3 pl-2" />
            {desktop && <ChatToggle />}
          </header>
          <main
            className={`mb-2 mr-2 min-h-0 flex-1 overflow-hidden rounded-xl border bg-background ${open ? '' : 'ml-2'}`}
          >
            {children}
          </main>
        </div>
        {desktop && chatOpen && <ChatSlot />}
      </div>
      <ContextMenuHost />
    </ToolbarSlot>
  )
}

function NavigationTools() {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const open = useEditor((s) => s.sidebarOpen)
  const toggle = useEditor((s) => s.toggleSidebar)
  return (
    <div className="flex items-center gap-0.5">
      <ToolButton label={open ? 'Hide sidebar' : 'Show sidebar'} onClick={toggle}>
        <PanelLeft />
      </ToolButton>
      <ToolButton
        label="Back"
        onClick={() => router.history.back()}
        disabled={!canGoBack}
      >
        <ChevronLeft />
      </ToolButton>
      <ToolButton label="Forward" onClick={() => router.history.forward()}>
        <ChevronRight />
      </ToolButton>
    </div>
  )
}

function ChatToggle() {
  const open = useEditor((s) => s.chatOpen)
  const toggle = useEditor((s) => s.toggleChat)
  return (
    <ToolButton label="Chat" shortcut="⌘J" onClick={toggle} active={open}>
      <MessageCircle />
    </ToolButton>
  )
}

function ResizeHandle() {
  const setWidth = useEditor((s) => s.setSidebarWidth)
  const drag = (event: PointerEvent) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) setWidth(event.clientX)
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: resizing is optional and pointer-only, as in other desktop apps
    <div
      className="absolute inset-y-0 -right-[3px] z-20 w-[6px] cursor-col-resize"
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onDoubleClick={() => setWidth(sidebarLimits.initial)}
    />
  )
}

/** Carries out menu bar items, and keeps their ticks in step with the page. */
function useDesktopSync() {
  const router = useRouter()
  const { pathname } = useLocation()
  const editor = useEditor()
  const { theme, slowMotion, sidebarOpen, chatOpen } = editor
  const view: PageState['view'] = /^\/p\/[^/]+\/play(\/|$)/.test(pathname)
    ? 'play'
    : /^\/p\/[^/]+\/(boards\/|designs$)/.test(pathname)
      ? 'board'
      : 'project'

  useEffect(() => {
    desktop?.setState({
      theme,
      slowMotion,
      sidebar: sidebarOpen,
      chat: chatOpen,
      view,
    })
  }, [theme, slowMotion, sidebarOpen, chatOpen, view])

  useEffect(
    () =>
      desktop?.onFullScreen((on) =>
        document.documentElement.classList.toggle('desktop-full-screen', on),
      ),
    [],
  )

  useCommand('search', () => editor.setCommandOpen(true))
  useCommand('back', () => router.history.back())
  useCommand('forward', () => router.history.forward())
  useCommand('replay', editor.replayAll)
  useCommand('slow-motion', editor.toggleSlowMotion)
  useCommand('phone', () => editor.setPhoneDialogOpen(true))
  useCommand('sidebar', editor.toggleSidebar)
  useCommand('chat', editor.toggleChat)
  useCommand('theme-light', () => editor.setTheme('light'))
  useCommand('theme-dark', () => editor.setTheme('dark'))
  useCommand('theme-system', () => editor.setTheme('system'))
}
