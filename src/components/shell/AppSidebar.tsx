import {
  Link,
  type LinkProps,
  useLocation,
  useNavigate,
  useParams,
} from '@tanstack/react-router'
import {
  ChevronRight,
  Folder,
  Frame,
  LayoutGrid,
  type LucideIcon,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  Play,
  Search,
  Settings,
  Smartphone,
  Sun,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { projectBoards } from '@/lib/boards'
import { desktop } from '@/lib/desktop'
import { type Theme, useEditor } from '@/lib/editor'
import type { MenuEntry } from '@/lib/menu'
import { revealEntries } from '@/lib/reveal-menu'
import { getHostRouter } from '@/lib/router-registry'
import { fileForRoute, projectScreens } from '@/lib/screens'
import { cn } from '@/lib/utils'
import { type ProjectEntry, useWorkspace } from '@/lib/workspace/store'
import { contextMenu, MenuButton } from './Menu'
import { ToolButton, toolButton } from './Toolbar'

const row =
  'flex h-7 w-full items-center gap-2 rounded-md pr-2 text-left outline-none hover:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'
const selected = 'bg-foreground/[0.09] font-medium hover:bg-foreground/[0.09]'

export function AppSidebar() {
  const projects = useWorkspace((s) => s.projects)
  const setCommandOpen = useEditor((s) => s.setCommandOpen)
  const openPhone = useEditor((s) => s.setPhoneDialogOpen)

  return (
    <>
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className={cn(row, 'bg-foreground/[0.05] pl-2 text-muted-foreground')}
        >
          <Search />
          <span className="flex-1">Search</span>
          <span className="text-[11px]">{isMac ? '⌘K' : 'Ctrl K'}</span>
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <SectionLabel>Projects</SectionLabel>
        {projects.length === 0 && (
          <p className="px-2 py-1 text-muted-foreground">
            No projects yet. Add one under <code>projects/</code>.
          </p>
        )}
        <ul>
          {projects.map((project) => (
            <Project key={project.slug} project={project} />
          ))}
        </ul>
      </nav>

      <footer className="flex shrink-0 items-center gap-0.5 p-2">
        <MenuButton label="Settings" entries={settingsMenu} className={toolButton}>
          <Settings />
        </MenuButton>
        <ToolButton label="Open on phone" onClick={() => openPhone(true)}>
          <Smartphone />
        </ToolButton>
      </footer>
    </>
  )
}

const isMac = /Mac/.test(navigator.platform)

function settingsMenu(): MenuEntry[] {
  const { theme, setTheme, setCommandOpen, setPhoneDialogOpen, toggleSidebar } =
    useEditor.getState()
  const option = (id: Theme, label: string, icon: LucideIcon): MenuEntry => ({
    label,
    icon,
    checked: theme === id,
    onSelect: () => setTheme(id),
  })
  const key = isMac ? '⌘' : 'Ctrl '
  return [
    {
      label: 'Search',
      icon: Search,
      shortcut: `${key}K`,
      onSelect: () => setCommandOpen(true),
    },
    {
      label: 'Open on phone',
      icon: Smartphone,
      onSelect: () => setPhoneDialogOpen(true),
    },
    'separator',
    {
      label: 'Appearance',
      icon: Palette,
      submenu: [
        option('system', 'System', Monitor),
        option('light', 'Light', Sun),
        option('dark', 'Dark', Moon),
      ],
    },
    {
      label: 'Hide sidebar',
      icon: PanelLeft,
      shortcut: desktop && `${key}\\`,
      onSelect: toggleSidebar,
    },
  ]
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="px-2 pb-1 pt-2 text-[11px] font-semibold text-muted-foreground">
      {children}
    </p>
  )
}

function Project({ project }: { project: ProjectEntry }) {
  const { slug } = project
  const params = useParams({ strict: false }) as { project?: string }
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = params.project === slug
  // Open with its project until you fold or unfold it yourself.
  const [choice, setChoice] = useState<boolean | null>(null)
  const open = choice ?? current
  const name = project.project?.name ?? slug

  const play = (inside = '') =>
    void navigate({ to: '/p/$project/play/$', params: { project: slug, _splat: inside } })
  const insidePath = pathname.startsWith(`/p/${slug}/play`)
    ? pathname.slice(`/p/${slug}/play`.length).replace(/^\/+|\/+$/g, '')
    : null
  const screens =
    open && project.hasApp
      ? projectScreens(getHostRouter(), slug).filter((s) => s.url !== null)
      : []

  return (
    <li>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the right-click menu repeats what's reachable elsewhere */}
      <div
        className={cn(
          row,
          'gap-0 pl-0',
          current && pathname === `/p/${slug}` && selected,
        )}
        onContextMenu={contextMenu(() => [
          {
            label: 'Play',
            icon: Play,
            onSelect: () => play(),
            disabled: !project.hasApp,
          },
          ...separated(revealEntries(`projects/${slug}/project.json`)),
        ])}
      >
        <button
          type="button"
          aria-label={open ? `Collapse ${name}` : `Expand ${name}`}
          aria-expanded={open}
          onClick={() => setChoice(!open)}
          className={cn(
            'grid h-7 w-5 shrink-0 place-items-center outline-none focus-visible:ring-2 focus-visible:ring-brand [&_svg]:size-3 [&_svg]:transition-transform',
          )}
        >
          <ChevronRight className={cn(open && 'rotate-90')} />
        </button>
        <Link
          to="/p/$project"
          params={{ project: slug }}
          className="flex h-full min-w-0 flex-1 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Folder />
          <span className="truncate">{name}</span>
        </Link>
      </div>

      {open && (
        <ul>
          <Item
            icon={Frame}
            label="Designs"
            active={pathname === `/p/${slug}/designs`}
            link={{ to: '/p/$project/designs', params: { project: slug } }}
          />
          {project.hasApp && (
            <Item
              icon={Play}
              label="Play"
              active={insidePath === ''}
              link={{ to: '/p/$project/play/$', params: { project: slug, _splat: '' } }}
            />
          )}
          {(project.hasApp ? projectBoards(project) : []).map((board) => (
            <Item
              key={board.slug}
              icon={LayoutGrid}
              label={board.name}
              active={pathname === `/p/${slug}/boards/${board.slug}`}
              link={{
                to: '/p/$project/boards/$board',
                params: { project: slug, board: board.slug },
              }}
            />
          ))}
          {screens.length > 0 && (
            <li className="pl-5">
              <SectionLabel>Screens</SectionLabel>
            </li>
          )}
          {screens.map((screen) => {
            const inside = (screen.url as string).slice(slug.length + 2)
            const file = fileForRoute(screen.routeId, slug)
            return (
              <Item
                key={screen.routeId}
                icon={Smartphone}
                label={screen.name}
                active={inside !== '' && insidePath === inside}
                link={{
                  to: '/p/$project/play/$',
                  params: { project: slug, _splat: inside },
                }}
                menu={() => [
                  { label: 'Play from here', icon: Play, onSelect: () => play(inside) },
                  ...separated(file ? revealEntries(file) : []),
                ]}
              />
            )
          })}
        </ul>
      )}
    </li>
  )
}

/** Nothing to separate when there are no entries. */
function separated(entries: MenuEntry[]): MenuEntry[] {
  return entries.length ? ['separator', ...entries] : []
}

function Item({
  icon: Icon,
  label,
  active,
  link,
  menu,
}: {
  icon: LucideIcon
  label: string
  active: boolean
  link: LinkProps
  menu?: () => MenuEntry[]
}) {
  return (
    <li onContextMenu={menu && contextMenu(menu)}>
      <Link
        {...link}
        aria-current={active ? 'page' : undefined}
        className={cn(row, 'pl-7', active && selected)}
      >
        <Icon />
        <span className="truncate">{label}</span>
      </Link>
    </li>
  )
}
