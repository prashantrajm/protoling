import { ChevronDown } from 'lucide-react'
import { MenuButton } from '@/components/shell/Menu'
import type { MenuEntry } from '@/lib/menu'
import { cn } from '@/lib/utils'

export interface VariantOption {
  id: string
  name: string
  index: number
}

export function padIndex(index: number): string {
  return String(index + 1).padStart(2, '0')
}

/** "01 / 03 ⌄" — matches the variant switcher in the canvas concepts. */
export function VariantSwitcher({
  options,
  value,
  onChange,
  className,
  align = 'start',
}: {
  options: VariantOption[]
  value: string
  onChange: (id: string) => void
  className?: string
  align?: 'start' | 'end'
}) {
  const current = options.find((o) => o.id === value) ?? options[0]
  if (!current || options.length < 2) return null

  return (
    <MenuButton
      align={align}
      label={`Variant ${padIndex(current.index)} of ${options.length}: ${current.name}`}
      entries={() => variantEntries(options, current.id, onChange)}
      className={cn(
        'nodrag flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] tabular-nums text-frame-label outline-none transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand',
        className,
      )}
    >
      {padIndex(current.index)} / {padIndex(options.length - 1)}
      <ChevronDown className="size-3.5" />
    </MenuButton>
  )
}

export function variantEntries(
  options: VariantOption[],
  value: string,
  onChange: (id: string) => void,
): MenuEntry[] {
  return options.map((option) => ({
    label: option.name,
    checked: option.id === value,
    onSelect: () => onChange(option.id),
  }))
}
