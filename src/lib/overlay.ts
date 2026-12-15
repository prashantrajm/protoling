import { desktop } from './desktop'
import { useEditor } from './editor'

/**
 * Space on the right that menus and tooltips must stay out of. The chat view
 * is above this page, so anything under it would be hidden.
 */
export function useOverlayPadding(): { right: number } {
  const open = useEditor((s) => s.chatOpen)
  const width = useEditor((s) => s.chatWidth)
  const covered = desktop && open ? Math.min(width, window.innerWidth * 0.42) + 16 : 0
  return { right: covered + 8 }
}
