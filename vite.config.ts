import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function laravelHotFile(): Plugin {
  const hotPath = path.resolve(import.meta.dirname, 'public/hot')
  const cleanup = () => {
    if (fs.existsSync(hotPath)) {
      fs.rmSync(hotPath, { force: true })
    }
  }

  return {
    name: 'laravel-hot-file',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const address = server.httpServer?.address()
        const port = typeof address === 'object' && address ? address.port : 5173
        fs.mkdirSync(path.dirname(hotPath), { recursive: true })
        fs.writeFileSync(hotPath, `http://127.0.0.1:${port}`)
      })
      process.once('SIGINT', cleanup)
      process.once('SIGTERM', cleanup)
      process.once('exit', cleanup)
    },
  }
}

export default defineConfig(({ command }) => ({
  plugins: [react(), laravelHotFile()],
  base: command === 'build' ? '/build/' : '/',
  publicDir: false,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './resources/js'),
    },
  },
  build: {
    outDir: 'public/build',
    emptyOutDir: true,
    manifest: 'manifest.json',
    rollupOptions: {
      input: 'resources/js/main.tsx',
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    cors: true,
    origin: 'http://127.0.0.1:5173',
  },
}))
