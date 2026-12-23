import { TossAds, isMinVersionSupported } from '@apps-in-toss/web-framework';
import { isInToss } from './env';

type Version = `${number}.${number}.${number}`;

/** 배너(TossAds.attachBanner)를 쓸 수 있는 토스 앱 최소 버전 */
const MIN_BANNER: Version = '5.241.0';

const versionOk = (v: Version) => {
  try {
    return isMinVersionSupported({ android: v, ios: v });
  } catch {
    return false;
  }
};

const supported = (fn: { isSupported: () => boolean }, minVersion: Version) => {
  try {
    return isInToss() && versionOk(minVersion) && fn.isSupported();
  } catch {
    return false;
  }
};

export const isPlaceholderId = (id: string) => id.startsWith('YOUR_');

/* ---------------- 배너 (TossAds) ---------------- */

let initPromise: Promise<boolean> | null = null;

/** 응답이 없을 때 기다리는 최대 시간. 넘기면 광고 자리를 접어요. */
const INIT_TIMEOUT_MS = 5_000;
const RENDER_TIMEOUT_MS = 8_000;

function initTossAds(): Promise<boolean> {
  if (!supported(TossAds.initialize, MIN_BANNER)) return Promise.resolve(false);
  initPromise ??= new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), INIT_TIMEOUT_MS);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      resolve(ok);
    };
    try {
      TossAds.initialize({
        callbacks: {
          onInitialized: () => done(true),
          onInitializationFailed: () => done(false),
        },
      });
    } catch {
      done(false);
    }
  }).then((ok) => {
    // 실패했으면 다음 화면에서 한 번 더 시도할 수 있게 비워둬요
    if (!ok) initPromise = null;
    return ok;
  });
  return initPromise;
}

/**
 * 배너를 target에 붙이고 정리 함수를 돌려줘요. 붙일 수 없으면 false를 돌려줘요.
 * 실제로 그려지면 onRendered, 못 그리면(재고 없음·오류·정책상 차단·응답 없음) onFail을 한 번 불러요.
 * 어떤 경우에도 예외를 밖으로 던지지 않아요.
 */
export async function attachBanner(
  adGroupId: string,
  target: HTMLElement,
  { onRendered, onFail }: { onRendered: () => void; onFail: () => void },
): Promise<(() => void) | false> {
  try {
    if (isPlaceholderId(adGroupId) || !supported(TossAds.attachBanner, MIN_BANNER)) return false;
    if (!(await initTossAds())) return false;
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      onFail();
    };
    const timer = setTimeout(fail, RENDER_TIMEOUT_MS);
    const { destroy } = TossAds.attachBanner(adGroupId, target, {
      theme: 'light',
      variant: 'card',
      callbacks: {
        onAdRendered: () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          onRendered();
        },
        onNoFill: fail,
        onAdFailedToRender: fail,
      },
    });
    return () => {
      clearTimeout(timer);
      try {
        destroy();
      } catch {
        /* 이미 정리됨 */
      }
    };
  } catch {
    return false;
  }
}
