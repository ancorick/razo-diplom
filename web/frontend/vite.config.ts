/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'
import { jobFetchPlugin } from './server/jobFetch.ts'

/**
 * The browser talks to the backend through this server: /backend/api/* → http://localhost:4000/api/*.
 * Same origin, so it works from other devices on the network (npm run dev:network) and needs no CORS.
 * (/api/vacancy itself is served by jobFetchPlugin, hence the separate prefix.)
 */
const backend: Record<string, ProxyOptions> = {
  '/backend': {
    target: process.env.API_TARGET ?? 'http://localhost:4000',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/backend/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), jobFetchPlugin()],
  server: { proxy: backend },
  preview: { proxy: backend },
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
  },
})
