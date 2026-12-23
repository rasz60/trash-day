import { useCallback, useEffect, useState } from 'react';
import { loadCachedRegion, loadIndex, loadItems, loadRegion, loadSelection, saveCachedRegion, saveSelection } from './lib/data';
import { resolveSelection } from './lib/schedule';
import type { ItemData } from './lib/items';
import { useBack } from './lib/back';
import { loadPushKinds, pushAvailable, savePushKinds } from './lib/push';
import type { DataIndex, RegionData, Selection } from './lib/types';
import { Home } from './screens/Home';
import { Items } from './screens/Items';
import { Picker } from './screens/Picker';

type View =
  | { name: 'loading' }
  | { name: 'error' }
  | { name: 'pick'; notice?: string }
  | { name: 'home'; region: RegionData; sel: Selection; offline: boolean };

export default function App() {
  const [index, setIndex] = useState<DataIndex | null>(null);
  const [view, setView] = useState<View>({ name: 'loading' });
  const [changing, setChanging] = useState(false);
  const [items, setItems] = useState<ItemData | null>(null);
  /** 열려 있으면 처음 보여줄 검색어 */
  const [finding, setFinding] = useState<string | null>(null);
  useBack(changing, () => setChanging(false));

  const load = useCallback(async () => {
    setView({ name: 'loading' });
    const [idx, sel] = await Promise.all([loadIndex().catch(() => null), loadSelection()]);
    setIndex(idx);
    if (!sel) return setView(idx ? { name: 'pick' } : { name: 'error' });

    const fresh = idx?.unavailable ? null : await loadRegion(sel.region).catch(() => null);
    const region = fresh ?? (await loadCachedRegion(sel.region));
    if (!region) {
      // 지역 목록은 받았는데 그 지역이 목록에 없으면(행정구역 개편 등) 다시 골라요
      const gone = idx && !idx.unavailable && !idx.regions.some((r) => r.code === sel.region);
      return setView(gone ? { name: 'pick', notice: '저장한 지역의 정보가 바뀌었어요. 다시 골라주세요.' } : { name: 'error' });
    }
    const found = resolveSelection(region, sel);
    if (!found) return setView({ name: 'pick', notice: '우리 동네 배출 정보가 바뀌었어요. 다시 골라주세요.' });
    const now: Selection = { region: region.code, spot: found.spot.id, schedule: found.schedule.id };
    if (fresh) {
      void saveCachedRegion(region, now).catch(() => {});
      if (now.spot !== sel.spot || now.schedule !== sel.schedule) {
        void saveSelection(now).catch(() => {});
        void resync(now);
      }
    }
    setView({ name: 'home', region, sel: now, offline: !fresh });
  }, []);

  useEffect(() => {
    void load();
    void loadItems().then(setItems);
  }, [load]);

  const pick = async (region: RegionData, sel: Selection) => {
    await saveSelection(sel).catch(() => {});
    await saveCachedRegion(region, sel).catch(() => {});
    setChanging(false);
    setView({ name: 'home', region, sel, offline: false });
    window.scrollTo(0, 0);
    void resync(sel);
  };

  if (view.name === 'loading') return <div className="center" role="status">배출 일정을 불러오고 있어요</div>;
  if (view.name === 'error' || (view.name === 'pick' && index?.unavailable)) {
    return (
      <div className="center">
        <p className="center-title">지금은 배출 정보를 볼 수 없어요</p>
        <p>인터넷 연결을 확인하고 잠시 뒤 다시 시도해주세요.</p>
        <button className="btn-primary" onClick={() => void load()}>다시 시도하기</button>
      </div>
    );
  }
  if (view.name === 'pick') return <Picker index={index!} notice={view.notice} onPick={pick} />;
  if (changing && index) return <Picker index={index} onPick={pick} onCancel={() => setChanging(false)} />;
  if (finding !== null && items) {
    const found = resolveSelection(view.region, view.sel);
    if (found) {
      return (
        <Items
          data={items}
          schedule={found.schedule}
          place={view.region.sgg || view.region.sido}
          initial={finding}
          onClose={() => { setFinding(null); window.scrollTo(0, 0); }}
        />
      );
    }
  }
  return (
    <Home
      items={items?.items ?? []}
      onFind={(name) => { setFinding(name); window.scrollTo(0, 0); }}
      key={`${view.sel.region}-${view.sel.spot}-${view.sel.schedule}`}
      index={index}
      region={view.region}
      sel={view.sel}
      offline={view.offline}
      onChange={index && !index.unavailable ? () => { setChanging(true); window.scrollTo(0, 0); } : undefined}
    />
  );
}

/** 동네가 바뀌면 알림 서버의 동네도 맞춰요. */
async function resync(sel: Selection) {
  if (!pushAvailable()) return;
  const kinds = await loadPushKinds();
  if (kinds.length) await savePushKinds(kinds, sel).catch(() => {});
}
