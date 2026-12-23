import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { showInAppBack, useBack } from '../lib/back';
import { noteOf, oftenItems, searchItems, termsOf, WAYS, waysOf, type Item, type ItemData, type Way } from '../lib/items';
import { daysText, KINDS, plain, rangeText } from '../lib/schedule';
import type { Schedule } from '../lib/types';

const MAX_ROWS = 80;

interface Props {
  data: ItemData;
  schedule: Schedule;
  place: string;
  /** 홈의 '오늘의 품목'에서 들어오면 그 품목을 먼저 보여줘요 */
  initial?: string;
  onClose: () => void;
}

export function Items({ data, schedule, place, initial = '', onClose }: Props) {
  useBack(true, onClose);
  const [query, setQuery] = useState(initial);
  const [way, setWay] = useState<Way | null>(null);
  const all = useMemo(() => data.items.map((item) => ({ item, ways: waysOf(item) })), [data]);
  const often = useMemo(() => oftenItems(data.items), [data]);
  const rows = useMemo(() => {
    const ways = new Map(all.map((x) => [x.item, x.ways]));
    return searchItems(data.items, query).map((item) => ({ item, ways: ways.get(item)! })).filter((x) => !way || x.ways.includes(way))
      // 고른 분류로만 버리는 품목을 먼저 보여줘요
      .sort((a, b) => (way ? a.ways.length - b.ways.length : 0));
  }, [all, data, query, way]);
  const contact = [schedule.dept, schedule.tel].filter(Boolean).join(' ');

  return (
    <main className="screen">
      {showInAppBack() && <button className="preview-back" onClick={onClose}>← 이전 (미리보기 전용)</button>}
      <h1>어떻게 버릴까요?</h1>
      <p className="lead">품목 {data.items.length.toLocaleString('ko-KR')}개의 배출 방법을 찾아보세요.</p>
      <label className="search">
        <Icon name="search" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="예: 영수증, 이불, 보조배터리" aria-label="품목 검색" enterKeyHint="search" />
      </label>
      <div className="chips" role="group" aria-label="배출 방법으로 좁히기">
        {WAYS.map((w) => (
          <button key={w.id} aria-pressed={way === w.id} onClick={() => setWay(way === w.id ? null : w.id)}>{w.name}</button>
        ))}
      </div>
      {!query && !way && often.length > 0 && (
        <section className="often">
          <h2>자주 헷갈리는 품목</h2>
          <div>{often.map((n) => <button key={n} onClick={() => setQuery(n)}>{n}</button>)}</div>
        </section>
      )}

      <ul className="list items">
        {rows.slice(0, MAX_ROWS).map(({ item, ways }) => (
          <li key={item.name}>
            <details open={item.name === initial || (!!query && rows.length === 1) || undefined}>
              <summary>
                <span className="spot">
                  <b>{item.name}</b>
                  <small className="days">{termsOf(item.how).join(' · ')}</small>
                </span>
                <Icon name="down" size={16} />
              </summary>
              <Detail item={item} ways={ways} schedule={schedule} place={place} />
            </details>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="empty">
            찾는 품목이 없어요. 더 짧은 이름이나 재질로 검색해보세요.
            {contact && <><br />그래도 없으면 {contact}에 문의해주세요.</>}
          </li>
        )}
        {rows.length > MAX_ROWS && <li className="empty">{rows.length.toLocaleString('ko-KR')}개 중 {MAX_ROWS}개만 보여드려요. 검색해서 좁혀주세요.</li>}
      </ul>
      <footer>
        <p>지역에 따라 배출 기준이 다를 수 있어요.</p>
        <p>출처: {data.source}</p>
      </footer>
    </main>
  );
}

function Detail({ item, ways, schedule, place }: { item: Item; ways: Way[]; schedule: Schedule; place: string }) {
  const terms = termsOf(item.how);
  const kinds = KINDS.filter((k) => ways.includes(k.id));
  const bulk = ways.includes('bulk') && plain(schedule.bulk.how || schedule.bulk.place);
  return (
    <div className="item-body">
      <ul>
        {terms.map((t) => <li key={t}><b>{t}</b>{noteOf(t) && <small>{noteOf(t)}</small>}</li>)}
      </ul>
      {terms.length > 1 && <p className="caption">재질이나 크기, 상태에 맞는 방법으로 버려요.</p>}
      {(kinds.length > 0 || bulk) && (
        <div className="item-days">
          <b>{place} 배출일</b>
          {kinds.map((k) => <p key={k.id}><span>{k.name}</span>{daysText(schedule[k.id])}, {rangeText(schedule[k.id])}</p>)}
          {bulk && <p><span>대형폐기물</span>{bulk}</p>}
        </div>
      )}
    </div>
  );
}
