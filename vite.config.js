import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      // Keep Vite's default exclusions and block legacy local uploads.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/uploads/**', '**/floorenv/**'],
    },
  },
})
