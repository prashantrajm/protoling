import { Check } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { type MenuEntry, useContextMenu } from '@/lib/menu'
import { useOverlayPadding } from '@/lib/overlay'

const surface =
  'w-auto min-w-52 rounded-xl border border-border bg-popover p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.22)] ring-0'
const item =
  'h-8 gap-2.5 rounded-lg px-2 text-[13px] [&_svg]:text-muted-foreground focus:bg-foreground/[0.07] data-open:bg-foreground/[0.07]'

/** A button that opens a menu. Entries are read when it opens. */
export function MenuButton({
  entries,
  label,
  className,
  align = 'start',
  children,
}: {
  entries: () => MenuEntry[]
  label: string
  className?: string
  align?: 'start' | 'end'
  children: ReactNode
}) {
  const padding = useOverlayPadding()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} className={className}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        sideOffset={6}
        collisionPadding={padding}
        className={surface}
      >
        <LazyEntries entries={entries} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LazyEntries({ entries }: { entries: () => MenuEntry[] }) {
  return <Entries entries={entries()} />
}

function Entries({ entries }: { entries: MenuEntry[] }) {
  const padding = useOverlayPadding()
  // Keep labels lined up when only some entries have an icon.
  const icons = entries.some((e) => e !== 'separator' && e.icon)
  return entries.map((entry, i) => {
    if (entry === 'separator')
      // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
      return <DropdownMenuSeparator key={i} className="-mx-1.5 my-1.5" />
    const Icon = entry.icon
    const content = (
      <>
        {Icon ? <Icon /> : icons && <span className="size-4" />}
        <span className="flex-1 whitespace-nowrap">{entry.label}</span>
      </>
    )
    if (entry.submenu)
      return (
        <DropdownMenuSub key={entry.label}>
          <DropdownMenuSubTrigger className={item}>{content}</DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent
              collisionPadding={padding}
              sideOffset={8}
              className={`${surface} min-w-40`}
            >
              <Entries entries={entry.submenu} />
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
      )
    return (
      <DropdownMenuItem
        key={entry.label}
        disabled={entry.disabled}
        onSelect={entry.onSelect}
        className={item}
      >
        {content}
        {entry.shortcut && (
          <span className="pl-6 text-[12px] text-muted-foreground">{entry.shortcut}</span>
        )}
        {entry.checked && <Check className="text-brand!" />}
      </DropdownMenuItem>
    )
  })
}

/** Right-click menu: `onContextMenu={contextMenu(() => [...])}`. */
export function contextMenu(entries: () => MenuEntry[]) {
  return (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    useContextMenu.setState({
      menu: { entries: entries(), x: event.clientX, y: event.clientY },
    })
  }
}

export function ContextMenuHost() {
  const { menu, close } = useContextMenu()
  const padding = useOverlayPadding()
  if (!menu) return null
  return (
    <DropdownMenu
      key={`${menu.x},${menu.y}`}
      open
      onOpenChange={(open) => !open && close()}
    >
      <DropdownMenuTrigger asChild>
        <span className="fixed size-0" style={{ left: menu.x, top: menu.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        sideOffset={2}
        collisionPadding={padding}
        className={surface}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <Entries entries={menu.entries} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
