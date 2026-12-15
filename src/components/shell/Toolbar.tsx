import { createContext, type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useOverlayPadding } from '@/lib/overlay'
import { cn } from '@/lib/utils'

/** Where the open page's title and controls go in the window's title bar. */
export const ToolbarSlot = createContext<HTMLElement | null>(null)

export function Toolbar({
  title,
  detail,
  children,
}: {
  title: string
  detail?: string
  children?: ReactNode
}) {
  const slot = useContext(ToolbarSlot)
  if (!slot) return null
  return createPortal(
    <>
      <h1 className="min-w-0 truncate text-[13px] font-semibold">
        {title}
        {detail && (
          <span className="ml-2 font-normal text-muted-foreground">{detail}</span>
        )}
      </h1>
      <div className="ml-auto flex shrink-0 items-center gap-0.5">{children}</div>
    </>,
    slot,
  )
}

export const toolButton =
  'grid h-7 min-w-7 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.07] hover:text-foreground active:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-brand disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4'

export function ToolButton({
  label,
  shortcut,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string
  shortcut?: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  const padding = useOverlayPadding()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          className={cn(toolButton, active && 'bg-foreground/[0.09] text-foreground')}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent collisionPadding={padding} className="flex items-center gap-2">
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  )
}

export function ToolSeparator() {
  return <span className="mx-1.5 h-4 w-px bg-border" aria-hidden />
}
