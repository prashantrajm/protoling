import { type PointerEvent, useLayoutEffect, useRef } from 'react'
import { desktop } from '@/lib/desktop'
import { chatLimits, useEditor } from '@/lib/editor'

/**
 * Holds the space where the desktop app shows the chat. Chat is a separate
 * view on top of this page, so prototypes running here can't reach it.
 */
export function ChatSlot() {
  const width = useEditor((s) => s.chatWidth)
  const setWidth = useEditor((s) => s.setChatWidth)
  const booting = useEditor((s) => s.booting)
  const slot = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = slot.current
    if (!el || booting) return
    const report = () => {
      const { x, y, width, height } = el.getBoundingClientRect()
      desktop?.placeChat({ x, y, width, height })
    }
    // Its height follows the window; its position also follows its own width.
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', report)
      desktop?.placeChat(null)
    }
  }, [booting])

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      setWidth(window.innerWidth - 8 - event.clientX)
  }
  return (
    <div className="relative my-2 mr-2 shrink-0" style={{ width, maxWidth: '42vw' }}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: resizing is optional and pointer-only, as in other desktop apps */}
      <div
        className="absolute inset-y-0 -left-2 w-2 cursor-col-resize"
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={drag}
        onDoubleClick={() => setWidth(chatLimits.initial)}
      />
      <div ref={slot} className="h-full rounded-xl bg-background" />
    </div>
  )
}
