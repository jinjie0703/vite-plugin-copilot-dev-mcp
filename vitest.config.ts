import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['playground/**', 'node_modules/**', 'dist/**'],
  },
})
