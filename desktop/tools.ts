/**
 * Tools for the agents started from chat, over MCP. They write designs as
 * ordinary files; these cover what files can't: placing, deleting and seeing.
 *
 * Listens on this computer only, and only answers agents that were given the
 * token. Prototypes and websites don't have it.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { getDevice } from '../src/lib/devices.ts'
import { designsFolder, listDesigns, projectDevice, saveLayout } from '../vite/designs.ts'
import type { Screenshot } from './screenshot.ts'

export interface ToolServer {
  url: string
  token: string
}

export interface ToolHost {
  root: string
  /** Where prototypes and designs are served. Changes when the server restarts. */
  origin: () => string
  screenshot: (
    url: string,
    size: { width: number; height: number },
    wait: number,
  ) => Promise<Screenshot>
  /** Deletes a file so that it can be put back. */
  trash: (file: string) => Promise<void>
}

export async function startTools(host: ToolHost): Promise<ToolServer> {
  const token = randomBytes(32).toString('hex')
  const expected = Buffer.from(`Bearer ${token}`)
  const server = createServer(async (req, res) => {
    const given = Buffer.from(req.headers.authorization ?? '')
    const allowed =
      given.length === expected.length &&
      timingSafeEqual(given, expected) &&
      !req.headers.origin // Browsers send one; agents don't.
    if (!allowed) return void res.writeHead(401).end()
    // Each request stands alone, so there are no sessions to keep.
    if (req.method !== 'POST') return void res.writeHead(405).end()
    const mcp = createTools(host)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    res.on('close', () => void mcp.close())
    try {
      await mcp.connect(transport)
      await transport.handleRequest(req, res)
    } catch (error) {
      console.error('Tool request failed', error)
      if (!res.headersSent) res.writeHead(500).end()
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}/mcp`, token }
}

const project = z.string().describe('Folder name in projects/')
const design = z.string().describe('File name in designs/, without .html')
const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] })

export function createTools(host: ToolHost): McpServer {
  const { root } = host
  const server = new McpServer({ name: 'protoling', version: '1.0.0' })
  const find = (slug: string, name: string) => {
    const found = listDesigns(root, slug).find((d) => d.name === name)
    if (!found) throw new Error(`There is no projects/${slug}/designs/${name}.html`)
    return found
  }

  server.registerTool(
    'list_designs',
    {
      description:
        'Lists the designs on a project’s canvas, with their position and size in pixels.',
      inputSchema: { project },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ project }) =>
      text(
        JSON.stringify(listDesigns(root, project).map(({ version: _, ...rest }) => rest)),
      ),
  )

  server.registerTool(
    'place_design',
    {
      description:
        'Moves or resizes a design on the canvas. Write its file first. New designs are phone-sized and to the right of the others unless you place them. Leave 80 pixels between designs.',
      inputSchema: {
        project,
        design,
        x: z.number().optional(),
        y: z.number().optional(),
        width: z.number().min(40).max(8000).optional(),
        height: z.number().min(40).max(8000).optional(),
      },
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ project, design, ...change }) => {
      const now = find(project, design)
      saveLayout(root, project, { [design]: { ...now, ...change } })
      const { x, y, width, height } = find(project, design)
      return text(`${design} is at ${x}, ${y} and is ${width} × ${height}.`)
    },
  )

  server.registerTool(
    'delete_design',
    {
      description:
        'Moves a design to the Trash. Only when the person asked for it to be removed.',
      inputSchema: { project, design },
      annotations: { destructiveHint: true, openWorldHint: false },
    },
    async ({ project, design }) => {
      find(project, design)
      await host.trash(path.join(designsFolder(root, project), `${design}.html`))
      return text(`Moved ${design} to the Trash.`)
    },
  )

  server.registerTool(
    'screenshot',
    {
      description:
        'Shows you a design, or a screen of the running prototype, and any errors it logged. Look at your work before you say it’s done.',
      inputSchema: {
        project,
        design: design.optional(),
        path: z
          .string()
          .optional()
          .describe(
            'Instead of a design: a prototype address such as /orbit/today?v=today:soft-spring',
          ),
        wait: z
          .number()
          .min(0)
          .max(5000)
          .optional()
          .describe('Milliseconds to let it settle first; 800 if left out'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ project, design, path: address, wait = 800 }) => {
      const { url, size } = design
        ? {
            url: new URL(`/__protoling/designs/${project}/${design}.html`, host.origin()),
            size: find(project, design),
          }
        : {
            url: prototypeUrl(host, project, address),
            size: getDevice(projectDevice(root, project)),
          }
      const { image, errors } = await host.screenshot(
        url.href,
        { width: size.width, height: size.height },
        wait,
      )
      return {
        content: [
          { type: 'image' as const, data: image, mimeType: 'image/png' },
          {
            type: 'text' as const,
            text: errors.length ? `Errors:\n${errors.join('\n')}` : 'No errors.',
          },
        ],
      }
    },
  )

  return server
}

function prototypeUrl(host: ToolHost, project: string, address?: string): URL {
  if (!existsSync(path.join(designsFolder(host.root, project), '../app/route.tsx')))
    throw new Error(`projects/${project} has no app yet. Name a design instead.`)
  const url = new URL(address ?? `/${project}`, host.origin())
  const inside = url.pathname === `/${project}` || url.pathname.startsWith(`/${project}/`)
  if (url.origin !== host.origin() || !inside)
    throw new Error(`The path must start with /${project}`)
  return url
}
