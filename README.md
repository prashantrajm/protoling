<img src="public/brand/protoling-icon.png" alt="Protoling: a cursor taking flight" width="128" height="128" />

# Protoling

**Prototype mobile apps — screens, navigation and motion — in code.**

Protoling is an open-source starter for prototyping how a mobile app _works and moves_. Each prototype is a small app made of React screens and [TanStack Router](https://tanstack.com/router) routes, animated with [Motion](https://motion.dev). Protoling runs it on a phone frame at real device size, lets you tap through the whole app, compare animation variants side by side, open it full screen on your phone, and turn every timing into SwiftUI and Jetpack Compose code.

> **Status:** early development. Expect breaking changes.

![Protoling's play view: the Orbit example app running on an iPhone 17 Pro frame](docs/screenshots/play.png)

---

## Why Protoling

Once the static design is done, the hardest part is still ahead: defining how the app behaves and moves. Building realistic interactions by dragging layers in a design tool is slow. In code, and especially with coding agents, it's fast.

So Protoling is **code-first**. You (or your agent) write the app. Protoling plays it, shows it, and hands it off. The goal is clear communication between design and engineering: show mobile developers exactly how an interaction looks and feels, with the values they need to rebuild it natively.

It runs entirely on your machine. There's no hosted version, no account and no database.

## Getting started

Requires [Bun](https://bun.sh) 1.2 or later.

```bash
git clone <repository-url> my-prototypes
cd my-prototypes
bun install
bun run app
```

This opens Protoling in its own desktop window. (`bun run dev` still runs it in a browser at [localhost:3000](http://localhost:3000).) The bundled **Orbit** project is a complete example: onboarding, a tab bar app, a pushed detail screen and a draggable sheet. Keep it as a reference or delete `projects/orbit` once you've added your own.

### On your phone

In the desktop app, choose **File → Allow Phones on This Wi-Fi**. In a browser, run `bun run dev:phone` instead. Either one lets anyone on your local network open your prototypes while it's on. Click **Open on phone** and scan the QR code. The app fills the screen with no controls:

- **Three-finger tap** shows a menu for switching variants and exiting. Tap again to hide it.
- With a keyboard, **⌘ .** (or **Ctrl .**) toggles the menu; **Esc** closes it, then exits.

## How a prototype is built

```
projects/my-app/
  project.json              { "name": "My app", "device": "iphone-17-pro" }
  app/                      TanStack file routes, mounted at /my-app
    route.tsx               the app's root layout
    index.tsx               e.g. redirect to the first screen
    _tabs/route.tsx         a tab bar layout (pathless)
    _tabs/home/route.tsx    a screen at /my-app/home
    _tabs/home/detail.tsx   pushed from home: /my-app/home/detail
  boards/compare.ts         optional: app states side by side
  shared/                   components and data your screens share
```

Each project is a mini app inside Protoling. Its routes are ordinary TanStack Router files, so links and params are type-checked, and tools and agents that know TanStack already know how to write them.

### A screen

```tsx
// projects/my-app/app/_tabs/home/route.tsx
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { StackScreen, spring, tween, useMotion } from '@/runtime'

export const Route = createFileRoute('/my-app/_tabs/home')({
  staticData: {
    screen: {
      name: 'Home',
      motion: {
        enter: spring(0.45, 0.15), // visualDuration in seconds, bounce
      },
      variants: {
        'soft-spring': { name: 'Soft spring', motion: { enter: spring(0.7, 0.35) } },
        'quick-fade': { name: 'Quick fade', motion: { enter: tween(0.18, 'easeOut') } },
      },
    },
  },
  component: Home,
})

function Home() {
  const enter = useMotion('enter')
  const navigate = useNavigate()
  return (
    <StackScreen>
      <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={enter}>
        Home
      </motion.h1>
      <button onClick={() => navigate({ to: '/my-app/home/detail' })}>Open detail</button>
    </StackScreen>
  )
}
```

- `staticData.screen` makes a route a **screen**: it gets a name, **motion tokens** and **variants**, and shows up on boards and in the sidebar.
- `useMotion(key)` returns a ready-made Motion `transition` with the active variant and slow motion applied. Every token can be copied as SwiftUI and Compose code.
- Variants are chosen in the URL (`?v=home:soft-spring`), so a link reproduces exactly what you saw. `useVariant()` lets a variant change structure as well as timing.

### Native-style navigation, from plain routes

Protoling doesn't ship a navigation library. A few pieces make TanStack routes behave like a native app:

| You write | You get |
| --- | --- |
| A nested child route with `staticData.presentation: 'push'` and a `transition` | An iOS-style push. The parent stays mounted underneath, with parallax and edge swipe-back. |
| `presentation: 'sheet'` | A sheet over the whole app, tab bar included. The app behind scales down; drag down to dismiss. |
| `presentation: 'fullScreen'` | A full-screen modal. |
| `useDismiss()` | Back: plays the presentation in reverse, then navigates. |
| A pathless layout with `useTabs({ … })` | A tab bar where each tab remembers its stack. |

The parent screen renders its content in `<StackScreen>`, which layers the matched child route on top.

### Runtime API

Everything comes from `@/runtime`:

| Export | Purpose |
| --- | --- |
| `spring(visualDuration, bounce)`, `tween(duration, ease)` | Motion tokens. |
| `useMotion(key)` | The token's Motion `transition` for the nearest screen. |
| `useVariant()` | `{ id, name, index, variants, setVariant }` for the nearest screen. |
| `StackScreen`, `useDismiss()` | Push, sheet and full-screen presentation, and dismissing. |
| `useTabs(roots)` | `{ active, select }` for a tab bar. |
| `useDevice()` | Device size, safe areas, and where the app is running. |
| `usePlayback()` | `{ playing, timeScale }`. Gate looping animations on `playing`. |
| `defineBoard({ name, frames })` | A curated board. |

### Layout inside the phone

A screen on a board is a 402 px box inside a desktop window, so `100vh` and viewport media queries would read the browser, not the phone. Inside a screen:

- Use `h-full` / `w-full`, flex, or container units (`cqw`, `cqh`). Every frame is a size container.
- Use the `--safe-top`, `--safe-bottom`, `--safe-left` and `--safe-right` CSS variables for insets. They match the device on desktop and use the real `env(safe-area-inset-*)` on a phone.
- `position: fixed` is contained by the frame.

## A look around

**Boards** put app states side by side. Here, three variants of the same screen run next to each other:

![A board comparing three variants of the Today screen, with the Soft spring variant selected](docs/screenshots/board.png)

Every project also gets an **All screens** board, with arrows taken from its routes. Light, dark and system themes:

![The All screens board in dark mode: eight live screens of the Orbit app in a row, with Push and Sheet arrows between them](docs/screenshots/board-dark.png)

![The Orbit project page in dark mode, with live previews of the app and its boards](docs/screenshots/project-dark.png)

## Sharing a prototype

Any app URL opened on its own, like `/orbit/today`, shows **just the app**: alone in a phone frame on a desktop browser, and edge to edge on a phone. That's the link to send.

To get it, use **Share** in the play view (next to replay and slow motion), which can **copy the preview link** or **open the preview** in a new tab. Each frame on a board has a copy-link button too. The link is the site you're on plus the app's path, screen and variant, so it's `localhost` when you're running locally and your own domain when Protoling is deployed. There's nothing to configure.

Preview links open in **preview mode**: the hidden menu offers **Restart**, and nothing in the preview points to Protoling's tooling. Only on your own dev server (`bun run dev`) does the menu also offer **Exit preview**, back to the project. On a deployed full build, the tooling is still there at `/p/...` for your team; it just isn't linked from the preview.

To send it to a client or teammate, deploy a **share build**. It contains only the prototypes, with none of Protoling's tooling: no sidebar, boards, chat or handoff code, and no other projects.

1. Choose what to share in `protoling.config.ts`:

   ```ts
   export default defineConfig({
     share: {
       projects: ['orbit'],       // leave out to include every project
       start: '/orbit/welcome',   // where the site's root URL goes
     },
   })
   ```

2. Build it:

   ```bash
   bun run build:share   # writes dist/
   bun run preview       # optional: try it locally
   ```

In a share build, the root URL and anything outside the shared projects go to `start`, and nothing at all leads to tooling, because it isn't in the build. Links keep their screen and variant (`?v=…`), so you can send exactly the version you want feedback on.

### Deploying

The build is a static site. Hosts must serve `index.html` for every path, so deep links like `/orbit/today/detail` still work after a refresh.

- **Vercel:** import the repository and set the build command to `bun run build:share` and the output directory to `dist`. The included `vercel.json` handles deep links.
- **Cloudflare Pages:** set the build command to `bun run build:share` and the output directory to `dist`. Pages treats a site without a `404.html` as a single-page app, so deep links work as they are. You can also build locally and upload with `bunx wrangler pages deploy dist`.

A deployed share build is public to anyone with the link. For confidential work, turn on your host's access protection, such as Vercel's password protection or Cloudflare Access.

## Using Protoling

| Surface | What it's for |
| --- | --- |
| **Play** | The whole app on a phone frame. Tap through it like the real thing. The URL follows the app, so any state is a shareable link. |
| **Boards** | App states side by side, each one live. Every project gets **All screens** automatically; arrows show which screen presents which, taken from the routes. Curated boards (`boards/*.ts`) put, say, three variants of one screen next to each other. |
| **Designs** | Try ideas as plain HTML on a canvas. See [Designs](#designs). |
| **Chat** | Ask Claude Code or Codex to change what you're looking at (desktop app). See [Chat](#chat). |
| **Phone** | The app full screen on a real device. |

### Shortcuts

| Key | Action |
| --- | --- |
| ⌘K | Command palette: jump to any screen or board, switch theme |
| R | Replay |
| S | Slow motion (4× slower) |
| 1–9 | Switch variant of the screen on top |
| ⌘J | Show or hide chat (desktop app) |
| Shift 1 | Fit a board to the window |
| ⌘\ | Show or hide the sidebar (desktop app) |
| ⌘R | Replay, even while the prototype has focus (desktop app) |
| ⌘+ / ⌘− / ⌘0 / ⌘9 | Zoom a board in, out, to actual size, to fit (desktop app) |
| ⌘[ / ⌘] | Back and forward (desktop app) |
| Esc | Leave play mode, or deselect on a board |

Slow motion applies to timings that come from `useMotion()` and presentation transitions. Transitions written as literals inside a screen run at normal speed.

## Installing it as a Mac app

```sh
bun run dmg
```

This builds `release/Protoling-<version>-<chip>.dmg` on your own Mac, from what git tracks. Open it and drag Protoling to Applications. To update, build again and replace the app.

The installed app keeps its files in `~/Protoling`. Your work is in `~/Protoling/projects`, and updates never touch that folder or `protoling.config.ts`; everything else there is replaced. It's separate from `bun run app`, with its own projects and chats, so you can use both.

The app is signed for your Mac only. To give it to someone else without a warning from macOS, it needs an Apple Developer ID and notarization.

`bun run check:desktop release/Protoling.app` runs the desktop checks on the built app.

## Designs

Every project has a **Designs** canvas for trying ideas before building them. A design is one HTML file in `projects/<name>/designs/`, so you, an agent or any editor can make one, and it appears on the canvas as soon as it's saved. Drag and resize designs in the desktop app; their places are kept in `layout.json` in the same folder.

Ask in chat for "three directions for the home screen", select the one you like, and ask to build it as a screen.

Designs run in a sandbox and aren't part of share builds.

## Chat

The desktop app has a chat panel that runs the [Claude Code](https://claude.com/claude-code) or [Codex](https://developers.openai.com/codex/cli) already installed on your computer, signed in with your own account. Protoling finds them by itself. It never asks for, reads or stores a key or password, and usage counts towards your own plan.

Each message includes which project, screen and variant you're looking at, so "make this calmer" works. Each project has one conversation, saved on your computer.

Agents started from chat can read files and change anything in `projects/`, and are refused elsewhere. Claude Code can also run `bun run snap`, `typecheck` and `lint`; Codex runs commands in its own sandbox, where `snap` doesn't work. Both get tools for placing, deleting (to the Trash) and looking at designs, and for looking at running screens. The tools listen on your computer only and need a password that changes every time the app starts. Your own Claude Code and Codex settings still apply and can allow more.

Chat runs in its own view, separate from your prototypes, so a prototype can't start an agent or read your conversations. A project is still code that runs on your computer, and agents read its files, so only open projects you trust.

## Working with coding agents

[AGENTS.md](AGENTS.md) explains the conventions to coding agents (Claude Code reads it through `CLAUDE.md`). It asks them to check their work with:

```bash
bun run snap my-app/home "my-app/home/detail?id=3"   # PNGs in snaps/
bun run snap my-app/home --frames 6                  # a strip of an animation
bun run snap my-app/home --device iphone-se
```

`snap` starts Protoling, renders each URL on a phone frame with your installed Chrome, and fails if the page throws.

## Handoff

Right-click a frame on a board, or open **Share** in the play view, and choose **Copy handoff** to get a screen's motion as SwiftUI, Compose or Motion code. Values are computed from the same physics Motion runs; unit tests check them against Motion's own spring generator.

For a spring with `visualDuration` _d_ and `bounce` _b_ (mass 1):

| Platform | Code |
| --- | --- |
| SwiftUI | `.spring(duration: 1.2 × d, bounce: b)`. For negative bounce it exports exact `.interpolatingSpring(mass:stiffness:damping:)`, since the two libraries shape overdamped springs differently. |
| Jetpack Compose | `spring(dampingRatio = 1 − b, stiffness = (2π / 1.2d)²)` for bounce ≥ 0; exact values otherwise. |

Tweens export as cubic Béziers. Motion's `circ`, `backInOut` and `anticipate` easings aren't Béziers, so those are exported as the closest curve and flagged as approximate.

## Scripts

| Command | Description |
| --- | --- |
| `bun run app` | Open the desktop app |
| `bun run dmg` | Build the Mac app and its DMG, locally |
| `bun run check:desktop` | Start the desktop app and test it end to end |
| `bun run dev` | Start Protoling at localhost:3000 |
| `bun run dev:phone` | Same, reachable from other devices on your network |
| `bun run snap <urls>` | Render app states to PNGs |
| `bun run build` | Typecheck and build a static copy of everything, tooling included |
| `bun run build:share` | Build only the prototypes, for sharing (see [Sharing a prototype](#sharing-a-prototype)) |
| `bun run preview` | Serve that build locally |
| `bun run test` | Unit tests (Vitest) |
| `bun run lint` | Lint and check formatting (Biome) |
| `bun run format` | Fix formatting |

## Tech stack

[Vite](https://vite.dev), [TanStack Router](https://tanstack.com/router), [React 19](https://react.dev), [Motion](https://motion.dev), [React Flow](https://reactflow.dev), [Tailwind CSS v4](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com), [Zustand](https://zustand.docs.pmnd.rs), [Shiki](https://shiki.style), [cmdk](https://cmdk.paco.me), [Biome](https://biomejs.dev), [Vitest](https://vitest.dev) and [Bun](https://bun.sh).

## Project structure

```
projects/              your prototypes (Orbit is the example)
desktop/               the Electron app: window, menu and local server
src/
  runtime/             the API prototypes import from @/runtime
  components/app/      the host around every mini app: device, safe areas, phone menu
  chat/                the desktop chat view, kept apart from prototypes
  components/          boards, project, shell, ui (shadcn)
  lib/                 devices, motion maths, handoff, boards, workspace
  routes/host/         Protoling's own pages
scripts/snap.ts        render app states to PNGs
protoling.config.ts    what a share build includes
docs/screenshots/      images used in this README
vite/                  project discovery and the read-only dev endpoint
```

## Contributing

Contributions are welcome: bug reports, ideas, docs and pull requests. Read the [contributing guide](CONTRIBUTING.md) to get set up, and please follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in the [security policy](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Synonymy
