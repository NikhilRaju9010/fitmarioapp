import { defineConfig } from 'vite';

export default defineConfig(({ command, mode }) => ({
  // A browser demo must never replace the deployable Mini App.
  build: { outDir: mode === 'mock' ? 'dist-mock' : 'dist' },
  define: command === 'build' && mode !== 'mock' ? { 'import.meta.env.VITE_MOCK': '"0"' } : {},
}));
