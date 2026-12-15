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

export const api = (globalThis as unknown as { protolingChat: ChatApi }).protolingChat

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

export function useLookingAt(): ChatContext | null {
  const [context, setContext] = useState<ChatContext | null>(null)
  useEffect(() => {
    const stop = api.onContext(setContext)
    void api.context().then((now) => setContext((live) => live ?? now))
    return stop
  }, [])
  return context
}
