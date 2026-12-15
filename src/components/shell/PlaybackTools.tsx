import { RotateCcw, Snail } from 'lucide-react'
import { slowMotionFactor, useEditor } from '@/lib/editor'
import { ToolButton } from './Toolbar'

/** The controls Play and boards have in common. */
export function PlaybackTools() {
  const slowMotion = useEditor((s) => s.slowMotion)
  const toggleSlowMotion = useEditor((s) => s.toggleSlowMotion)
  const replayAll = useEditor((s) => s.replayAll)
  return (
    <>
      <ToolButton label="Replay" shortcut="R" onClick={replayAll}>
        <RotateCcw />
      </ToolButton>
      <ToolButton
        label={`Slow motion (${slowMotionFactor}× slower)`}
        shortcut="S"
        onClick={toggleSlowMotion}
        active={slowMotion}
      >
        <Snail />
      </ToolButton>
    </>
  )
}
