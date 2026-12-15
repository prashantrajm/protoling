import { createFileRoute, notFound } from '@tanstack/react-router'
import { DesignCanvas } from '@/components/designs/DesignCanvas'
import { findProject, useProjectEntry, useWorkspace } from '@/lib/workspace/store'

export const Route = createFileRoute('/_app/p/$project/designs')({
  beforeLoad: ({ params }) => {
    if (!findProject(useWorkspace.getState().projects, params.project)) throw notFound()
  },
  component: DesignsPage,
})

function DesignsPage() {
  const { project } = Route.useParams()
  const name = useProjectEntry(project)?.project?.name ?? project
  return <DesignCanvas key={project} project={project} projectName={name} />
}
