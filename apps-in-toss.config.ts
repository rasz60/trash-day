import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  // 앱인토스 콘솔에 등록할 앱 ID(kebab-case). 콘솔과 다르면 여기와 src/config/brand.ts를 함께 바꿔주세요.
  appName: 'trash-day',
  permissions: [],
  webBundleDir: 'dist',
});
