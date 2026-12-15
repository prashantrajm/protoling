import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import type { Design } from '@/lib/designs'
import { DesignFrame } from './DesignFrame'

const gap = 40
const padding = 28

/** The first few designs, on the project page. */
export function DesignsCard({
  project,
  designs,
}: {
  project: string
  designs: Design[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setBox(entry.contentRect))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const first = designs.slice(0, 3)
  const width = first.reduce((sum, d) => sum + d.width, gap * (first.length - 1))
  const height = Math.max(...first.map((d) => d.height))
  const scale = Math.max(
    0,
    Math.min((box.width - padding * 2) / width, (box.height - padding * 2) / height),
  )
  return (
    <div>
      <div className="relative aspect-[1.12] overflow-hidden rounded-lg border bg-canvas hover:border-brand has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand">
        <div
          ref={ref}
          inert
          className="pl-dots absolute inset-0 flex items-center justify-center"
          style={{ gap: gap * scale }}
        >
          {scale > 0 &&
            first.map((design) => (
              <div
                key={design.name}
                className="shrink-0 overflow-hidden shadow-[0_0_0_1px_var(--frame-border)]"
                style={{ width: design.width * scale, height: design.height * scale }}
              >
                <div
                  className="origin-top-left"
                  style={{
                    width: design.width,
                    height: design.height,
                    transform: `scale(${scale})`,
                  }}
                >
                  <DesignFrame project={project} design={design} />
                </div>
              </div>
            ))}
        </div>
        <Link
          to="/p/$project/designs"
          params={{ project }}
          className="absolute inset-0 outline-none"
          aria-label="Open Designs"
        />
      </div>
      <p className="mt-2 font-medium">Designs</p>
      <p className="text-[12px] text-muted-foreground">
        {designs.length} {designs.length === 1 ? 'design' : 'designs'}
      </p>
    </div>
  )
}
