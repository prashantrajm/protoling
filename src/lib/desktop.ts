import { useEffect, useRef } from 'react'
import type { Command, DesktopApi } from '../../desktop/api.ts'

export type { Command, PageState } from '../../desktop/api.ts'

/** The desktop app, or undefined in a browser, on a phone or in a preview. */
export const desktop = (globalThis as { protoling?: DesktopApi }).protoling

/** Runs when a menu bar item is chosen. */
export function useCommand(command: Command, run: () => void) {
  const latest = useRef(run)
  latest.current = run
  useEffect(
    () =>
      desktop?.onCommand((chosen) => {
        if (chosen === command) latest.current()
      }),
    [command],
  )
}
