import { defineConfig } from 'vite-plus'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [tanstackStart(), viteReact()],
  optimizeDeps: { exclude: ['@napi-rs/canvas'] },
  ssr: { external: ['mysql2', 'redis', '@napi-rs/canvas'] },
  fmt: {
    semi: false,
    singleQuote: true,
    ignorePatterns: ['src/routeTree.gen.ts', 'src/legend-data.ts'],
  },
  lint: { ignorePatterns: ['src/routeTree.gen.ts', 'dist/**'] },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
})
