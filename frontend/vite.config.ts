import { fileURLToPath } from 'node:url'
import { loadEnv, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const frontendDir = fileURLToPath(new URL('.', import.meta.url))
  const backendDir = fileURLToPath(new URL('../backend/', import.meta.url))
  const backendEnv = loadEnv(mode, backendDir, ['APP_PORT'])
  const backendPort = backendEnv.APP_PORT || '80'
  const target = process.env.VITE_API_TARGET || `http://127.0.0.1:${backendPort}`

  return {
    plugins: [tailwindcss(), react()],
    cacheDir: process.env.UI_VISUAL_TEST === '1' ? 'node_modules/.vite-ui-test' : undefined,
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      fs: {
        allow: [frontendDir],
        deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/backend/**'],
      },
      proxy: {
        '/api': { target, changeOrigin: true },
        '/up': { target, changeOrigin: true },
      },
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/up': { target, changeOrigin: true },
      },
    },
  }
})
