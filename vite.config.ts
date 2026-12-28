import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { notebookApi } from './server/api.mjs'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  build: { rollupOptions: { input: {
    main: fileURLToPath(new URL('./index.html', import.meta.url)),
    legacy: fileURLToPath(new URL('./legacy.html', import.meta.url)),
  } } },
  plugins: [react(), {
    name: 'local-notebook-api',
    configureServer(server) { server.middlewares.use(notebookApi) },
    configurePreviewServer(server) { server.middlewares.use(notebookApi) },
  }],
})
