/**
 * Finds the coding agents already installed on this computer and describes how
 * to run them. They use their own sign-in; Protoling never handles credentials.
 */
import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { type AgentEvent, parseClaude, parseCodex } from './agent-events.ts'
import type { AgentId, AgentInfo } from './api.ts'
import type { ToolServer } from './tools.ts'

const run = promisify(execFile)

interface AgentDefinition {
  name: string
  binary: string
  signedIn: (binary: string, env: NodeJS.ProcessEnv) => Promise<boolean>
  /** Arguments for one message. The message itself goes to stdin. */
  args: (root: string, tools: ToolServer, session?: string) => string[]
  /** Anything this agent must know about where it's running. */
  note: string
  parse: (event: unknown) => AgentEvent[]
}

/** Passes the token on without showing it in the list of running programs. */
export const toolToken = 'PROTOLING_TOKEN'

export const agents: Record<AgentId, AgentDefinition> = {
  claude: {
    name: 'Claude Code',
    binary: 'claude',
    signedIn: async (binary, env) => {
      const { stdout } = await run(binary, ['auth', 'status'], { env, timeout: 15_000 })
      return (JSON.parse(stdout) as { loggedIn?: boolean }).loggedIn === true
    },
    // Anything not listed is refused, so it can change prototypes and check
    // its work, but not edit Protoling or run other commands.
    args: (_root, tools, session) => [
      '-p',
      ...['--output-format', 'stream-json', '--verbose', '--include-partial-messages'],
      ...['--permission-mode', 'dontAsk', '--strict-mcp-config'],
      '--mcp-config',
      JSON.stringify({
        mcpServers: {
          protoling: {
            type: 'http',
            url: tools.url,
            headers: { Authorization: `Bearer \${${toolToken}}` },
          },
        },
      }),
      '--allowedTools',
      ...['Read', 'Glob', 'Grep', 'Edit(projects/**)', 'Write(projects/**)'],
      'mcp__protoling',
      ...['Bash(bun run snap *)', 'Bash(bun run typecheck)', 'Bash(bun run lint)'],
      ...(session ? ['--resume', session] : []),
    ],
    note: 'Run `bun run snap`, `bun run typecheck` and `bun run lint` exactly like that, from the current folder, without pipes.',
    parse: parseClaude,
  },
  codex: {
    name: 'Codex',
    binary: 'codex',
    signedIn: async (binary, env) => {
      await run(binary, ['login', 'status'], { env, timeout: 15_000 })
      return true // Exits with an error otherwise.
    },
    // Its sandbox only lets it write inside the folder it starts in.
    args: (root, tools, session) => [
      'exec',
      ...['--json', '-s', 'workspace-write', '-C', path.join(root, 'projects')],
      ...['-c', `mcp_servers.protoling.url="${tools.url}"`],
      ...['-c', `mcp_servers.protoling.bearer_token_env_var="${toolToken}"`],
      ...['-c', 'mcp_servers.protoling.default_tools_approval_mode="approve"'],
      ...(session ? ['resume', session] : []),
      '-',
    ],
    note: 'You start in the projects/ folder. `bun run snap` does not work in your sandbox; use the screenshot tool, and check with `bun run typecheck` from the parent folder instead.',
    parse: parseCodex,
  },
}

export async function detectAgents(): Promise<AgentInfo[]> {
  const env = await agentEnv(true)
  return Promise.all(
    (Object.keys(agents) as AgentId[]).map(async (id): Promise<AgentInfo> => {
      const { name, binary, signedIn } = agents[id]
      const found = await findBinary(binary, env)
      if (!found) return { id, name, status: 'missing' }
      const ok = await signedIn(found, env).catch(() => false)
      return { id, name, status: ok ? 'ready' : 'signed-out' }
    }),
  )
}

export async function findBinary(
  name: string,
  env: NodeJS.ProcessEnv,
): Promise<string | null> {
  const file = process.platform === 'win32' ? `${name}.exe` : name
  for (const dir of (env.PATH ?? '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue
    const candidate = path.join(dir, file)
    try {
      await access(candidate, constants.X_OK)
      return candidate
    } catch {
      // Not here.
    }
  }
  return null
}

let cached: NodeJS.ProcessEnv | null = null

/**
 * The environment agents run in. An app opened from the Dock doesn't get the
 * PATH you have in a terminal, so ask your shell for it.
 */
export async function agentEnv(refresh = false): Promise<NodeJS.ProcessEnv> {
  if (cached && !refresh) return cached
  const home = homedir()
  const dirs = [
    ...(process.env.PATH ?? '').split(path.delimiter),
    ...(await shellPath()),
    ...['.local/bin', '.bun/bin', '.claude/local'].map((dir) => path.join(home, dir)),
    ...(process.platform === 'win32' ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
  ]
  const env = {
    ...process.env,
    PATH: [...new Set(dirs.filter(Boolean))].join(path.delimiter),
  }
  // Set when Protoling itself was started by Claude Code; they'd make ours
  // think it's part of that session.
  for (const key of Object.keys(env))
    if (key === 'CLAUDECODE' || /^CLAUDE_(CODE|AGENT|EFFORT|PID)/.test(key))
      delete (env as NodeJS.ProcessEnv)[key]
  cached = env
  return env
}

async function shellPath(): Promise<string[]> {
  const shell = process.env.SHELL
  if (process.platform === 'win32' || !shell) return []
  const mark = '__protoling__'
  try {
    const { stdout } = await run(
      shell,
      ['-ilc', `echo ${mark}; /usr/bin/env; echo ${mark}`],
      {
        timeout: 5_000,
      },
    )
    const found = stdout.split(mark)[1]?.match(/^PATH=(.*)$/m)?.[1]
    return found?.split(path.delimiter) ?? []
  } catch {
    return []
  }
}
