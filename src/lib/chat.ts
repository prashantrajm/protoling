import { useEffect, useState } from 'react'
import { create } from 'zustand'
import type { Chat, ChatContext } from '../../desktop/api.ts'
import type { ScreenSnapshot } from './bridge'
import { desktop } from './desktop'
import { fileForRoute } from './screens'

export type {
  AgentId,
  AgentInfo,
  Chat,
  ChatMessage,
  ChatPart,
} from '../../desktop/api.ts'

/** What the open page is showing, sent along with each message. */
export const useChatView = create<{ view: ChatContext }>(() => ({ view: {} }))

export function useChatContext(
  project: string,
  screen: ScreenSnapshot | null,
  board?: string,
) {
  const name = screen?.name
  const file = screen ? (fileForRoute(screen.routeId, project) ?? undefined) : undefined
  const variant = screen?.variants.find((v) => v.id === screen.variantId)?.name
  useEffect(() => {
    useChatView.setState({ view: { project, board, screen: name, file, variant } })
    return () => useChatView.setState({ view: {} })
  }, [project, board, name, file, variant])
}

/** The conversation for a project, kept up to date by the desktop app. */
export function useChat(key: string): Chat | null {
  const [chat, setChat] = useState<Chat | null>(null)
  useEffect(() => {
    let current = true
    setChat(null)
    const stop = desktop?.chat.onChange((next) => {
      if (next.key === key) setChat(next)
    })
    void desktop?.chat.get(key).then((saved) => {
      // A change that arrived first is newer.
      if (current) setChat((live) => live ?? saved)
    })
    return () => {
      current = false
      stop?.()
    }
  }, [key])
  return chat
}
