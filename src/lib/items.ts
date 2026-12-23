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
  { id: 'general', name: '종량제봉투' },
  { id: 'recycle', name: '재활용' },
  { id: 'food', name: '음식물' },
  { id: 'hard', name: '불연성 마대' },
  { id: 'bulk', name: '대형폐기물' },
  { id: 'box', name: '수거함·방문수거' },
];

const FOOD = /음식물(류)?\s*(쓰레기|폐기물)?\s*(전용\s*)?(종량제\s*봉투|수거함|수거\s*용기|용기)|음식물(류)?\s*(쓰레기|폐기물)(로|에)/g;
const RECYCLE = /(종이|종이류|종이팩|상자류|플라스틱|플라스틱류|비닐|비닐류|캔|캔류|금속|금속류|금속캔|유리|유리병|유리병류|병류|고철|고철류|스티로폼|발포합성수지|투명\s*페트병|재활용품|재활용폐기물)(\([^)]*\))?\s*(전용\s*)?(분리)?\s*(수거함)?\s*(으로|로|에|와 함께|과 함께)\s*(각각|분리|구분하여)?\s*배출|재질에\s*(맞게|따라)[^.]{0,25}배출/;
const BOX = /(전용|의류|국기|폐건전지|건전지|폐형광등|형광등|폐의약품|소형\s*(가전|전기전자제품)|폐식용유)\s*(분리)?\s*수거함|방문\s*수거|방문수거/;
/** "…에는 배출하지 않습니다"처럼 하지 말라는 문장은 배출 방법으로 보지 않아요 */
const NOT = /(않(습니다|도록|아야|아요|고)|안\s*됩니다|아닙니다|불가)/;

/** "수거함으로 배출하기 어려운"처럼 그 방법으로는 안 된다는 말 */
const HARD_TO = /(의류|국기|전용)?\s*(수거함|(불연성\s*)?종량제\s*봉투(\([^)]*\))?)\s*(으로|로|에)\s*배출하기\s*(가\s*)?(어려|곤란)[가-힣]*/g;
const INCOMBUSTIBLE = /불연성\s*(일반\s*)?(종량제)?\s*(폐기물|봉투|마대|쓰레기)?(\([^)]*\))?|불에\s*타지\s*않[은는]|특수\s*규격\s*(마대|봉투)/g;

/** 공식 문구에 나온 배출 방법이에요. 조건에 따라 나뉘는 품목은 여러 개가 나와요. 문구만으로 알 수 없으면 빈 배열이에요. */
export function waysOf(item: Item): Way[] {
  const found = new Set<Way>();
  let noBox = false;
  for (const s of sentences(item.how)) {
    // 솜이불·베개처럼 "의류 수거함에 넣기 어려운 품목"을 묶어 설명하는 문장은 이 품목의 방법을 정해주지 않아요
    if (/의류\s*수거함으로\s*배출하기\s*어려운\s*품목/.test(s)) noBox = true;
    if (/해당\s*품목들은/.test(s)) continue;
    if (NOT.test(s) && !/(않|아니|어려|불가|없)[^.]{0,30}(종량제|일반\s*쓰레기|대형\s*폐기물|불연성)/.test(s)) continue;
    const rest = s
      .replace(HARD_TO, ' ')
      .replace(FOOD, () => (found.add('food'), ' '))
      .replace(INCOMBUSTIBLE, () => (found.add('hard'), ' '));
    // "펌프는 제거한 후 일반쓰레기로"는 부속품 이야기라 품목의 방법으로 보지 않아요
    if (/종량제\s*봉투|일반\s*쓰레기|일반\s*종량제/.test(rest) && !/제거(하여|한\s*후|해서)/.test(rest)) found.add('general');
    if (/대형\s*폐기물/.test(rest)) found.add('bulk');
    if (RECYCLE.test(rest)) found.add('recycle');
    if (BOX.test(rest)) found.add('box');
  }
  // 재활용된다고 하면서 예외(코팅·오염·대형)만 따로 적은 품목이에요
  if (/재활용이\s*가능합니다|(종이로|등으로)\s*재활용하고\s*있습니다/.test(item.how) && !found.has('box')) found.add('recycle');
  if (noBox) found.delete('box');
  return WAYS.map((w) => w.id).filter((w) => found.has(w));
}

/** 원문을 읽기 쉽게 문장·글머리표 단위로 나눠요. 글자는 바꾸지 않아요. */
export function sentences(how: string): string[] {
  return how
    .split(/\n+|(?:^|\s)[·ㆍ•∙]\s*|(?<=[다요]\.)\s*[·ㆍ•∙]?\s*/)
    .map((s) => s.replace(/^[·ㆍ•∙-]\s*/, '').trim())
    .filter(Boolean);
}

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

/** 방법이 둘 이상이면 상태·크기에 따라 달라지는 품목이에요. */
export const waysText = (ways: Way[]) =>
  (ways.length > 1 ? '조건에 따라 ' : '') + ways.map((w) => WAYS.find((x) => x.id === w)!.name).join(' · ');

/** 자주 헷갈리는 품목. 사전에 실제로 있는 것만 보여줘요. */
const OFTEN = ['영수증', '칫솔', '보조배터리', '아이스팩', '우산', '컵라면', '깨진 유리', '볼펜', '이불', '프라이팬', '고무장갑', '건전지'];
export const oftenItems = (items: Item[]) => OFTEN.filter((n) => searchItems(items, n).length > 0).slice(0, 8);

/** 하루에 하나씩, 모두에게 같은 품목이 나와요. (737은 품목 순서를 섞기 위한 수) */
export function itemOfDay(items: Item[], date: string): Item | null {
  if (!items.length) return null;
  return items[(Math.floor(Date.parse(date) / 86_400_000) * 737) % items.length];
}
