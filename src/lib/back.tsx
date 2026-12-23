import { useEffect, useRef, useState } from 'react';
import { closeView, graniteEvent } from '@apps-in-toss/web-framework';
import { BRAND } from '../config/brand';
import { isInToss } from './env';

/**
 * 뒤로가기는 토스 내비게이션 바·시스템 뒤로가기(backEvent)로만 받아요.
 * 미니앱 안에 자체 뒤로가기 버튼을 두면 내비게이션 바 버튼과 겹쳐서 검수에서 반려될 수 있어요.
 *
 * 열린 화면(팝업 → 상세 → 다른 탭 → 온보딩 단계)이 나중에 열린 순서대로 먼저 닫히고,
 * 더 닫을 게 없으면 종료 확인 창을 띄운 뒤 미니앱을 닫아요.
 */
type Entry = { run: () => void };
const stack: Entry[] = [];
let showExit: (() => void) | null = null;

function handleBack() {
  const top = stack[stack.length - 1];
  if (top) top.run();
  else showExit?.();
}

/** active인 동안 뒤로가기를 받아서 onBack을 실행해요. */
export function useBack(active: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return;
    const entry: Entry = { run: () => ref.current() };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}

/** 토스 밖(브라우저 미리보기)에서는 내비게이션 바가 없어서 화면 안 뒤로가기 버튼을 보여줘요. */
export const showInAppBack = () => !isInToss();

/** 받침 유무에 맞는 목적격 조사(을/를). 브랜드 이름을 바꿔도 자연스럽게 읽혀요. */
function objectParticle(word: string) {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return '을(를)';
  return c % 28 ? '을' : '를';
}

/** 앱 최상단에 한 번 두세요. 뒤로가기 구독과 종료 확인 창을 맡아요. */
export function BackRoot() {
  const [exitOpen, setExitOpen] = useState(false);
  useEffect(() => {
    showExit = () => setExitOpen(true);
    let off: (() => void) | undefined;
    if (isInToss()) {
      try {
        off = graniteEvent.addEventListener('backEvent', { onEvent: handleBack, onError: () => {} });
      } catch {
        off = undefined;
      }
    } else {
      // 브라우저 미리보기·테스트용: window.dispatchEvent(new Event('app:back'))
      window.addEventListener('app:back', handleBack);
      off = () => window.removeEventListener('app:back', handleBack);
    }
    return () => {
      off?.();
      showExit = null;
    };
  }, []);
  useBack(exitOpen, () => setExitOpen(false));

  if (!exitOpen) return null;
  const exit = () => {
    setExitOpen(false);
    if (isInToss()) closeView().catch(() => {});
  };
  return (
    <div className="dialog-backdrop" onClick={() => setExitOpen(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="dialog-title">{BRAND.appName}{objectParticle(BRAND.appName)} 종료할까요?</p>
        <div className="dialog-actions">
          <button className="btn-line" onClick={() => setExitOpen(false)}>취소</button>
          <button className="btn-primary" onClick={exit}>종료하기</button>
        </div>
      </div>
    </div>
  );
}
