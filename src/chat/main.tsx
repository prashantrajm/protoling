import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles.css'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Chat } from './Chat'

// Never import routes or projects here: chat can start agents that edit files,
// so prototype code must not run beside it.
const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <TooltipProvider delayDuration={400}>
      <Chat />
    </TooltipProvider>
  </StrictMode>,
)
