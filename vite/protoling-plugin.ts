import type { ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import type { Plugin, ViteDevServer } from 'vite'
import { type BuildMode, narrowProjectGlobs } from './config.ts'
import { isSlug, listDesigns, readDesignFile } from './designs.ts'
import { projectTimestamps } from './project-files.ts'
import { discoverProjects } from './projects.ts'

const configModule = 'virtual:protoling/config'

/**
 * - `virtual:protoling/config` tells the app the build mode, its projects and
 *   where `/` goes.
 * - In share builds, narrows `/projects/*` globs to the shared projects.
 * - In dev: a read-only endpoint (edit times and LAN URLs for "Open on
 *   phone"), and a restart when a project is added or removed, because
 *   projects are mounted into the route tree when the server starts.
 *
 *   Also serves designs and says when they change.
 *
 * The server only reads. Anyone who can open a prototype can reach it, so
 * saving goes through the desktop app instead.
 */
export function protoling({
  mode,
  projects,
  start,
}: {
  mode: BuildMode
  projects: string[]
  start: string
}): Plugin {
  return {
    name: 'protoling',
    // Before Vite expands import.meta.glob, so narrowing changes what's bundled.
    enforce: 'pre',
    resolveId(id) {
      if (id === configModule) return `\0${configModule}`
    },
    load(id) {
      if (id === `\0${configModule}`) {
        return `export default ${JSON.stringify({ mode, projects, start })}`
      }
    },
    transform(code, id) {
      if (
        mode !== 'share' ||
        id.includes('node_modules') ||
        !code.includes('/projects/*/')
      )
        return
      return { code: narrowProjectGlobs(code, projects), map: null }
    },
    configureServer(server) {
      const root = server.config.root
      const known = projects.join(',')
      const maybeRestart = (file: string) => {
        const rel = path.relative(path.join(root, 'projects'), file)
        if (rel.startsWith('..') || !rel.includes(`${path.sep}app`)) return
        let next: string
        try {
          next = discoverProjects(root).join(',')
        } catch (error) {
          server.config.logger.error(String(error))
          return
        }
        if (next !== known) {
          server.config.logger.info('[protoling] Projects changed, restarting…')
          void server.restart()
        }
      }
      server.watcher.on('add', maybeRestart)
      server.watcher.on('unlink', maybeRestart)
      server.watcher.on('unlinkDir', maybeRestart)

      server.watcher.on('all', (_, file) => {
        const [project, folder] = path
          .relative(path.join(root, 'projects'), file)
          .split(path.sep)
        if (folder === 'designs') server.ws.send('protoling:designs', project)
      })
      server.middlewares.use('/__protoling/designs/', (req, res) => {
        const [project, ...rest] = decodeURI(
          new URL(req.url ?? '/', 'http://localhost').pathname.slice(1),
        ).split('/')
        if (rest.length === 0) {
          if (!isSlug(project)) return send(res, 404, { error: 'No such project' })
          return send(res, 200, listDesigns(root, project))
        }
        const file = readDesignFile(root, project, rest.join('/'))
        if (!file) return send(res, 404, { error: 'No such file' })
        res.setHeader('Content-Type', file.type)
        res.setHeader('Cache-Control', 'no-store')
        // Keeps a design apart from everything else here, however it's opened.
        res.setHeader('Content-Security-Policy', 'sandbox allow-scripts')
        // Which makes it a stranger to its own fonts unless they allow it.
        if (file.type.startsWith('font/'))
          res.setHeader('Access-Control-Allow-Origin', '*')
        res.end(file.body)
      })

      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== '/__protoling/meta') return next()
        try {
          send(res, 200, {
            updatedAt: await projectTimestamps(root, projects),
            network: networkInfo(server),
          })
        } catch (error) {
          send(res, 500, {
            error: error instanceof Error ? error.message : String(error),
          })
        }
      })
    },
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function networkInfo(server: ViteDevServer): { exposed: boolean; urls: string[] } {
  const resolved = server.resolvedUrls?.network ?? []
  if (resolved.length > 0) return { exposed: true, urls: resolved }
  const port = server.config.server.port ?? 3000
  const urls = Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4' && !net.internal)
    .map((net) => `http://${net?.address}:${port}/`)
  return { exposed: false, urls }
}
