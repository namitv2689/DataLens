import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // Pass every /api request on to the Python backend.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
