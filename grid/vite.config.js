import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `--mode electron` is used by the Electron scripts in package.json.
// It builds into dist-app/ (so the GitHub Pages build in dist/ is untouched)
// and strips the GoatCounter analytics tag, which can't load in the desktop app.
const stripAnalytics = () => ({
  name: 'strip-analytics',
  transformIndexHtml(html) {
    return html.replace(/\s*<script data-goatcounter[^>]*><\/script>/, '')
  },
})

export default defineConfig(({ mode }) => {
  const isElectron = mode === 'electron'
  return {
    plugins: [react(), isElectron && stripAnalytics()].filter(Boolean),
    base: '/',   // ← replace with your actual repo name
    assetsInclude: ['**/*.svg'],
    build: {
      outDir: isElectron ? 'dist-app' : 'dist',
    },
  }
})
