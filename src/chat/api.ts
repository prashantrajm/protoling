import { useEffect, useState } from 'react'
import type { Chat, ChatApi, ChatContext } from '../../desktop/api.ts'

export type {
  AgentId,
  AgentInfo,
  Chat,
  ChatContext,
  ChatMessage,
  ChatPart,
} from '../../desktop/api.ts'

/** Only exists in the chat's own view; see desktop/chat-preload.cjs. */
export const api = (globalThis as unknown as { protolingChat: ChatApi }).protolingChat

/** The conversation for a project, kept up to date by the desktop app. */
export function useChat(key: string): Chat | null {
  const [chat, setChat] = useState<Chat | null>(null)
  useEffect(() => {
    let current = true
    setChat(null)
    const stop = api.onChange((next) => {
      if (next.key === key) setChat(next)
    })
    void api.get(key).then((saved) => {
      // A change that arrived first is newer.
      if (current) setChat((live) => live ?? saved)
    })
    return () => {
      current = false
      stop()
    }
  }, [key])
  return chat
}

/** What the main window is showing. */
export function useLookingAt(): ChatContext | null {
  const [context, setContext] = useState<ChatContext | null>(null)
  useEffect(() => {
    const stop = api.onContext(setContext)
    void api.context().then((now) => setContext((live) => live ?? now))
    return stop
  }, [])
  return context
}
