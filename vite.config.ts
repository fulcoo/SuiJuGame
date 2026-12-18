import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: 'www',
    emptyOutDir: true,
    sourcemap: false,
    target: ['es2020', 'safari14'],
    assetsInlineLimit: 4096
  },
  server: {
    port: 5173,
    host: '0.0.0.0'
  }
});
