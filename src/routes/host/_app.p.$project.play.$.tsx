import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { ChevronDown, ExternalLink, Link2, Maximize, Minimize, Share } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { VariantSwitcher } from '@/components/preview/VariantSwitcher'
import { MenuButton } from '@/components/shell/Menu'
import { PlaybackTools } from '@/components/shell/PlaybackTools'
import {
  ToolButton,
  Toolbar,
  ToolSeparator,
  toolButton,
} from '@/components/shell/Toolbar'
import { type FromApp, readMessage, type ScreenSnapshot, type ToApp } from '@/lib/bridge'
import { screenContext, useChatContext } from '@/lib/chat'
import { desktop } from '@/lib/desktop'
import { deviceIds, devices, getDevice } from '@/lib/devices'
import { useEditor, useTimeScale } from '@/lib/editor'
import { handoffEntry } from '@/lib/handoff-menu'
import { appPath, copyPreviewLink, openPreview } from '@/lib/preview-link'
import { cn } from '@/lib/utils'
import { findProject, useProjectEntry, useWorkspace } from '@/lib/workspace/store'

/**
 * Play: the whole app running on a phone frame. The app is an iframe at the
 * exact device size, so its viewport, history and fixed positioning behave
 * as on a phone. The page URL follows the app, so any state is a link.
 */
export const Route = createFileRoute('/_app/p/$project/play/$')({
  beforeLoad: ({ params }) => {
    const entry = findProject(useWorkspace.getState().projects, params.project)
    if (!entry?.hasApp) throw notFound()
  },
  // A different project is a different app: start over.
  component: () => <PlayPage key={Route.useParams().project} />,
})

function PlayPage() {
  const { project, _splat } = Route.useParams()
  const entry = useProjectEntry(project)
  const navigate = useNavigate()
  const iframe = useRef<HTMLIFrameElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<ScreenSnapshot | null>(null)
  const [deviceId, setDeviceId] = useState(entry?.project?.device ?? 'iphone-17-pro')
  const [scale, setScale] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)

  const timeScale = useTimeScale()
  const toggleSlowMotion = useEditor((s) => s.toggleSlowMotion)
  const replayAll = useEditor((s) => s.replayAll)
  const replayTick = useEditor((s) => s.replayTick)
  const device = getDevice(deviceId)

  // The iframe loads once; after that the app navigates itself and reports back.
  const [src] = useState(() => `/${project}/${_splat ?? ''}${window.location.search}`)

  const send = useCallback((message: ToApp) => {
    iframe.current?.contentWindow?.postMessage(message, window.location.origin)
  }, [])

  useEffect(() => {
    if (ready) send({ type: 'pl:settings', timeScale, device: deviceId })
  }, [ready, send, timeScale, deviceId])

  // Where the app last said it was. If the page URL moves somewhere else (the
  // sidebar, search, back), take the app there.
  const reported = useRef<string | null>(null)
  useEffect(() => {
    const inside = _splat ?? ''
    if (reported.current === null || reported.current === inside) return
    reported.current = inside
    send({ type: 'pl:navigate', href: appPath(project, inside, window.location.search) })
  }, [_splat, project, send])

  const firstTick = useRef(replayTick)
  useEffect(() => {
    if (replayTick !== firstTick.current) send({ type: 'pl:replay' })
  }, [replayTick, send])

  const backToProject = useCallback(
    () => navigate({ to: '/p/$project', params: { project } }),
    [navigate, project],
  )
  const chooseVariant = useCallback(
    (id: string) => screen && send({ type: 'pl:variant', key: screen.key, id }),
    [screen, send],
  )

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const message = readMessage<FromApp>(event)
      if (!message) return
      if (message.type === 'pl:ready') setReady(true)
      if (message.type === 'pl:state') {
        setScreen(message.screen)
        // Mirror the app's location in the page URL, so it can be shared.
        const url = new URL(message.href, window.location.origin)
        const inside = url.pathname.replace(new RegExp(`^/${project}/?`), '')
        reported.current = inside
        if (inside !== (_splat ?? '') || url.search !== window.location.search) {
          void navigate({
            to: '/p/$project/play/$',
            params: { project, _splat: inside },
            search: Object.fromEntries(url.searchParams) as never,
            replace: true,
          })
        }
      }
      if (message.type === 'pl:key') {
        const { key } = message
        if (key === 'r') replayAll()
        else if (key === 's') toggleSlowMotion()
        else if (key === 'escape') void backToProject()
        else if (/^[1-9]$/.test(key) && screen) {
          const option = screen.variants[Number(key) - 1]
          if (option) chooseVariant(option.id)
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [
    project,
    _splat,
    navigate,
    replayAll,
    toggleSlowMotion,
    backToProject,
    screen,
    chooseVariant,
  ])

  useHotkeys('escape', () => void backToProject(), { enabled: !fullscreen }, [
    backToProject,
    fullscreen,
  ])
  useHotkeys(
    '1,2,3,4,5,6,7,8,9',
    (e) => {
      const option = screen?.variants[Number(e.key) - 1]
      if (option) chooseVariant(option.id)
    },
    [screen, chooseVariant],
  )

  // Fit the phone, never past 1:1. Leave room for the label row.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const observer = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setScale(Math.min(1, (height - 80) / device.height, (width - 48) / device.width))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [device.height, device.width])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const name = entry?.project?.name ?? project
  useChatContext(project, screenContext(project, screen))

  return (
    <div className="flex h-full">
      <Toolbar title={screen?.name ?? name} detail={screen ? name : undefined}>
        <MenuButton
          label="Device"
          align="end"
          className={cn(toolButton, 'flex items-center gap-1 px-2')}
          entries={() =>
            deviceIds.map((id) => ({
              label: devices[id].name,
              checked: id === deviceId,
              onSelect: () => setDeviceId(id),
            }))
          }
        >
          {device.name}
          <ChevronDown className="size-3.5!" />
        </MenuButton>
        <ToolSeparator />
        <PlaybackTools />
        <MenuButton
          label="Share preview"
          align="end"
          className={toolButton}
          entries={() => {
            // Read when it opens: the screen and variant on the phone right now.
            const path = appPath(project, _splat ?? '', window.location.search)
            return [
              {
                label: 'Copy preview link',
                icon: Link2,
                onSelect: () => void copyPreviewLink(path),
              },
              {
                label: 'Open preview',
                icon: ExternalLink,
                onSelect: () => openPreview(path),
              },
              ...handoffEntry(screen),
            ]
          }}
        >
          <Share />
        </MenuButton>
        {!desktop && (
          <ToolButton
            label={fullscreen ? 'Exit full screen' : 'Full screen'}
            onClick={() =>
              fullscreen
                ? void document.exitFullscreen()
                : void document.documentElement.requestFullscreen()
            }
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </ToolButton>
        )}
      </Toolbar>
      <div className="flex min-w-0 flex-1 flex-col bg-canvas">
        <div ref={stage} className="flex min-h-0 flex-1 items-center justify-center">
          <div style={{ width: device.width * scale }}>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="font-medium text-frame-label">{screen?.name ?? name}</span>
              {screen && (
                <VariantSwitcher
                  options={screen.variants}
                  value={screen.variantId}
                  align="end"
                  onChange={chooseVariant}
                />
              )}
            </div>
            <div
              className="overflow-hidden shadow-[0_0_0_1px_var(--frame-border),0_12px_40px_rgba(0,0,0,0.08)]"
              style={{
                width: device.width * scale,
                height: device.height * scale,
                borderRadius: device.radius * scale,
              }}
            >
              <iframe
                ref={iframe}
                src={src}
                title={`${name} running on ${device.name}`}
                className="block origin-top-left border-0"
                style={{
                  width: device.width,
                  height: device.height,
                  transform: `scale(${scale})`,
                  // Solid, so it hides nothing. It makes the browser draw the app
                  // as one layer; otherwise blurs bleed past the corners.
                  maskImage: 'linear-gradient(#000, #000)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
