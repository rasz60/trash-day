/** 토스 앱 WebView 안에서 실행 중인지 (SDK도 같은 방식으로 네이티브 브리지를 확인해요) */
export const isInToss = () =>
  typeof window !== 'undefined' && !!(window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView;
