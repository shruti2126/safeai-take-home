import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const target = `http://127.0.0.1:${process.env.DASHBOARD_API_PORT ?? 8000}`
const proxy = { '/api': { target } }

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
})
