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
        }
      }
    },
    build: {
      chunkSizeWarningLimit: 1200,
      sourcemap: true,
      minify: 'esbuild',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Heavy face-api model - strictly lazy loaded only when performing face verification
            if (id.includes('@vladmandic/face-api') || id.includes('face-api.js')) {
              return 'vendor-face-api'
            }
            // PDF & Canvas export utilities (jspdf, html2canvas, fflate) - strictly lazy-loaded on export/invoice actions
            if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('canvg') || id.includes('fflate') || id.includes('brotli')) {
              return 'vendor-pdf-export'
            }
            // Supabase client libraries
            if (id.includes('@supabase')) {
              return 'vendor-supabase'
            }
            // Framer Motion animation engine
            if (id.includes('framer-motion')) {
              return 'vendor-framer-motion'
            }
          }
        }
      }
    }
  }
})
