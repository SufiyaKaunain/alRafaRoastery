import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootEnvDir = path.resolve(__dirname, '..')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootEnvDir, '')
  const backendPort = env.PORT || '5000'
  const storePort = Number(env.VITE_STORE_PORT || 5173)

  return {
    envDir: rootEnvDir,
    plugins: [react()],
    server: {
      port: storePort,
      proxy: {
        '/api': `http://localhost:${backendPort}`
      }
    }
  }
})
