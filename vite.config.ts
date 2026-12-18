import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost', port: 5173, strictPort: true,
    proxy: { '/backend': { target: 'http://127.0.0.1:4311', changeOrigin: false, rewrite: path => path.replace(/^\/backend/, '') } },
  },
});
