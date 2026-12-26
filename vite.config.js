import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// `base` lets the app be hosted under a GitHub Pages project path
// (e.g. https://user.github.io/wreckfest-race-log/). It is set via
// VITE_BASE_PATH at build time so local dev still serves at /.
export default defineConfig({
  plugins: [vue()],
  base: process.env.VITE_BASE_PATH || '/',
  build: {
    rollupOptions: {
      output: {
        // the replay's 3D library in a chunk of its own, apart from the page's code: it changes only when the library
        // is upgraded, so a site update leaves it cached in visitors' browsers
        // Helpers it and the rest of the site use (Vite's own module preloader) get a small chunk of their own: left
        // to rollup they'd land in the three chunk, and every page would load it for them.
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three'
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'helpers'
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true
  }
})
