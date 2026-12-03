import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  esbuild: mode === 'test' ? { jsx: 'automatic' } : undefined,
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
  server: {
    proxy: {
      '/wp-json': {
        target: loadEnv(mode, process.cwd(), '').WORDPRESS_PROXY_TARGET || 'http://fenix-portal.local',
        changeOrigin: true,
      }
    }
  }
}))