import react from '@vitejs/plugin-react';
import aitDevtools from '@apps-in-toss/devtools/unplugin';
import { defineConfig } from 'vite';

export default defineConfig({
  // 미니앱 번들과 GitHub Pages(하위 경로) 모두에서 상대 경로로 파일을 찾도록 './'로 둬요.
  base: './',
  // aitDevtools: 브라우저 개발 중 앱인토스 SDK를 mock으로 바꿔주는 도구예요. 프로덕션 빌드에서는 꺼져요.
  plugins: [react(), aitDevtools.vite()],
});
