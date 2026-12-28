import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { quasar, transformAssetUrls } from '@quasar/vite-plugin'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url)))

export default defineConfig({
  plugins: [vue({ template: { transformAssetUrls } }), quasar()],
  define: { __VERSION__: JSON.stringify(version) },
})
