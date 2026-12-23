import { Share } from '@apps-in-toss/web-framework';
import { BRAND } from '../config/brand';
import { isInToss } from './env';

/** 우리 동네 일정을 글로 공유해요. 토스 밖(미리보기)에서는 클립보드에 복사해요. */
export async function shareText(text: string): Promise<'shared' | 'copied'> {
  if (isInToss()) {
    const link = await Share.createLink({ path: `intoss://${BRAND.appId}` });
    await Share.sendMessage({ message: `${text}\n${link}` });
    return 'shared';
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
