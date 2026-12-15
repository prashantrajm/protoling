import type { Box } from '../vite/designs.ts'

export type Command =
  | 'search'
  | 'back'
  | 'forward'
  | 'replay'
  | 'slow-motion'
  | 'phone'
  | 'sidebar'
  | 'chat'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-actual'
  | 'zoom-fit'
  | 'theme-light'
  | 'theme-dark'
  | 'theme-system'

export interface PageState {
  theme: 'light' | 'dark' | 'system'
  slowMotion: boolean
  sidebar: boolean
  chat: boolean
  view: 'project' | 'play' | 'board'
}

export type AgentId = 'claude' | 'codex'

export interface AgentInfo {
  id: AgentId
  name: string
  status: 'ready' | 'signed-out' | 'missing'
}

export type ChatPart =
  | { type: 'text'; text: string }
  | {
      type: 'tool'
      id: string
      label: string
      detail?: string
      status: 'running' | 'done' | 'failed'
    }

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  parts: ChatPart[]
  error?: string
}

export interface Chat {
  key: string
  agent: AgentId | null
  session?: string
  messages: ChatMessage[]
  running: boolean
}

export interface ChatContext {
  project?: string
  name?: string
  board?: string
  screen?: string
  design?: string
  file?: string
  variant?: string
}

export interface ChatApi {
  agents: () => Promise<AgentInfo[]>
  get: (key: string) => Promise<Chat>
  context: () => Promise<ChatContext>
  send: (key: string, agent: AgentId, text: string) => void
  stop: (key: string) => void
  clear: (key: string) => void
  onChange: (listener: (chat: Chat) => void) => () => void
  onContext: (listener: (context: ChatContext) => void) => () => void
}

export interface DesktopApi {
  platform: string
  onCommand: (listener: (command: Command) => void) => () => void
  onFullScreen: (listener: (on: boolean) => void) => () => void
  setState: (state: PageState) => void
  reveal: (path: string) => void
  setContext: (context: ChatContext) => void
  saveLayout: (project: string, layout: Record<string, Box>) => void
  placeChat: (
    bounds: { x: number; y: number; width: number; height: number } | null,
  ) => void
}
