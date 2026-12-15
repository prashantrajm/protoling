import { defineConfig } from './vite/config.ts'

export default defineConfig({
  share: {
    // Which projects to include. Leave out to include every project.
    // projects: ['orbit'],
    // Where the site's root URL goes. Defaults to the first project.
    // start: '/orbit/welcome',
  },
})
