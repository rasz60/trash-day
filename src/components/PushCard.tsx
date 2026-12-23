import { useEffect, useState } from 'react';
import { loadPushKinds, requestAgreement, savePushKinds } from '../lib/push';
import { KINDS } from '../lib/schedule';
import type { KindId, Selection } from '../lib/types';
import { Icon } from './Icon';

/** 종류별 배출일 알림 켜고 끄기 */
export function PushCard({ sel }: { sel: Selection }) {
  const [kinds, setKinds] = useState<KindId[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => void loadPushKinds().then(setKinds), []);
  if (!kinds) return null;

  const toggle = async (id: KindId) => {
    if (busy) return;
    setBusy(true);
    setError('');
    const next = kinds.includes(id) ? kinds.filter((k) => k !== id) : [...kinds, id];
    try {
      if (!kinds.length && !(await requestAgreement())) {
        setError('토스 알림에 동의해야 받을 수 있어요.');
        return;
      }
      await savePushKinds(next, sel);
      setKinds(next);
    } catch {
      setError('알림 설정을 저장하지 못했어요. 다시 시도해주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2><Icon name="bell" size={18} /> 배출일 알림</h2>
      <p className="caption">고른 종류를 내놓는 날, 토스 알림으로 알려드려요.</p>
      <div className="toggles">
        {KINDS.map((k) => (
          <button key={k.id} aria-pressed={kinds.includes(k.id)} disabled={busy} onClick={() => void toggle(k.id)}>{k.short}</button>
        ))}
      </div>
      {error && <p className="notice warn" role="alert">{error}</p>}
    </section>
  );
}
