import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles.css'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Chat } from './Chat'

/**
 * Chat is its own page in its own view, because it can start agents that edit
 * files. Never import routes, projects or anything that loads them here:
 * prototype code must not run beside it.
 */
const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <TooltipProvider delayDuration={400}>
      <Chat />
    </TooltipProvider>
  </StrictMode>,
)
