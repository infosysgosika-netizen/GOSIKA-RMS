import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const distDir = path.join(root, 'frontend', 'dist')
const publicDir = path.join(root, 'backend', 'public')
const spaViewPath = path.join(root, 'backend', 'resources', 'views', 'spa.blade.php')

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('frontend/dist/index.html not found. Run `npm --prefix frontend run build` first.')
  process.exit(1)
}

const targetAssets = path.join(publicDir, 'assets')
fs.rmSync(targetAssets, { recursive: true, force: true })
fs.cpSync(path.join(distDir, 'assets'), targetAssets, { recursive: true })

for (const file of ['favicon.svg', 'icons.svg']) {
  const src = path.join(distDir, file)
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(publicDir, file))
  }
}

fs.copyFileSync(path.join(distDir, 'index.html'), spaViewPath)
console.log('Synced frontend/dist into backend/public and backend/resources/views/spa.blade.php')
