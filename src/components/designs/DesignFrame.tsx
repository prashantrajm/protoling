import { useState } from 'react'
import { type Design, designUrl } from '@/lib/designs'

// The old version stays until the new one has loaded, so it never flashes white.
export function DesignFrame({ project, design }: { project: string; design: Design }) {
  const url = designUrl(project, design)
  const [shown, setShown] = useState(url)
  return (
    <div className="relative size-full overflow-hidden bg-white">
      {[...new Set([shown, url])].map((src) => (
        <iframe
          key={src}
          src={src}
          title={design.title}
          sandbox="allow-scripts"
          tabIndex={-1}
          onLoad={() => src === url && setShown(src)}
          className="pointer-events-none absolute inset-0 size-full border-0"
          style={{ opacity: src === shown ? 1 : 0 }}
        />
      ))}
    </div>
  )
}
