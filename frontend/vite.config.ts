import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  envDir: '..',
  server: {
    port: 3000,
    strictPort: true,
    // Dev only: the browser calls same-origin /api/v1 paths, which the
    // dockerised TLS gateway (port 4430) serves. Without this proxy a dev
    // server build has no backend and every request 404s.
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_TARGET ?? 'https://localhost:4430',
        changeOrigin: true,
        secure: false,
        // Chat upgrades /api/v1/ws/chat to a WebSocket through this proxy.
        ws: true,
      },
      // The admin dashboard reads live service health from the status page.
      '/status': {
        target: process.env.VITE_DEV_API_TARGET ?? 'https://localhost:4430',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    port: 3000,
    strictPort: true,
  },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
})
