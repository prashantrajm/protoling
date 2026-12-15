// Formats recorded from Claude Code 2.1 and Codex 0.177.
export type AgentEvent =
  | { type: 'session'; id: string }
  | { type: 'text'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'tool'; id: string; label: string; detail?: string }
  | { type: 'tool-end'; id: string; failed: boolean }
  | { type: 'error'; message: string }

// biome-ignore lint/suspicious/noExplicitAny: another program's output, checked as it's read
type Json = any

export function parseClaude(e: Json): AgentEvent[] {
  if (e?.parent_tool_use_id) return []
  switch (e?.type) {
    case 'system':
      return e.subtype === 'init' ? [{ type: 'session', id: String(e.session_id) }] : []
    case 'stream_event': {
      const { event } = e
      if (event?.type === 'content_block_start' && event.content_block?.type === 'text')
        return [{ type: 'text', text: event.content_block.text ?? '' }]
      if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta')
        return [{ type: 'delta', text: event.delta.text ?? '' }]
      return []
    }
    case 'assistant':
      return blocks(e).flatMap((b) =>
        b.type === 'tool_use' && b.name !== 'ToolSearch'
          ? [{ type: 'tool' as const, id: String(b.id), ...claudeTool(b.name, b.input) }]
          : [],
      )
    case 'user':
      return blocks(e).flatMap((b) =>
        b.type === 'tool_result'
          ? [
              {
                type: 'tool-end' as const,
                id: String(b.tool_use_id),
                failed: b.is_error === true,
              },
            ]
          : [],
      )
    case 'result':
      if (!e.is_error) return []
      return [
        {
          type: 'error',
          message: String(e.result || e.errors?.join('\n') || 'Claude stopped early.'),
        },
      ]
  }
  return []
}

function blocks(e: Json): Json[] {
  return Array.isArray(e.message?.content) ? e.message.content : []
}

function claudeTool(name: string, input: Json): { label: string; detail?: string } {
  switch (name) {
    case 'Read':
      return { label: 'Read', detail: file(input?.file_path) }
    case 'Edit':
      return { label: 'Edit', detail: file(input?.file_path) }
    case 'Write':
      return { label: 'Write', detail: file(input?.file_path) }
    case 'Bash':
      return { label: 'Run', detail: input?.command }
    case 'Glob':
    case 'Grep':
      return { label: 'Search', detail: input?.pattern }
    default:
      return ownTool(name.replace(/^mcp__protoling__/, ''), input) ?? { label: name }
  }
}

export function parseCodex(e: Json): AgentEvent[] {
  switch (e?.type) {
    case 'thread.started':
      return [{ type: 'session', id: String(e.thread_id) }]
    case 'turn.failed':
      return [{ type: 'error', message: String(e.error?.message ?? 'Codex stopped.') }]
    case 'item.started': {
      const tool = codexTool(e.item)
      return tool ? [{ type: 'tool', id: String(e.item.id), ...tool }] : []
    }
    case 'item.completed': {
      const { item } = e
      if (item?.type === 'agent_message') return [{ type: 'text', text: item.text ?? '' }]
      const tool = codexTool(item)
      if (!tool) return [] // Includes "error" items, which are warnings.
      const failed =
        item.status === 'failed' || item.status === 'declined' || item.exit_code > 0
      return [
        { type: 'tool', id: String(item.id), ...tool },
        { type: 'tool-end', id: String(item.id), failed },
      ]
    }
  }
  return []
}

function ownTool(name: string, input: Json): { label: string; detail?: string } | null {
  switch (name) {
    case 'list_designs':
      return { label: 'Read', detail: 'the canvas' }
    case 'place_design':
      return { label: 'Place', detail: input?.design }
    case 'delete_design':
      return { label: 'Delete', detail: input?.design }
    case 'screenshot':
      return { label: 'Look at', detail: input?.design ?? input?.path ?? input?.project }
    default:
      return null
  }
}

function codexTool(item: Json): { label: string; detail?: string } | null {
  switch (item?.type) {
    case 'command_execution':
      // "/bin/zsh -lc 'ls src'" → "ls src"
      return {
        label: 'Run',
        detail: String(item.command).replace(/^\S*sh -l?c (['"]?)([\s\S]*)\1$/, '$2'),
      }
    case 'file_change': {
      const paths = (item.changes ?? []).map((c: Json) => file(c.path))
      return { label: 'Edit', detail: paths.join(', ') }
    }
    case 'web_search':
      return { label: 'Search the web', detail: item.query }
    case 'mcp_tool_call':
      if (item.server === 'protoling') return ownTool(item.tool, item.arguments)
      return { label: `${item.server}: ${item.tool}` }
    default:
      return null
  }
}

function file(path: unknown): string {
  const full = String(path ?? '')
  const inside = full.match(/\/projects\/(.*)$/)
  return inside ? inside[1] : full.split('/').slice(-2).join('/')
}
