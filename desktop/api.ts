/** What the desktop app offers the page as `window.protoling`. Types only. */

/** Menu bar items the page carries out. */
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

/** What the menu bar needs to know to tick and grey out its items. */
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

/** One conversation. `key` is the project's folder name, or '' with none open. */
export interface Chat {
  key: string
  agent: AgentId | null
  /** The agent's own id for the conversation, to continue it. */
  session?: string
  messages: ChatMessage[]
  running: boolean
}

/** What's on screen when a message is sent. */
export interface ChatContext {
  project?: string
  board?: string
  screen?: string
  file?: string
  variant?: string
}

export interface ChatApi {
  agents: () => Promise<AgentInfo[]>
  get: (key: string) => Promise<Chat>
  send: (key: string, agent: AgentId, text: string, context: ChatContext) => void
  stop: (key: string) => void
  clear: (key: string) => void
  onChange: (listener: (chat: Chat) => void) => () => void
}

export interface DesktopApi {
  platform: string
  onCommand: (listener: (command: Command) => void) => () => void
  onFullScreen: (listener: (on: boolean) => void) => () => void
  setState: (state: PageState) => void
  /** Shows a file or folder inside projects/ in Finder. */
  reveal: (path: string) => void
  chat: ChatApi
}
