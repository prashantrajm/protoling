import type { AnyRouter } from '@tanstack/react-router'

// Importing routeTree.gen from inside a route file would be circular.
let hostRouter: AnyRouter | null = null

export function setHostRouter(router: AnyRouter): void {
  hostRouter = router
}

export function getHostRouter(): AnyRouter {
  if (!hostRouter) throw new Error('Host router not registered yet')
  return hostRouter
}
