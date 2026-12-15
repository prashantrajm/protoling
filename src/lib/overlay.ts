import { desktop } from './desktop'
import { useEditor } from './editor'

// The chat view is drawn above this page and would hide anything under it.
export function useOverlayPadding(): { right: number } {
  const open = useEditor((s) => s.chatOpen)
  const width = useEditor((s) => s.chatWidth)
  const covered = desktop && open ? Math.min(width, window.innerWidth * 0.42) + 16 : 0
  return { right: covered + 8 }
}
