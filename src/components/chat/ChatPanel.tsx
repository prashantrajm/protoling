import { useParams } from '@tanstack/react-router'
import { ArrowUp, ChevronDown, RefreshCw, Square, SquarePen } from 'lucide-react'
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react'
import { MenuButton } from '@/components/shell/Menu'
import { ToolButton, toolButton } from '@/components/shell/Toolbar'
import { type AgentId, type AgentInfo, useChat, useChatView } from '@/lib/chat'
import { desktop } from '@/lib/desktop'
import { chatLimits, useEditor } from '@/lib/editor'
import { cn } from '@/lib/utils'
import { useProjectEntry } from '@/lib/workspace/store'
import { Message } from './Message'

const agentKey = 'protoling:agent'

/** Chat with the Claude Code or Codex already on this computer. */
export function ChatPanel() {
  const open = useEditor((s) => s.chatOpen)
  const width = useEditor((s) => s.chatWidth)
  if (!open) return null
  return (
    <aside
      aria-label="Chat"
      className="relative flex shrink-0 flex-col border-l bg-background"
      style={{ width }}
    >
      <ResizeHandle />
      <Conversation />
    </aside>
  )
}

function Conversation() {
  const { project = '' } = useParams({ strict: false }) as { project?: string }
  const chat = useChat(project)
  const { agents, refresh } = useAgents()
  const [preferred, setPreferred] = useState(
    () => localStorage.getItem(agentKey) as AgentId | null,
  )

  const ready = agents?.filter((a) => a.status === 'ready') ?? []
  const agent =
    ready.find((a) => a.id === chat?.agent) ??
    ready.find((a) => a.id === preferred) ??
    ready[0]

  const choose = (id: AgentId) => {
    localStorage.setItem(agentKey, id)
    setPreferred(id)
    // A conversation belongs to the agent that had it.
    if (chat?.agent && chat.agent !== id) desktop?.chat.clear(project)
  }

  if (!agents || !chat) return null
  return (
    <>
      <header className="flex h-10 shrink-0 items-center justify-between pl-2 pr-1.5">
        {agent ? (
          <MenuButton
            label="Agent"
            className={cn(toolButton, 'flex items-center gap-1 px-2 font-medium')}
            entries={() =>
              agents.map((a) => ({
                label:
                  a.status === 'ready'
                    ? a.name
                    : `${a.name} (${a.status === 'missing' ? 'not installed' : 'signed out'})`,
                checked: a.id === agent.id,
                disabled: a.status !== 'ready' || chat.running,
                onSelect: () => choose(a.id),
              }))
            }
          >
            {agent.name}
            <ChevronDown className="size-3.5!" />
          </MenuButton>
        ) : (
          <span className="pl-2 font-medium">Chat</span>
        )}
        {chat.messages.length > 0 && (
          <ToolButton label="New chat" onClick={() => desktop?.chat.clear(project)}>
            <SquarePen />
          </ToolButton>
        )}
      </header>

      {agent ? (
        <>
          <Messages key={project} chat={chat} />
          <Composer
            key={`composer-${project}`}
            project={project}
            agent={agent}
            running={chat.running}
          />
        </>
      ) : (
        <NoAgent agents={agents} onRefresh={refresh} />
      )}
    </>
  )
}

function useAgents() {
  const [agents, setAgents] = useState<AgentInfo[] | null>(null)
  const refresh = useCallback(async () => {
    setAgents((await desktop?.chat.agents()) ?? [])
  }, [])
  useEffect(() => void refresh(), [refresh])
  return { agents, refresh }
}

function Messages({ chat }: { chat: NonNullable<ReturnType<typeof useChat>> }) {
  const list = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  // Follow the reply, unless you've scrolled up to read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the chat changes
  useEffect(() => {
    const el = list.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [chat])

  if (chat.messages.length === 0) return <Welcome />
  return (
    <div
      ref={list}
      role="log"
      onScroll={({ currentTarget: el }) => {
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-2"
    >
      {chat.messages.map((message, i) => (
        <Message
          key={message.id}
          message={message}
          working={chat.running && i === chat.messages.length - 1}
        />
      ))}
    </div>
  )
}

function Welcome() {
  const { project } = useParams({ strict: false }) as { project?: string }
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-end px-4 pb-3 text-muted-foreground">
      <p className="text-[14px] font-medium text-foreground">
        {project ? 'What should change?' : 'What should we design?'}
      </p>
      <p className="mt-1 leading-relaxed">
        {project
          ? 'Describe a screen, a layout or how something should move. Changes appear as they’re made.'
          : 'Describe an app and it becomes a project you can play.'}
      </p>
    </div>
  )
}

function Composer({
  project,
  agent,
  running,
}: {
  project: string
  agent: AgentInfo
  running: boolean
}) {
  // Kept for the session: the page can reload while you type.
  const draftKey = `protoling:draft:${project}`
  const [text, setText] = useState(() => sessionStorage.getItem(draftKey) ?? '')
  const input = useRef<HTMLTextAreaElement>(null)
  const view = useChatView((s) => s.view)
  const name = useProjectEntry(project)?.project?.name ?? project

  const update = (next: string) => {
    setText(next)
    sessionStorage.setItem(draftKey, next)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: grows with its text
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [text])

  const send = () => {
    if (running || !text.trim()) return
    desktop?.chat.send(project, agent.id, text.trim(), {
      ...view,
      project: project || undefined,
    })
    update('')
  }

  const looking = [view.screen ?? view.board ?? name, view.variant].filter(
    (part) => part && part !== 'Default',
  )

  return (
    <div className="shrink-0 p-2.5 pt-1">
      <div className="rounded-xl border bg-foreground/[0.03] focus-within:border-foreground/25">
        <textarea
          ref={input}
          value={text}
          rows={1}
          aria-label="Message"
          placeholder={`Ask ${agent.name}…`}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            // Enter also confirms a suggestion in Japanese, Chinese and others.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            send()
          }}
          className="block w-full resize-none bg-transparent px-3 pt-2.5 leading-relaxed outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center justify-between gap-2 p-1.5 pl-3">
          <span
            className="truncate text-[11px] text-muted-foreground"
            title="Sent along, so “this screen” means what you’re looking at"
          >
            {looking.join(' · ')}
          </span>
          {running ? (
            <button
              type="button"
              aria-label="Stop"
              onClick={() => desktop?.chat.stop(project)}
              className="grid size-7 shrink-0 place-items-center rounded-lg bg-foreground/10 hover:bg-foreground/15"
            >
              <Square className="size-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Send"
              disabled={!text.trim()}
              onClick={send}
              className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand text-brand-foreground disabled:bg-foreground/10 disabled:text-muted-foreground"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const setup: Record<AgentId, { url: string; signIn: string }> = {
  claude: { url: 'https://claude.com/claude-code', signIn: 'claude auth login' },
  codex: { url: 'https://developers.openai.com/codex/cli', signIn: 'codex login' },
}

function NoAgent({
  agents,
  onRefresh,
}: {
  agents: AgentInfo[]
  onRefresh: () => Promise<void>
}) {
  const [checking, setChecking] = useState(false)
  return (
    <div className="space-y-4 px-4 py-3 leading-relaxed text-muted-foreground">
      <p>
        Chat uses the Claude Code or Codex on your computer, with your own account.
        Neither is ready yet.
      </p>
      <ul className="space-y-3">
        {agents.map((a) => (
          <li key={a.id}>
            <p className="font-medium text-foreground">{a.name}</p>
            {a.status === 'missing' ? (
              <a href={setup[a.id].url} className="text-brand hover:underline">
                How to install it
              </a>
            ) : (
              <p>
                Sign in from a terminal: <code>{setup[a.id].signIn}</code>
              </p>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={checking}
        onClick={async () => {
          setChecking(true)
          await onRefresh()
          setChecking(false)
        }}
        className="flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.07] px-2.5 text-foreground hover:bg-foreground/[0.11] disabled:opacity-50"
      >
        <RefreshCw className={cn('size-3.5', checking && 'animate-spin')} />
        Check again
      </button>
    </div>
  )
}

function ResizeHandle() {
  const setWidth = useEditor((s) => s.setChatWidth)
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const right = event.currentTarget.parentElement?.getBoundingClientRect().right ?? 0
    setWidth(right - event.clientX)
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: resizing is optional and pointer-only, as in other desktop apps
    <div
      className="absolute inset-y-0 -left-[3px] z-20 w-[6px] cursor-col-resize"
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onDoubleClick={() => setWidth(chatLimits.initial)}
    />
  )
}
