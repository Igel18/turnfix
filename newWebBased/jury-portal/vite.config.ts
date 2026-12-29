import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/jury/', // Set base path for assets when served under /jury route
  resolve: {
    // Shared is linked locally and must use the portal's React instance.
    dedupe: ['react', 'react-dom'],
  },
  // Pre-bundle @turnfix/shared so Vite converts CJS → ESM properly
  optimizeDeps: {
    include: ['@turnfix/shared', '@turnfix/shared/dist/scoreFormatter'],
  },
  // Also handle CJS → ESM for production builds (Rollup)
  build: {
    commonjsOptions: {
      include: [/node_modules/, /shared[\\/]dist/],
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false
      },
      '/assets': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false
      }
    }
  }
})
