import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// Built to /haps-hub/ on GitHub Pages; served from / while developing on localhost:5173.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/haps-hub/' : '/',
  envDir: '..',
  plugins: [react()],
  define: {
    __APP_NAME__: JSON.stringify(pkg.name),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: true },
}));
