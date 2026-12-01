import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Le CORS du backend n'autorise que http://localhost:5173 : si ce port est pris,
  // mieux vaut échouer clairement que basculer silencieusement sur 5174 (login cassé).
  server: { port: 5173, strictPort: true },
  // Vitest transforme encore via esbuild (pas oxc) : sans ça les fichiers de test
  // ne reconnaissent pas le JSX automatique de React 19.
  esbuild: process.env.VITEST ? { jsx: 'automatic' } : undefined,
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
    },
  },
})
