import type { KindId } from './types.ts';

export interface Item {
  name: string;
  /** 공식 배출방법 원문 */
  how: string;
}
export interface ItemData {
  source: string;
  updatedAt: string;
  items: Item[];
}

export type Way = KindId | 'hard' | 'bulk' | 'box';
export const WAYS: { id: Way; name: string }[] = [
  { id: 'general', name: '일반쓰레기' },
  { id: 'recycle', name: '재활용' },
  { id: 'food', name: '음식물' },
  { id: 'hard', name: '불연성 마대' },
  { id: 'bulk', name: '대형폐기물' },
  { id: 'box', name: '따로 배출' },
];

/** 공식 배출방법에 나온 용어 → 분류. 여기 없는 용어(전용 수거함·방문수거·전문처리 등)는 모두 '따로 배출'이에요. */
const TERMS: Record<string, Way> = {
  종량제봉투: 'general',
  음식물류폐기물: 'food',
  '불연성 종량제 특수마대': 'hard',
  대형폐기물: 'bulk',
  재활용폐기물: 'recycle',
  '플라스틱 수거함': 'recycle',
  '비닐 수거함': 'recycle',
  '종이 수거함': 'recycle',
  '종이팩 수거함': 'recycle',
  '고철 수거함': 'recycle',
  '금속캔 수거함': 'recycle',
  '유리병 수거함': 'recycle',
  '스티로폼 수거함': 'recycle',
  '무색페트병 수거함': 'recycle',
};

/** "고철 수거함·플라스틱 수거함, 종량제봉투" → 용어 목록 */
export const termsOf = (how: string) => [...new Set(how.split(/[,·\n]/).map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean))];

/** 품목이 해당하는 분류. 공식 배출방법에 적힌 순서예요. */
export const waysOf = (item: Item): Way[] => [...new Set(termsOf(item.how).map((t) => TERMS[t] ?? 'box'))];

/** 용어만으로 알기 어려운 배출방법의 짧은 설명 */
const NOTES: Record<string, string> = {
  종량제봉투: '일반쓰레기용 종량제봉투에 담아 버려요.',
  '불연성 종량제 특수마대': '불에 타지 않는 쓰레기를 담는 전용 마대예요.',
  '의류 수거함': '상태가 좋은 것만 넣어요. 해지거나 오염됐으면 다른 방법으로 버려요.',
  무상방문수거: '폐가전 무상방문수거 서비스에 신청해요. 소형은 5개 이상 모으거나 대형과 함께 신청할 수 있어요.',
  '폐의약품 수거함': '종량제봉투에 넣지 말고 전용 수거함에 넣어요.',
  '보증금 환급': '소매점에 돌려주면 보증금을 받을 수 있어요.',
};
export const noteOf = (term: string) => NOTES[term] ?? '';

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 이름이 같은 것 → 그 말로 시작 → 이름에 포함 순서로 찾아요. */
export function searchItems(items: Item[], query: string): Item[] {
  const q = norm(query);
  if (!q) return items;
  const score = (i: Item) => {
    const n = norm(i.name);
    if (n === q || n.replace(/\(.*\)$/, '') === q) return 0;
    if (n.startsWith(q)) return 1;
    return n.includes(q) ? 2 : 9;
  };
  return items.map((i) => [score(i), i] as const).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
}

/** 자주 헷갈리는 품목. 사전에 실제로 있는 것만 보여줘요. */
const OFTEN = ['영수증', '칫솔', '보조배터리', '아이스팩', '우산', '컵라면', '깨진 유리', '볼펜', '이불', '프라이팬', '고무장갑', '건전지'];
export const oftenItems = (items: Item[]) => OFTEN.filter((n) => searchItems(items, n).length > 0).slice(0, 8);

/** 하루에 하나씩, 모두에게 같은 품목이 나와요. (737은 품목 순서를 섞기 위한 수) */
export function itemOfDay(items: Item[], date: string): Item | null {
  if (!items.length) return null;
  return items[(Math.floor(Date.parse(date) / 86_400_000) * 737) % items.length];
}
