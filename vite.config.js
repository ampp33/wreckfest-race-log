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
        // the replay's two 3D libraries in chunks of their own, apart from the page's code: they change only when the
        // libraries are upgraded, so a site update leaves them cached in visitors' browsers
        // Helpers both they and the rest of the site use (tslib's, Vite's own module preloader) get a small chunk of
        // their own: left to rollup they'd land in the deck.gl chunk, and every page would load it for them.
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three'
          if (/\/node_modules\/@(deck|luma|loaders|math|probe)\.gl\//.test(id)) return 'deckgl'
          if (id.includes('/node_modules/tslib/') || id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'helpers'
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true
  }
})
