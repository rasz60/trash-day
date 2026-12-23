import { Notification, User } from '@apps-in-toss/web-framework';
import config from '../config/push.json';
import { isInToss } from './env';
import { appStorage } from './storage';
import type { KindId, Selection } from './types';

/**
 * 배출일 토스 알림
 * - 알림에 동의한 사용자만 서버(Supabase)에 저장해요: 토스 익명 키, 지역·동네 코드, 알림 받을 종류.
 * - 발송은 GitHub Actions가 매일 오후에 해요 (scripts/notify.mjs).
 */
const KEY = 'push.v1';
export const pushAvailable = () => isInToss() && !!(config.supabaseUrl && config.supabaseAnonKey && config.templateCode);

async function rpc(fn: string, body: object) {
  const user = await User.getAnonymousKey();
  if (user?.type !== 'HASH' || !user.hash) throw new Error('익명 키를 가져오지 못했어요');
  const res = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_anon_key: user.hash, ...body }),
  });
  if (!res.ok) throw new Error(`서버 저장 실패 (${res.status})`);
}

export function requestAgreement(): Promise<boolean> {
  return new Promise((resolve) => {
    let cleanup: (() => void) | undefined;
    const done = (ok: boolean) => {
      cleanup?.();
      resolve(ok);
    };
    try {
      if (!Notification.requestAgreement.isSupported()) return resolve(false);
      cleanup = Notification.requestAgreement({
        options: { templateCode: config.templateCode },
        onEvent: ({ type }) => done(type === 'newAgreement' || type === 'alreadyAgreed'),
        onError: () => done(false),
      });
    } catch {
      done(false);
    }
  });
}

export async function loadPushKinds(): Promise<KindId[]> {
  try {
    const v = JSON.parse((await appStorage.get(KEY)) ?? '[]');
    return Array.isArray(v) ? v.filter((k) => ['general', 'food', 'recycle'].includes(k)) : [];
  } catch {
    return [];
  }
}
/** 서버 저장이 성공한 뒤에만 기기에 남겨요. 빈 목록이면 서버 정보를 지워요. */
export async function savePushKinds(kinds: KindId[], sel: Selection) {
  if (kinds.length) await rpc('save_subscription', { p_region: sel.region, p_spot: sel.spot, p_schedule: sel.schedule, p_kinds: kinds });
  else await rpc('delete_subscription', {});
  await appStorage.set(KEY, JSON.stringify(kinds));
}
