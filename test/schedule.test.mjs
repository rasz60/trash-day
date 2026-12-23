import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDays, transform } from '../scripts/transform.mjs';
import { daysText, holidayOf, kstNow, mayBeOff, rangeText, resolveSelection, statusOf, upcomingKinds } from '../src/lib/schedule.ts';

const rule = (days, begin, end) => ({ days, begin, end, how: '' });
const at = (day, h, m = 0) => ({ day, min: h * 60 + m, date: '2026-12-23' });

test('요일 해석: 기타는 따로 표시', () => {
  assert.deepEqual(parseDays('토+일+수'), { days: [0, 3, 6], etc: false });
  assert.deepEqual(parseDays('화+목+토+기타'), { days: [2, 4, 6], etc: true });
  assert.deepEqual(parseDays('기타'), { days: [], etc: true });
});

test('기기 시간대와 상관없이 한국시간', () => {
  assert.deepEqual(kstNow(new Date('2026-12-22T15:30:00Z')), { day: 3, min: 30, date: '2026-12-23' });
});

test('자정을 넘기는 배출 시간', () => {
  const r = rule([1, 3], '20:00', '05:00');
  assert.equal(statusOf(r, at(3, 19, 59)).state, 'later');
  assert.deepEqual(statusOf(r, at(3, 20)), { state: 'open', endsTomorrow: true });
  assert.deepEqual(statusOf(r, at(4, 4, 59)), { state: 'open', endsTomorrow: false });
  assert.deepEqual(statusOf(r, at(4, 5)), { state: 'none', nextIn: 4 });
});

test('토요일 밤 → 일요일 새벽, 일요일 → 월요일', () => {
  assert.equal(statusOf(rule([6], '20:00', '05:00'), at(0, 3)).state, 'open');
  assert.equal(statusOf(rule([0], '20:00', '05:00'), at(1, 3)).state, 'open');
});

test('같은 날 끝나는 시간과 23:59', () => {
  assert.equal(statusOf(rule([3], '19:00', '23:59'), at(3, 23, 59)).state, 'open');
  assert.deepEqual(statusOf(rule([3], '19:00', '23:59'), at(4, 0)), { state: 'none', nextIn: 6 });
  assert.deepEqual(statusOf(rule([3], '06:00', '09:00'), at(3, 10)), { state: 'none', nextIn: 7 });
  assert.equal(statusOf(rule([], '', ''), at(3, 10)).state, 'unknown');
});

test('표시 문구', () => {
  assert.equal(daysText(rule([0, 1, 3])), '월·수·일');
  assert.equal(daysText(rule([0, 1, 2, 3, 4, 5])), '토요일 빼고 매일');
  assert.equal(rangeText({ begin: '20:00', end: '05:30' }), '저녁 8시 ~ 다음 날 새벽 5시 30분');
  assert.equal(rangeText({ begin: '19:00', end: '23:59' }), '저녁 7시 ~ 밤 12시');
  assert.equal(rangeText({ begin: '00:00', end: '23:59' }), '하루 종일');
});

test('설날·추석은 음력으로 계산하고, 미수거일 문구와 맞을 때만 안내', () => {
  assert.equal(holidayOf('2027-02-07').name, '설날');
  assert.equal(holidayOf('2027-02-06').name, '설 연휴');
  assert.equal(holidayOf('2027-09-15').name, '추석');
  assert.equal(mayBeOff('설날 및 추석 당일', '2027-02-07'), '설날');
  assert.equal(mayBeOff('설날 및 추석 당일', '2026-12-25'), null);
  assert.equal(mayBeOff('토,일요일+공휴일', '2026-12-25'), '성탄절');
  assert.equal(mayBeOff('명절+임시공휴일', '2026-12-25'), null);
});

const row = (no, area, place, dow, extra = {}) => ({
  MNG_NO: no, CTPV_NM: '예시도', OPN_ATMY_GRP_CD: '9000001', SGG_NM: '가상시', MNG_ZONE_NM: '1권역', MNG_ZONE_TRGT_RGN_NM: area, EMSN_PLC: place,
  LF_WST_EMSN_DOW: dow, LF_WST_EMSN_BGNG_TM: '20:00', LF_WST_EMSN_END_TM: '05:00', FOD_WST_EMSN_DOW: dow, RCYCL_EMSN_DOW: dow, DAT_CRTR_YMD: '2026-01-01', ...extra,
});

test('중복 행을 묶고, 일정이 하나뿐이면 동네 선택을 없앰', () => {
  const [r] = transform([row('1', '하늘동', 'A', '월'), row('2', '하늘동', 'A', '월'), row('3', '바다동', 'B', '월')]);
  assert.equal(r.schedules.length, 1);
  assert.deepEqual(r.spots, [{ id: 'all', name: '', area: '', date: '2026-01-01', places: ['A', 'B'], s: 0 }]);
});

test('일정이 바뀌어도 같은 동네를 찾고, 애매하면 다시 고르게 함', () => {
  const [before] = transform([row('1', '하늘동', 'A', '월'), row('2', '바다동', 'B', '화')]);
  const spot = before.spots.find((s) => s.area === '하늘동');
  const sel = { region: '9000001', spot: spot.id, schedule: before.schedules[spot.s].id };
  assert.deepEqual(resolveSelection(before, sel).schedule.general.days, [1]);
  const [changed] = transform([row('1', '하늘동', 'A', '목'), row('2', '바다동', 'B', '화')]);
  assert.deepEqual(resolveSelection(changed, sel).schedule.general.days, [4]);
  const [split] = transform([row('1', '하늘동', 'A', '목'), row('2', '하늘동', 'B', '금')]);
  assert.equal(resolveSelection(split, sel), null);
});

test('알림: 저녁 시작은 오늘, 아침 시작은 내일로 알리고 미수거일은 건너뜀', () => {
  const s = { general: rule([3], '20:00', '05:00'), food: rule([4], '06:00', '09:00'), recycle: rule([5], '20:00', '05:00'), off: '공휴일' };
  const all = ['general', 'food', 'recycle'];
  assert.deepEqual(upcomingKinds(s, all, at(3, 17)), { when: '오늘', date: '2026-12-23', kinds: ['general'] });
  assert.deepEqual(upcomingKinds(s, ['food'], at(3, 17)), { when: '내일', date: '2026-12-24', kinds: ['food'] });
  assert.equal(upcomingKinds(s, ['recycle'], at(3, 17)), null);
  assert.equal(upcomingKinds(s, all, { day: 5, min: 1020, date: '2026-12-25' }), null);
});
