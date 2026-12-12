import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    allowedHosts: ['.trycloudflare.com', '.pinggy.link', '.loca.lt'],
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:3001', ws: true } },
  },
  build: { chunkSizeWarningLimit: 1500 },
});
