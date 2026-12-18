import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'fs'
import { resolve } from 'path'

function generateFrontendSbomPlugin(): Plugin {
  return {
    name: 'generate-frontend-sbom',
    generateBundle() {
      const pkgPath = resolve(__dirname, 'package.json')
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
        dependencies?: Record<string, string>
      }
      const deps = pkg.dependencies ?? {}
      const items = Object.entries(deps)
        .map(([name, range]) => {
          let version = range.replace(/^[~^>=<\s]+/, '')
          try {
            const depPkgPath = resolve(__dirname, 'node_modules', ...name.split('/'), 'package.json')
            const depPkg = JSON.parse(readFileSync(depPkgPath, 'utf-8')) as { version?: string }
            if (depPkg.version) {
              version = depPkg.version
            }
          } catch {
            // Fallback to cleaned package.json range if node_modules entry is unavailable
          }
          const purlName = name.startsWith('@') ? name.replace(/@/g, '%40') : name
          return {
            group: 'npm',
            name,
            version,
            purl: `pkg:npm/${purlName}@${version}`,
          }
        })
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))

      this.emitFile({
        type: 'asset',
        fileName: 'sbom-frontend.json',
        source: JSON.stringify(items, null, 2),
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), generateFrontendSbomPlugin()],
  base: './',
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-vue': ['vue', 'vue-router', 'pinia'],
          'vendor-i18n': ['vue-i18n'],
          'vendor-http': ['axios'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})
