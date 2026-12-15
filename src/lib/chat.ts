import { useEffect } from 'react'
import type { ChatContext } from '../../desktop/api.ts'
import type { ScreenSnapshot } from './bridge'
import { desktop } from './desktop'
import { fileForRoute } from './screens'
import { useProjectEntry } from './workspace/store'

/** Tells the chat what's on screen, so "this screen" means something there. */
export function useChatContext(
  project: string,
  view: Omit<ChatContext, 'project' | 'name'> = {},
) {
  const name = useProjectEntry(project)?.project?.name ?? project
  const { board, design, file, screen, variant } = view
  useEffect(() => {
    desktop?.setContext({ project, name, board, design, screen, file, variant })
  }, [project, name, board, design, screen, file, variant])
}

/** The part of the context that describes a running screen. */
export function screenContext(
  project: string,
  screen: ScreenSnapshot | null,
): Pick<ChatContext, 'screen' | 'file' | 'variant'> {
  if (!screen) return {}
  return {
    screen: screen.name,
    file: fileForRoute(screen.routeId, project) ?? undefined,
    variant: screen.variants.find((v) => v.id === screen.variantId)?.name,
  }
}
