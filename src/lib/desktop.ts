import { useEffect, useRef } from 'react'
import type { Command, DesktopApi } from '../../desktop/api.ts'

export type { Command, PageState } from '../../desktop/api.ts'

export const desktop = (globalThis as { protoling?: DesktopApi }).protoling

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
