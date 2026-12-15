/**
 * Chats with the agents, one per project. They live here rather than in the
 * page because the page reloads while an agent edits the files it's made of.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { AgentEvent } from './agent-events.ts'
import { agentEnv, agents, findBinary, toolToken } from './agents.ts'
import type { AgentId, Chat, ChatContext, ChatMessage } from './api.ts'
import type { ToolServer } from './tools.ts'

const maxMessages = 200

export class Chats {
  private chats: Record<string, Chat> = {}
  private running = new Map<string, ChildProcess>()
  private pending = new Map<string, NodeJS.Timeout>()
  private readonly root: string
  private readonly file: string
  private readonly tools: Promise<ToolServer>
  private readonly publish: (chat: Chat) => void

  constructor(
    root: string,
    file: string,
    tools: Promise<ToolServer>,
    publish: (chat: Chat) => void,
  ) {
    this.tools = tools
    tools.catch((error) => console.error('Could not start the tools', error))
    this.root = root
    this.file = file
    this.publish = publish
    try {
      this.chats = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Chat>
      // Nothing survives a restart mid-reply.
      for (const chat of Object.values(this.chats)) chat.running = false
    } catch {
      // First run.
    }
  }

  get(key: string): Chat {
    return Object.hasOwn(this.chats, key)
      ? this.chats[key]
      : { key, agent: null, messages: [], running: false }
  }

  clear(key: string) {
    this.stop(key)
    delete this.chats[key]
    this.save()
    this.publish(this.get(key))
  }

  stop(key: string) {
    const child = this.running.get(key)
    if (!child) return
    child.kill('SIGINT')
    setTimeout(() => child.exitCode === null && child.kill('SIGKILL'), 3_000).unref()
  }

  stopAll() {
    for (const child of this.running.values()) child.kill('SIGTERM')
    this.save()
  }

  async send(key: string, agent: AgentId, text: string, context: ChatContext) {
    const before = this.get(key)
    if (before.running || !text.trim() || !Object.hasOwn(agents, agent)) return
    // Another agent can't continue this one's session.
    const same = before.agent === agent
    const chat: Chat = {
      key,
      agent,
      session: same ? before.session : undefined,
      messages: same ? before.messages.slice(-maxMessages) : [],
      running: true,
    }
    this.chats[key] = chat
    const reply: ChatMessage = { id: randomUUID(), role: 'assistant', parts: [] }
    chat.messages.push(
      { id: randomUUID(), role: 'user', parts: [{ type: 'text', text }] },
      reply,
    )
    this.publish(chat)

    const definition = agents[agent]
    const finish = (error?: string) => {
      if (error && !reply.error) reply.error = error
      for (const part of reply.parts)
        if (part.type === 'tool' && part.status === 'running') part.status = 'failed'
      chat.running = false
      this.running.delete(key)
      this.save()
      if (this.chats[key] === chat) this.publish(chat)
    }

    const env = await agentEnv()
    const binary = await findBinary(definition.binary, env)
    if (!binary) return finish(`${definition.name} isn’t installed any more.`)

    const tools = await this.tools.catch(() => null)
    if (!tools) return finish('Protoling’s tools didn’t start. Reopen the app.')
    const child = spawn(binary, definition.args(this.root, tools, chat.session), {
      cwd: this.root,
      env: { ...env, [toolToken]: tools.token },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.running.set(key, child)
    let stderr = ''
    child.stderr.on('data', (data) => {
      stderr = (stderr + data).slice(-2_000)
    })
    child.stdin.on('error', () => {}) // It quit before reading; 'close' reports that.
    child.stdin.end(withContext(text, context, definition.note))
    child.on('error', (error) => finish(error.message))

    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      let event: unknown
      try {
        event = JSON.parse(line)
      } catch {
        return // Not an event.
      }
      for (const e of definition.parse(event)) apply(chat, reply, e)
      this.publishSoon(chat)
    })
    child.on('close', (code, signal) => {
      const stopped = signal !== null || child.killed
      // A session that can't be continued would fail every time.
      if (reply.error && reply.parts.length === 0) chat.session = undefined
      if (stopped) finish('Stopped.')
      else if (code) finish(lastLine(stderr) || `${definition.name} stopped (${code}).`)
      else finish()
    })
  }

  /** At most every 40ms: text arrives a few letters at a time. */
  private publishSoon(chat: Chat) {
    if (this.pending.has(chat.key)) return
    this.pending.set(
      chat.key,
      setTimeout(() => {
        this.pending.delete(chat.key)
        if (this.chats[chat.key] === chat) this.publish(chat)
      }, 40),
    )
  }

  private save() {
    try {
      writeFileSync(this.file, JSON.stringify(this.chats), { mode: 0o600 })
    } catch (error) {
      console.error('Could not save chats', error)
    }
  }
}

function apply(chat: Chat, reply: ChatMessage, e: AgentEvent) {
  const last = reply.parts.at(-1)
  switch (e.type) {
    case 'session':
      chat.session = e.id
      break
    case 'text':
      reply.parts.push({ type: 'text', text: e.text })
      break
    case 'delta':
      if (last?.type === 'text') last.text += e.text
      else reply.parts.push({ type: 'text', text: e.text })
      break
    case 'tool':
      if (!reply.parts.some((p) => p.type === 'tool' && p.id === e.id))
        reply.parts.push({
          type: 'tool',
          id: e.id,
          label: e.label,
          detail: e.detail,
          status: 'running',
        })
      break
    case 'tool-end':
      for (const p of reply.parts)
        if (p.type === 'tool' && p.id === e.id) p.status = e.failed ? 'failed' : 'done'
      break
    case 'error':
      reply.error = e.message
  }
}

/** What "this screen" means, so you can talk about what you're looking at. */
function withContext(text: string, context: ChatContext, note: string): string {
  const facts = [
    'You are inside Protoling, a desktop app for designing mobile app prototypes. The person sees your changes live, and is often a designer: describe results in plain words, briefly.',
    'You can only change files in projects/. Follow AGENTS.md.',
    'Designs are HTML files in projects/<name>/designs/, shown on a canvas. Use them to explore how something could look; change app/ when they want the real prototype. The protoling tools place, delete and screenshot them.',
    note,
    context.project
      ? `Open project: projects/${context.project}`
      : 'No project is open. If they want a new app, create it in projects/<name>/.',
    context.board && `Open board: ${context.board}`,
    context.design && `Selected design: ${context.design}`,
    context.screen && `Screen they are looking at: ${context.screen}`,
    context.file && `Its file: ${context.file}`,
    context.variant && `Its selected variant: ${context.variant}`,
  ]
  return `<protoling>\n${facts.filter(Boolean).join('\n')}\n</protoling>\n\n${text}`
}

function lastLine(text: string): string {
  return text.trim().split('\n').at(-1) ?? ''
}
