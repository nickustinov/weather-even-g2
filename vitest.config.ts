import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so tests run without the Tailwind plugin.
export default defineConfig({
  test: {
    include: ['g2/**/*.test.ts', 'widget/**/*.test.ts'],
    environment: 'node',
  },
})
