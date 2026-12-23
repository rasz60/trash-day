import { appStorage } from './storage';
import type { ItemData } from './items';
import type { DataIndex, RegionData, Selection } from './types';

/**
 * GitHub Actions가 매일 갱신해 GitHub Pages에 올리는 데이터예요.
 * 운영 빌드는 항상 이 주소를 읽어요(번들 안 파일은 새로 배포하기 전까지 갱신되지 않으니까요). 저장소를 옮기면 바꾸세요.
 */
const PAGES_DATA_URL = 'https://rasz60.github.io/trash-day/data';
const BASE = import.meta.env.VITE_DATA_URL || (import.meta.env.PROD ? PAGES_DATA_URL : './data');

const SELECTION_KEY = 'selection.v1';
const CACHE_KEY = 'cache.v1';

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { cache: 'no-cache', signal: AbortSignal.timeout?.(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
export const loadIndex = () => getJson<DataIndex>('index.json');
export const loadRegion = (code: string) => getJson<RegionData>(`r/${code}.json`);

/** 품목 사전. 아직 수집되지 않았으면 null이고, 앱에서는 메뉴를 숨겨요. */
export const loadItems = () =>
  getJson<ItemData>('items.json').then((d) => (Array.isArray(d?.items) && d.items.length ? d : null)).catch(() => null);

const parse = <T,>(s: string | null): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};

export async function loadSelection(): Promise<Selection | null> {
  const s = parse<Selection>(await appStorage.get(SELECTION_KEY));
  return s && typeof s.region === 'string' && typeof s.spot === 'string' && typeof s.schedule === 'string' ? s : null;
}
export const saveSelection = (s: Selection) => appStorage.set(SELECTION_KEY, JSON.stringify(s));

/** 고른 동네 일정만 기기에 남겨서, 인터넷이 안 될 때도 마지막 일정을 볼 수 있어요. */
export const loadCachedRegion = async (code: string) => {
  const r = parse<RegionData>(await appStorage.get(CACHE_KEY));
  return r?.code === code ? r : null;
};
export const saveCachedRegion = (r: RegionData, sel: Selection) => {
  const spots = r.spots.filter((s) => s.id === sel.spot && r.schedules[s.s].id === sel.schedule).slice(0, 1);
  if (!spots.length) return Promise.resolve();
  const small: RegionData = { ...r, schedules: [r.schedules[spots[0].s]], spots: [{ ...spots[0], s: 0 }] };
  return appStorage.set(CACHE_KEY, JSON.stringify(small));
};
