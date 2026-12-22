import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // The exported text is outside this folder.
  server: { fs: { allow: ['.', '../data/text'] } },
  test: { environment: 'jsdom', globals: true },
})
