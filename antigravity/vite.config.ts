import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Vercel serves clean nested paths (/view/20250701) from root '/';
  // GitHub Pages serves from subpath (/worship-guide/antigravity/) using './'.
  base: process.env.VERCEL ? '/' : './',
  plugins: [react()],
});
