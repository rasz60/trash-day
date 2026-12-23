import { useEffect, useState } from 'react';
import { AdBanner } from '../components/AdBanner';
import { Icon } from '../components/Icon';
import { PushCard } from '../components/PushCard';
import { AD_CONFIG } from '../config/ads';
import { BRAND } from '../config/brand';
import { pushAvailable } from '../lib/push';
import { itemOfDay, waysOf, waysText, type Item } from '../lib/items';
import {
  addDays, DAY_NAMES, daysText, kstNow, KINDS, mayBeOff, plain, rangeText, resolveSelection, spotTitle, statusOf, timeText,
  type KstNow, type Status,
} from '../lib/schedule';
import { shareText } from '../lib/share';
import type { DataIndex, KindRule, RegionData, Schedule, Selection } from '../lib/types';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const OLD_DAYS = 365;

const because = (holiday: string) => (holiday.endsWith('연휴') ? `${holiday}라` : `${holiday}이라`);

function useNow(): KstNow {
  const [now, setNow] = useState(() => kstNow());
  useEffect(() => {
    const tick = () => setNow(kstNow());
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

function headline(sc: Schedule, now: KstNow): [string, string] {
  const st = KINDS.map((k) => ({ k, s: statusOf(sc[k.id], now) }));
  const names = (f: (s: Status) => boolean) => st.filter((x) => f(x.s)).map((x) => x.k.short).join('·');
  const open = names((s) => s.state === 'open');
  if (open) return ['지금 내놓을 수 있어요', open];
  const later = names((s) => s.state === 'later');
  if (later) {
    const begins = st.filter((x) => x.s.state === 'later').map((x) => sc[x.k.id].begin).sort();
    return [`오늘 ${timeText(begins[0])}부터`, later];
  }
  if (st.every((x) => x.s.state === 'unknown')) return ['요일 정보가 없어요', '담당 부서에 확인'];
  const soonest = Math.min(...st.map((x) => (x.s.state === 'none' && x.s.nextIn) || 99));
  const next = names((s) => s.state === 'none' && s.nextIn === soonest);
  return ['지금은 내놓는 시간이 아니에요', soonest === 1 ? `내일은 ${next}` : `${DAY_NAMES[(now.day + soonest) % 7]}요일에 ${next}`];
}

function statusText(rule: KindRule, s: Status, now: KstNow): string {
  if (s.state === 'open') return rule.end ? `${s.endsTomorrow ? '내일 ' : ''}${timeText(rule.end)}까지` : '오늘 배출일';
  if (s.state === 'later') return `${timeText(rule.begin)}부터`;
  if (s.state === 'unknown') return '확인 필요';
  if (s.nextIn === 1) return '내일';
  return s.nextIn ? `다음 ${DAY_NAMES[(now.day + s.nextIn) % 7]}요일` : '';
}

interface Props {
  index: DataIndex | null;
  region: RegionData;
  sel: Selection;
  offline: boolean;
  items: Item[];
  onFind: (name: string) => void;
  onChange?: () => void;
}

export function Home({ index, region, sel, offline, items, onFind, onChange }: Props) {
  const now = useNow();
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const found = resolveSelection(region, sel);
  if (!found) return null;
  const { spot, schedule } = found;
  const regionLabel = region.sgg || region.sido;
  const title = spot.name || spot.area ? spotTitle(spot) : '';
  const place = title && title !== regionLabel ? `${regionLabel} ${title}` : regionLabel;
  const [top, big] = headline(schedule, now);
  const holiday = mayBeOff(schedule.off, now.date);
  const tomorrowHoliday = holiday ? null : mayBeOff(schedule.off, addDays(now.date, 1));
  const daily = itemOfDay(items, now.date);
  const old = spot.date && Date.parse(now.date) - Date.parse(spot.date) > OLD_DAYS * 86_400_000;
  const places = spot.places.slice(0, 5).map(plain).join(', ') + (spot.places.length > 5 ? ` 외 ${spot.places.length - 5}곳` : '');

  const share = async () => {
    const lines = KINDS.map((k) => `${k.name}: ${daysText(schedule[k.id])} (${rangeText(schedule[k.id])})`);
    try {
      const r = await shareText(`${place} 쓰레기 배출 요일\n${lines.join('\n')}`);
      if (r === 'copied') setToast('배출 일정을 복사했어요');
    } catch {
      setToast('공유하지 못했어요. 다시 시도해주세요.');
    }
  };

  return (
    <main className="screen">
      <header className="top">
        <button className="place" onClick={onChange} disabled={!onChange} aria-label={`${place}, 동네 바꾸기`}>
          <Icon name="pin" size={18} /><span>{place}</span>{onChange && <Icon name="down" size={16} />}
        </button>
        <button className="icon-btn" onClick={() => void share()} aria-label="배출 일정 공유하기"><Icon name="share" /></button>
      </header>

      {index?.isMock && <p className="notice warn">예시 데이터예요. 실제 배출 일정이 아니에요.</p>}
      {offline && <p className="notice">최신 정보를 받지 못해 마지막으로 저장한 일정을 보여드려요.</p>}

      <section className="hero">
        <p>{top}</p>
        <h1>{big}</h1>
        {holiday && <p className="hero-note">오늘은 {because(holiday)} 수거하지 않을 수 있어요.</p>}
        {tomorrowHoliday && <p className="hero-note">내일은 {because(tomorrowHoliday)} 수거하지 않을 수 있어요.</p>}
      </section>

      {items.length > 0 && (
        <button className="find" onClick={() => onFind('')}>
          <Icon name="search" /><span>이건 어떻게 버리지? 품목 찾기</span>
        </button>
      )}

      <section className="kinds">
        {KINDS.map((k) => {
          const rule = schedule[k.id];
          const s = statusOf(rule, now);
          return (
            <details key={k.id} className={`kind ${k.id} ${s.state}`}>
              <summary>
                <i><Icon name={k.id} size={24} /></i>
                <span className="kind-main"><b>{k.name}</b><small>{daysText(rule)}</small></span>
                <span className="state">{statusText(rule, s, now)}</span>
                <Icon name="down" size={16} />
              </summary>
              <dl>
                <dt>시간</dt><dd>{rangeText(rule)}</dd>
                <dt>방법</dt><dd>{plain(rule.how) || '정보 없음'}</dd>
              </dl>
            </details>
          );
        })}
      </section>

      {daily && (
        <button className="card daily" onClick={() => onFind(daily.name)}>
          <span><small>오늘의 분리배출</small><b>{daily.name}</b><small>{waysText(waysOf(daily)) || '배출 방법 보기'}</small></span>
          <Icon name="right" size={18} />
        </button>
      )}

      <section className="card">
        <h2>요일별 배출표</h2>
        <table className="week">
          <thead><tr><th><span className="sr">종류</span></th>{WEEK.map((d) => <th key={d} className={d === now.day ? 'today' : ''}>{DAY_NAMES[d]}</th>)}</tr></thead>
          <tbody>
            {KINDS.map((k) => (
              <tr key={k.id}>
                <th>{k.short}</th>
                {WEEK.map((d) => {
                  const on = schedule[k.id].days.includes(d);
                  return <td key={d} className={d === now.day ? 'today' : ''}><span className={on ? `dot ${k.id}` : 'dot off'}><span className="sr">{on ? '배출' : '없음'}</span></span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="caption">요일은 내놓기 시작하는 날이에요.</p>
      </section>

      {pushAvailable() && <PushCard sel={sel} />}

      <section className="card">
        <h2>우리 동네 배출 안내</h2>
        <dl className="info">
          {spot.name && spot.area && spot.area !== spot.name && <><dt>대상 지역</dt><dd>{plain(spot.area)}</dd></>}
          {places && <><dt>배출 장소</dt><dd>{places}</dd></>}
          {schedule.off && <><dt>수거 안 하는 날</dt><dd>{plain(schedule.off)}</dd></>}
          {(schedule.bulk.how || schedule.bulk.place) && (
            <><dt>한꺼번에 많이 버릴 때</dt><dd>{plain(schedule.bulk.how || schedule.bulk.place)}{schedule.bulk.begin && schedule.bulk.end && <small>{rangeText(schedule.bulk)}</small>}</dd></>
          )}
          {(schedule.dept || schedule.tel) && <><dt>문의</dt><dd>{[schedule.dept, schedule.tel].filter(Boolean).join(' ')}</dd></>}
        </dl>
      </section>

      <AdBanner adGroupId={AD_CONFIG.banner.homeBottom} label="홈 하단" />

      <footer>
        {spot.date && <p className={old ? 'old' : ''}>지자체 자료 기준일 {spot.date.replaceAll('-', '.')}{old && ' · 오래된 자료라 실제와 다를 수 있어요'}</p>}
        <p>{BRAND.appName}은 지자체가 등록한 정보를 보여드려요. 아파트·오피스텔은 단지 규정이 우선이에요.</p>
        <p>출처: {index?.source ?? '행정안전부 생활쓰레기배출정보 (공공데이터포털)'}</p>
      </footer>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
