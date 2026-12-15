import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  type Node,
  type NodeChange,
  type NodeProps,
  NodeResizer,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { contextMenu } from '@/components/shell/Menu'
import { Toolbar } from '@/components/shell/Toolbar'
import { useChatContext } from '@/lib/chat'
import { type Box, type Design, useDesigns } from '@/lib/designs'
import { desktop, useCommand } from '@/lib/desktop'
import { resolvedTheme, useEditor } from '@/lib/editor'
import { revealEntries } from '@/lib/reveal-menu'
import { cn } from '@/lib/utils'
import { DesignFrame } from './DesignFrame'

type DesignNodeType = Node<{ project: string; design: Design }, 'design'>

const nodeTypes = { design: DesignNode }
const designFile = (project: string, name: string) =>
  `projects/${project}/designs/${name}.html`

/** Every design in a project, where you put it. */
export function DesignCanvas(props: { project: string; projectName: string }) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  )
}

function Canvas({ project, projectName }: { project: string; projectName: string }) {
  const theme = useEditor((s) => s.theme)
  const designs = useDesigns(project)
  const [nodes, setNodes] = useState<DesignNodeType[]>([])
  const { fitView, zoomIn, zoomOut, zoomTo } = useReactFlow()

  // Files win, except for what's being moved right now.
  const moving = useRef(false)
  useEffect(() => {
    if (!designs) return
    setNodes((before) =>
      designs.map((design) => {
        const old = before.find((n) => n.id === design.name)
        const { x, y, width, height } = design
        return {
          id: design.name,
          type: 'design',
          data: { project, design },
          ...(moving.current && old
            ? { position: old.position, width: old.width, height: old.height }
            : { position: { x, y }, width, height }),
          selected: old?.selected,
          measured: old?.measured,
        }
      }),
    )
  }, [designs, project])

  // Show a design that was just added.
  const count = designs?.length ?? 0
  const shown = useRef(0)
  useEffect(() => {
    const added = count > shown.current
    const first = shown.current === 0
    shown.current = count
    if (!added) return
    // Once React Flow has drawn it.
    const timer = setTimeout(
      () => void fitView({ duration: first ? 0 : 400, padding: 0.12 }),
      50,
    )
    return () => clearTimeout(timer)
  }, [count, fitView])

  const onNodesChange = (changes: NodeChange<DesignNodeType>[]) => {
    const next = applyNodeChanges(changes, nodes)
    setNodes(next)
    let finished = false
    for (const change of changes) {
      const active =
        change.type === 'position'
          ? change.dragging
          : change.type === 'dimensions'
            ? change.resizing
            : undefined
      if (active === undefined) continue
      moving.current = active
      finished = !active
    }
    // Everything is saved, so designs without a place yet stay put too.
    if (finished)
      desktop?.saveLayout(
        project,
        Object.fromEntries(next.map((node) => [node.id, boxOf(node)])),
      )
  }

  const selected = nodes.filter((n) => n.selected)
  useChatContext(project, {
    design: selected.map((n) => n.data.design.title).join(', ') || undefined,
    file: selected.length === 1 ? designFile(project, selected[0].id) : undefined,
    board: 'Designs',
  })

  const fit = () => void fitView({ duration: 400, padding: 0.12 })
  useHotkeys('shift+1', fit)
  useCommand('zoom-fit', fit)
  useCommand('zoom-in', () => void zoomIn({ duration: 150 }))
  useCommand('zoom-out', () => void zoomOut({ duration: 150 }))
  useCommand('zoom-actual', () => void zoomTo(1, { duration: 200 }))

  return (
    <div className="relative h-full">
      <Toolbar title="Designs" detail={projectName} />
      <ReactFlow<DesignNodeType>
        nodes={nodes}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        // Only the desktop app can save where things are.
        nodesDraggable={Boolean(desktop)}
        nodesConnectable={false}
        onlyRenderVisibleElements
        panOnScroll
        zoomOnPinch
        zoomOnDoubleClick={false}
        minZoom={0.05}
        maxZoom={2}
        colorMode={resolvedTheme(theme)}
        deleteKeyCode={null}
        attributionPosition="bottom-left"
        className="bg-canvas"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1.4}
          color="var(--canvas-dot)"
        />
      </ReactFlow>
      {designs?.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-content-center gap-1 text-center">
          <p className="font-medium">No designs yet</p>
          <p className="max-w-[300px] text-muted-foreground">
            {desktop
              ? 'Ask in chat for a few directions. Each one appears here as it’s made.'
              : `Add HTML files to projects/${project}/designs/.`}
          </p>
        </div>
      )}
    </div>
  )
}

function boxOf(node: DesignNodeType): Box {
  const { design } = node.data
  return {
    ...node.position,
    width: node.width ?? design.width,
    height: node.height ?? design.height,
  }
}

function DesignNode({ data, selected, width, height }: NodeProps<DesignNodeType>) {
  const { project, design } = data
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: React Flow makes the node focusable; the menu repeats what's reachable elsewhere
    <div
      className="relative size-full"
      onContextMenu={contextMenu(() => revealEntries(designFile(project, design.name)))}
    >
      <NodeResizer
        isVisible={selected && Boolean(desktop)}
        minWidth={40}
        minHeight={40}
        color="var(--brand)"
        lineStyle={{ borderWidth: 0 }}
      />
      <div className="absolute inset-x-0 -top-7 flex justify-between gap-3 whitespace-nowrap text-[13px] text-frame-label">
        <span className="truncate">{design.title}</span>
        {selected && (
          <span className="tabular-nums">
            {Math.round(width ?? design.width)} × {Math.round(height ?? design.height)}
          </span>
        )}
      </div>
      <div
        className={cn(
          'size-full',
          selected
            ? 'shadow-[0_0_0_3px_var(--brand)]'
            : 'shadow-[0_0_0_1px_var(--frame-border),0_1px_3px_rgba(0,0,0,0.06)]',
        )}
      >
        <DesignFrame project={project} design={design} />
      </div>
    </div>
  )
}
