import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    proxy: 'src/proxy/index.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  target: 'node16',
  external: ['vite'],
})

