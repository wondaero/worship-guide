import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages가 main 브랜치 루트를 그대로 배포하므로,
 * 원본 HTML은 app/ 에 두고 빌드 결과(index.html + assets/)를 저장소 루트에 만든다.
 */
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [react()],
  build: {
    outDir: '..',
    emptyOutDir: false,
  },
});
