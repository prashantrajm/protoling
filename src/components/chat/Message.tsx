import { Check, CircleSlash, LoaderCircle } from 'lucide-react'
import { memo } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatMessage, ChatPart } from '@/lib/chat'

export function Message({
  message,
  working,
}: {
  message: ChatMessage
  working: boolean
}) {
  if (message.role === 'user') {
    const text = message.parts.map((p) => (p.type === 'text' ? p.text : '')).join('')
    return (
      <p className="ml-8 w-fit max-w-full whitespace-pre-wrap break-words rounded-xl bg-foreground/[0.07] px-3 py-2 leading-relaxed select-text justify-self-end">
        {text}
      </p>
    )
  }
  const last = message.parts.at(-1)
  // A running tool and text being written already show progress.
  const thinking = working && !(last?.type === 'tool' && last.status === 'running')
  return (
    <div className="space-y-2">
      {message.parts.map((part, i) =>
        part.type === 'tool' ? (
          <Tool key={part.id} part={part} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are only ever added at the end
          <Text key={i} text={part.text} />
        ),
      )}
      {thinking && (
        <p className="flex items-center gap-2 text-muted-foreground" role="status">
          <LoaderCircle className="size-3.5 animate-spin" />
          Working…
        </p>
      )}
      {message.error && (
        <p className="select-text whitespace-pre-wrap break-words text-muted-foreground">
          {message.error}
        </p>
      )}
    </div>
  )
}

function Tool({ part }: { part: Extract<ChatPart, { type: 'tool' }> }) {
  const Icon =
    part.status === 'running'
      ? LoaderCircle
      : part.status === 'done'
        ? Check
        : CircleSlash
  return (
    <p
      className="flex items-center gap-2 text-[12px] text-muted-foreground"
      title={part.status === 'failed' ? 'Refused or failed' : undefined}
    >
      <Icon
        className={`size-3.5 shrink-0 ${part.status === 'running' ? 'animate-spin' : ''}`}
      />
      <span className="shrink-0">{part.label}</span>
      {part.detail && (
        <span className="truncate font-mono text-[11px] opacity-80">{part.detail}</span>
      )}
    </p>
  )
}

const components: Components = {
  // Loading a picture would contact whatever server the text names.
  img: ({ alt }) => <span>{alt}</span>,
}

const Text = memo(function Text({ text }: { text: string }) {
  return (
    <div className="pl-markdown select-text break-words leading-relaxed">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </Markdown>
    </div>
  )
})
