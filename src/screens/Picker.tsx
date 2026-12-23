import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { BRAND } from '../config/brand';
import { showInAppBack, useBack } from '../lib/back';
import { loadRegion } from '../lib/data';
import { daysText, plain, spotTitle } from '../lib/schedule';
import type { DataIndex, RegionData, RegionInfo, Selection, Spot } from '../lib/types';

const MAX_ROWS = 60;
const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const regionName = (r: RegionInfo) => (r.sgg ? `${r.sido} ${r.sgg}` : r.sido);

interface Props {
  index: DataIndex;
  notice?: string;
  onPick: (region: RegionData, sel: Selection) => void;
  onCancel?: () => void;
}

/** 지역 → (일정이 여러 개인 지역만) 동네 순서로 골라요. */
export function Picker({ index, notice, onPick, onCancel }: Props) {
  const [region, setRegion] = useState<RegionData | null>(null);
  const [sido, setSido] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const back = () => {
    setQuery('');
    setError('');
    if (region) setRegion(null);
    else setSido(null);
  };
  useBack(!!(region || sido), back);

  const sidos = useMemo(() => [...new Set(index.regions.map((r) => r.sido))], [index]);
  const q = norm(query);
  const regions = index.regions.filter((r) => (q ? norm(r.sido + r.sgg).includes(q) : r.sido === sido));

  const openRegion = async (r: RegionInfo) => {
    if (busy) return;
    setBusy(r.code);
    setError('');
    try {
      const data = await loadRegion(r.code);
      if (data.schedules.length === 1) return onPick(data, { region: r.code, spot: data.spots[0].id, schedule: data.schedules[0].id });
      setRegion(data);
      setQuery('');
      window.scrollTo(0, 0);
    } catch {
      setError('지역 정보를 불러오지 못했어요. 다시 눌러주세요.');
    } finally {
      setBusy('');
    }
  };

  const canGoBack = !!(region || sido || onCancel);
  return (
    <main className="screen">
      {index.isMock && <p className="notice warn">예시 데이터예요. 실제 배출 일정이 아니에요.</p>}
      {showInAppBack() && canGoBack && (
        <button className="preview-back" onClick={region || sido ? back : onCancel}>← 이전 (미리보기 전용)</button>
      )}
      {!onCancel && !region && <p className="brand">{BRAND.appName}</p>}
      <h1>{region ? `${region.sgg || region.sido} 어디에 사세요?` : '어느 지역에 사세요?'}</h1>
      <p className="lead">
        {region ? '동네마다 배출 요일이 달라요. 동 이름이나 도로명, 건물 이름으로 찾아보세요.' : '한 번만 고르면 다음부터 바로 배출 일정을 보여드려요.'}
      </p>
      {notice && !region && <p className="notice">{notice}</p>}
      <label className="search">
        <Icon name="search" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={region ? '예: 역삼동, 3권역' : '예: 강남구, 수원시'}
          aria-label={region ? '동네 검색' : '지역 검색'}
          enterKeyHint="search"
        />
      </label>
      {error && <p className="notice warn" role="alert">{error}</p>}

      {region ? (
        <SpotList region={region} q={q} onPick={(s) => onPick(region, { region: region.code, spot: s.id, schedule: region.schedules[s.s].id })} />
      ) : !q && !sido ? (
        <div className="grid">
          {sidos.map((s) => {
            const only = index.regions.filter((r) => r.sido === s);
            return (
              <button key={s} disabled={!!busy} onClick={() => (only.length === 1 ? void openRegion(only[0]) : setSido(s))}>{s}</button>
            );
          })}
        </div>
      ) : (
        <ul className="list">
          {regions.map((r) => (
            <li key={r.code}>
              <button onClick={() => void openRegion(r)} disabled={!!busy}>
                <span>{q ? regionName(r) : r.sgg || r.sido}</span>
                {busy === r.code ? <small>불러오는 중</small> : <Icon name="right" size={18} />}
              </button>
            </li>
          ))}
          {regions.length === 0 && <li className="empty">찾는 지역이 없어요. 시·군·구 이름으로 검색해주세요.</li>}
        </ul>
      )}
    </main>
  );
}

function SpotList({ region, q, onPick }: { region: RegionData; q: string; onPick: (s: Spot) => void }) {
  const rows = useMemo(() => {
    if (!q) return region.spots.map((spot) => ({ spot, hit: '' }));
    return region.spots.flatMap((spot) => {
      if (norm(spot.name + ' ' + spot.area).includes(q)) return [{ spot, hit: '' }];
      const hit = spot.places.find((p) => norm(p).includes(q));
      return hit ? [{ spot, hit }] : [];
    });
  }, [region, q]);
  const sameName = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of region.spots) n.set(s.id, (n.get(s.id) ?? 0) + 1);
    return n;
  }, [region]);

  return (
    <ul className="list">
      {rows.slice(0, MAX_ROWS).map(({ spot, hit }) => {
        const sc = region.schedules[spot.s];
        // 같은 동네 이름에 일정이 여러 개면 배출 장소로 구분할 수 있게 보여줘요
        const place = hit || ((sameName.get(spot.id) ?? 0) > 1 ? spot.places.slice(0, 3).join(', ') : '');
        return (
          <li key={`${spot.id}-${spot.s}`}>
            <button onClick={() => onPick(spot)}>
              <span className="spot">
                <b>{spotTitle(spot)}</b>
                {spot.name && spot.area && spot.area !== spot.name && <small className="clamp">{plain(spot.area)}</small>}
                {place && <small className="clamp">장소: {plain(place)}</small>}
                <small className="days">일반 {daysText(sc.general)} · 음식물 {daysText(sc.food)} · 재활용 {daysText(sc.recycle)}</small>
              </span>
              <Icon name="right" size={18} />
            </button>
          </li>
        );
      })}
      {rows.length === 0 && <li className="empty">검색 결과가 없어요. 동 이름만 짧게 입력해보세요.</li>}
      {rows.length > MAX_ROWS && <li className="empty">{rows.length.toLocaleString('ko-KR')}곳 중 {MAX_ROWS}곳만 보여드려요. 검색해서 좁혀주세요.</li>}
    </ul>
  );
}
