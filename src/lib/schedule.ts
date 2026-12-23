/** 배출 일정 계산. 앱과 알림 발송 스크립트(scripts/notify.mjs)가 함께 써요. 모든 시각은 한국시간이에요. */
import type { KindId, KindRule, RegionData, Schedule, Selection, Spot } from './types';

export const KINDS: { id: KindId; name: string; short: string }[] = [
  { id: 'general', name: '일반쓰레기', short: '일반' },
  { id: 'food', name: '음식물쓰레기', short: '음식물' },
  { id: 'recycle', name: '재활용품', short: '재활용' },
];
export const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const DAY_MIN = 1440;

export interface KstNow {
  /** 요일 0~6 */
  day: number;
  /** 0시부터 지난 분 */
  min: number;
  /** YYYY-MM-DD */
  date: string;
}
/** 기기 시간대와 상관없이 한국시간으로 바꿔요. */
export function kstNow(at: Date = new Date()): KstNow {
  const k = new Date(at.getTime() + 9 * 3_600_000);
  return { day: k.getUTCDay(), min: k.getUTCHours() * 60 + k.getUTCMinutes(), date: k.toISOString().slice(0, 10) };
}
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** 배출 시작일 0시 기준 [시작, 끝) 분. 끝이 시작보다 이르거나 같으면 다음 날까지예요. */
export function windowOf(rule: KindRule): [number, number] {
  if (!rule.begin || !rule.end) return [0, DAY_MIN];
  const b = toMin(rule.begin);
  const e = rule.end === '23:59' ? DAY_MIN : toMin(rule.end);
  return [b, e > b ? e : e + DAY_MIN];
}

export type Status =
  | { state: 'open'; endsTomorrow: boolean }
  | { state: 'later' }
  | { state: 'none'; nextIn: number | null }
  | { state: 'unknown' };

export function statusOf(rule: KindRule, now: KstNow): Status {
  if (rule.days.length === 0) return { state: 'unknown' };
  const [b, e] = windowOf(rule);
  const yesterday = (now.day + 6) % 7;
  // 어젯밤에 시작해 오늘 새벽·아침까지 이어지는 시간
  if (rule.days.includes(yesterday) && now.min + DAY_MIN < e) return { state: 'open', endsTomorrow: false };
  if (rule.days.includes(now.day)) {
    if (now.min < b) return { state: 'later' };
    if (now.min < e) return { state: 'open', endsTomorrow: e > DAY_MIN };
  }
  for (let i = 1; i <= 7; i++) if (rule.days.includes((now.day + i) % 7)) return { state: 'none', nextIn: i };
  return { state: 'none', nextIn: null };
}

export function timeText(t: string): string {
  if (!t) return '';
  if (t === '23:59') return '밤 12시';
  const h = Number(t.slice(0, 2));
  const m = Number(t.slice(3));
  const part = h < 6 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤';
  const name = h === 0 ? '밤 12시' : h === 12 ? '낮 12시' : `${part} ${h > 12 ? h - 12 : h}시`;
  return m ? `${name} ${m}분` : name;
}
export function rangeText(rule: { begin: string; end: string }): string {
  if (!rule.begin || !rule.end) return '시간 정보 없음';
  if ((rule.begin === '00:00' && rule.end === '23:59') || rule.begin === rule.end) {
    return rule.begin === '00:00' ? '하루 종일' : `${timeText(rule.begin)}부터 24시간`;
  }
  return `${timeText(rule.begin)} ~ ${rule.end < rule.begin ? '다음 날 ' : ''}${timeText(rule.end)}`;
}
export function daysText(rule: KindRule): string {
  if (rule.days.length === 0) return '요일 정보 없음';
  const base = rule.days.length === 7 ? '매일'
    : rule.days.length === 6 ? `${DAY_NAMES[[0, 1, 2, 3, 4, 5, 6].find((d) => !rule.days.includes(d))!]}요일 빼고 매일`
    : [...rule.days.filter((d) => d > 0), ...rule.days.filter((d) => d === 0)].map((d) => DAY_NAMES[d]).join('·');
  return rule.etc ? `${base} 외` : base;
}

/** '1동+2동' → '1동, 2동' */
export const plain = (s: string) => s.replaceAll('+', ', ');
export function spotTitle(spot: Spot): string {
  return plain(spot.name || spot.area) || '지역 공통';
}

/**
 * 저장된 선택에 맞는 동네와 지금 일정을 찾아요.
 * 같은 동네에 일정이 여러 개면 고를 때의 일정을 찾고, 알 수 없으면 null(다시 고르기)이에요.
 */
export function resolveSelection(region: RegionData, sel: Selection): { spot: Spot; schedule: Schedule } | null {
  const same = region.spots.filter((s) => s.id === sel.spot);
  const spot = same.find((s) => region.schedules[s.s].id === sel.schedule)
    ?? (same.length === 1 ? same[0] : undefined)
    ?? (region.schedules.length === 1 ? region.spots[0] : undefined);
  return spot ? { spot, schedule: region.schedules[spot.s] } : null;
}

/* ---------------- 미수거일 안내 ---------------- */

const FIXED: Record<string, string> = {
  '01-01': '새해 첫날', '03-01': '삼일절', '05-01': '근로자의 날', '05-05': '어린이날', '06-06': '현충일',
  '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절',
};
function lunar(date: string): string {
  try {
    return new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  } catch {
    return '';
  }
}
/** 공휴일 이름. 대체·임시공휴일은 알 수 없어요. */
export function holidayOf(date: string): { name: string; big: boolean } | null {
  const l = lunar(date);
  if (l === '1/1') return { name: '설날', big: true };
  if (l === '1/2' || lunar(addDays(date, 1)) === '1/1') return { name: '설 연휴', big: true };
  if (l === '8/15') return { name: '추석', big: true };
  if (l === '8/14' || l === '8/16') return { name: '추석 연휴', big: true };
  if (l === '4/8') return { name: '부처님오신날', big: false };
  const fixed = FIXED[date.slice(5)];
  return fixed ? { name: fixed, big: false } : null;
}
/** 미수거일 문구에 비춰 그날 수거를 안 할 수도 있으면 공휴일 이름을 돌려줘요. 자유 문장이라 확정하지는 않아요. */
export function mayBeOff(off: string, date: string): string | null {
  const h = holidayOf(date);
  if (!h || !off) return null;
  const hit =
    /공휴일|휴일/.test(off.replaceAll('임시공휴일', '').replaceAll('대체공휴일', '')) ||
    (h.big && /명절|설|추석|구정/.test(off)) ||
    (h.name === '새해 첫날' && /신정|1월\s*1일|새해/.test(off)) ||
    (h.name === '근로자의 날' && /근로자|노동절/.test(off));
  return hit ? h.name : null;
}

/* ---------------- 알림 ---------------- */

/** 알림을 보내는 시각 기준: 오늘 17시부터 내일 17시 전까지 배출을 시작하는 종류를 찾아요. */
export function upcomingKinds(schedule: Schedule, kinds: KindId[], now: KstNow): { when: '오늘' | '내일'; date: string; kinds: KindId[] } | null {
  const CUT = 17 * 60;
  const pick = (day: number, ok: (begin: number) => boolean) =>
    KINDS.map((k) => k.id).filter((id) => kinds.includes(id) && schedule[id].days.includes(day) && ok(windowOf(schedule[id])[0]));
  const today = pick(now.day, (b) => b >= CUT);
  if (today.length) return mayBeOff(schedule.off, now.date) ? null : { when: '오늘', date: now.date, kinds: today };
  const tomorrow = addDays(now.date, 1);
  const next = pick((now.day + 1) % 7, (b) => b < CUT);
  if (next.length) return mayBeOff(schedule.off, tomorrow) ? null : { when: '내일', date: tomorrow, kinds: next };
  return null;
}
