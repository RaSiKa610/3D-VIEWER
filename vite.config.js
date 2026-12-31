import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { PORT } = loadEnv(mode, '.', 'PORT')
  // Preserve the browser-facing Host so same-origin uploads pass the API check.
  const api = { target: `http://127.0.0.1:${PORT || 5000}`, changeOrigin: false }
  return {
    plugins: [react()],
    worker: { format: 'es' },
    server: {
      proxy: { '/upload-floorplan': api, '/health': api },
      fs: {
        // Keep Vite's default exclusions and block legacy local uploads.
        deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/uploads/**', '**/floorenv/**'],
      },
    },
  }
})
