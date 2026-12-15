import { useEffect } from 'react'
import type { ScreenSnapshot } from './bridge'
import { desktop } from './desktop'
import { fileForRoute } from './screens'
import { useProjectEntry } from './workspace/store'

/** Tells the chat what's on screen, so "this screen" means something there. */
export function useChatContext(
  project: string,
  screen: ScreenSnapshot | null = null,
  board?: string,
) {
  const name = useProjectEntry(project)?.project?.name ?? project
  const title = screen?.name
  const file = screen ? (fileForRoute(screen.routeId, project) ?? undefined) : undefined
  const variant = screen?.variants.find((v) => v.id === screen.variantId)?.name
  useEffect(() => {
    desktop?.setContext({ project, name, board, screen: title, file, variant })
  }, [project, name, board, title, file, variant])
}
