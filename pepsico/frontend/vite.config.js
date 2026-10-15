import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = (env.VITE_PROXY_TARGET || env.VITE_API_BASE || 'http://localhost:5001').replace(/\/$/, '')

  return {
    plugins: [react()],
    server: {
      port: Number(env.VITE_DEV_PORT || 5173),
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false
        },
        '/brands': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false
        }
      }
    },
    build: {
      chunkSizeWarningLimit: 1000,
      sourcemap: false,
      minify: 'esbuild',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Face-API - heavy AI model (~1.3MB), lazy loaded only for facial verify
            if (id.includes('@vladmandic/face-api') || id.includes('face-api.js')) {
              return 'vendor-face-api'
            }
            // PDF & Canvas export - only needed for generating PDF invoices/reports
            if (id.includes('jspdf')) {
              return 'vendor-jspdf'
            }
            if (id.includes('html2canvas')) {
              return 'vendor-html2canvas'
            }
            // React Core - aggressively cached across all pages
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/react-router-dom/')) {
              return 'vendor-react'
            }
            // Framer motion - separate chunk so initial DOM paint is instant
            if (id.includes('node_modules/framer-motion/')) {
              return 'vendor-framer-motion'
            }
            // Supabase client SDK
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase'
            }
            // Icons
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons'
            }
          }
        }
      }
    }
  }
})
