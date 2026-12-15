import type { MotionToken, MotionTokens } from '@/lib/schema'

export type Presentation = 'push' | 'sheet' | 'fullScreen'

export interface ScreenVariant {
  name: string
  motion?: Partial<MotionTokens>
}

export interface ScreenMeta {
  name: string
  motion?: MotionTokens
  variants?: Record<string, ScreenVariant>
  statusBar?: 'dark' | 'light'
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    screen?: ScreenMeta
    // Needs the parent to render <StackScreen>.
    presentation?: Presentation
    transition?: MotionToken
  }
}
