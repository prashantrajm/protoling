import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/orbit/')({
  beforeLoad: () => {
    throw redirect({ to: '/orbit/welcome', replace: true })
  },
})
