import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { Play } from 'lucide-react'
import { useState } from 'react'
import { DesignsCard } from '@/components/designs/DesignsCard'
import { PreviewCard } from '@/components/project/PreviewCard'
import { Toolbar } from '@/components/shell/Toolbar'
import { Button } from '@/components/ui/button'
import { projectBoards } from '@/lib/boards'
import { useChatContext } from '@/lib/chat'
import { useDesigns } from '@/lib/designs'
import { findProject, useProjectEntry, useWorkspace } from '@/lib/workspace/store'

export const Route = createFileRoute('/_app/p/$project/')({
  beforeLoad: ({ params }) => {
    if (!findProject(useWorkspace.getState().projects, params.project)) throw notFound()
  },
  component: ProjectPage,
})

function ProjectPage() {
  const { project: slug } = Route.useParams()
  const entry = useProjectEntry(slug)
  useChatContext(slug)
  const designs = useDesigns(slug) ?? []
  // Only one card plays at a time.
  const [active, setActive] = useState<string | null>(null)
  const activate = (id: string) => (on: boolean) =>
    setActive((current) => (on ? id : current === id ? null : current))

  if (!entry) return null
  const name = entry.project?.name ?? slug
  const device = entry.project?.device
  const boards = entry.hasApp ? projectBoards(entry) : []

  return (
    <div className="h-full overflow-y-auto p-6">
      <Toolbar title={name}>
        {entry.hasApp && (
          <Button size="sm" asChild>
            <Link to="/p/$project/play/$" params={{ project: slug, _splat: '' }}>
              <Play />
              Play
            </Link>
          </Button>
        )}
      </Toolbar>

      {entry.error && (
        <pre className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          project.json: {entry.error}
        </pre>
      )}

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
        {entry.hasApp && (
          <li>
            <PreviewCard
              link={{ to: '/p/$project/play/$', params: { project: slug, _splat: '' } }}
              urls={[`/${slug}`]}
              device={device}
              title="Play"
              subtitle="The whole app, running"
              active={active === 'play'}
              onActivate={activate('play')}
            />
          </li>
        )}
        {designs.length > 0 && (
          <li>
            <DesignsCard project={slug} designs={designs} />
          </li>
        )}
        {boards.map((board) => (
          <li key={board.slug}>
            <PreviewCard
              link={{
                to: '/p/$project/boards/$board',
                params: { project: slug, board: board.slug },
              }}
              urls={board.frames.slice(0, 3).map((f) => f.url)}
              device={device}
              title={board.name}
              subtitle={board.error ?? `${board.frames.length} screens`}
              active={active === board.slug}
              onActivate={activate(board.slug)}
            />
          </li>
        ))}
      </ul>

      {!entry.hasApp && (
        <div className="mt-5 max-w-xl rounded-lg border p-5">
          <p className="font-medium">This project has no app yet.</p>
          <p className="mt-1 text-muted-foreground">
            Start with{' '}
            <Link
              to="/p/$project/designs"
              params={{ project: slug }}
              className="underline"
            >
              designs
            </Link>
            , or create <code>projects/{slug}/app/route.tsx</code>. Everything in{' '}
            <code>app/</code> is a TanStack Router file route, mounted at{' '}
            <code>/{slug}</code>.
          </p>
        </div>
      )}
    </div>
  )
}
