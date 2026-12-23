import { useEffect, useRef, useState } from 'react';
import { attachBanner } from '../lib/ads';
import { isInToss } from '../lib/env';

/**
 * 토스애즈 배너 자리.
 * - 토스 앱 안 + 실제 광고 ID: 배너를 붙이고, 그려진 뒤에만 자리를 보여줘요.
 *   재고 없음·오류·정책상 차단·응답 없음(8초)이면 자리를 접어요. 광고 문제로 화면이 깨지지 않아요.
 * - 브라우저 미리보기에서는 점선 자리표시를, 토스 앱 안에서 ID가 아직 'YOUR_...'이면 아무것도 안 보여요.
 */
export function AdBanner({ adGroupId, label }: { adGroupId: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'pending' | 'live' | 'placeholder' | 'hidden'>('pending');

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    if (!ref.current) return;
    attachBanner(adGroupId, ref.current, {
      onRendered: () => !cancelled && setState('live'),
      onFail: () => !cancelled && setState('hidden'),
    }).then((res) => {
      if (cancelled) {
        if (res) res();
        return;
      }
      if (res) {
        cleanup = res; // 실제로 그려지면 onRendered에서 'live'로 바꿔요
      } else {
        // 토스 앱 밖(브라우저 미리보기)에서는 자리 확인용 박스를, 토스 앱 안에서는 접어요.
        setState(isInToss() ? 'hidden' : 'placeholder');
      }
    }).catch(() => !cancelled && setState('hidden'));
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [adGroupId]);

  if (state === 'hidden') return null;
  // 광고가 그려지기 전(pending)에는 자리를 차지하지 않게 접어 둬요 → 막혀도 빈 칸이 남지 않아요
  return (
    <div className={`ad-slot ${state}`}>
      <div ref={ref} />
      {state === 'placeholder' && <div className="ad-placeholder">광고 · {label}</div>}
    </div>
  );
}
