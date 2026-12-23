import { Storage } from '@apps-in-toss/web-framework';
import { isInToss } from './env';

/** 토스 앱 안에서는 앱인토스 Storage를, 일반 브라우저(개발 중)에서는 localStorage를 써요. */
export const appStorage = {
  async get(key: string): Promise<string | null> {
    if (isInToss()) {
      try {
        return await Storage.getItem(key);
      } catch {
        /* 아래 localStorage로 대체 */
      }
    }
    return localStorage.getItem(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (isInToss()) {
      try {
        return await Storage.setItem(key, value);
      } catch {
        /* 아래 localStorage로 대체 */
      }
    }
    localStorage.setItem(key, value);
  },
};
