/**
 * 생활쓰레기배출정보 API 원본 행을 앱이 읽는 모양으로 바꿔요 (네트워크 없음, 테스트 대상).
 *
 * 원본은 같은 내용이 관리번호·주소만 다르게 수천 번 반복돼요(예: 유성구 약 1만 건).
 * 그래서 "일정"과 "동네·구역"을 나눠 저장해요.
 */
import { createHash } from 'node:crypto';

const EMPTY = new Set(['', '-', '.', '없음', '해당없음', '해당 없음', '해당사항없음', '해당사항 없음', 'null', 'undefined']);
const clean = (v) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return EMPTY.has(s) ? '' : s;
};
const time = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(clean(v)) ? clean(v) : '');
const DAYS = '일월화수목금토';

/** '월+수+기타' → { days: [1, 3], etc: true } */
export function parseDays(v) {
  const days = new Set();
  let etc = false;
  for (const p of clean(v).split('+').map((x) => x.trim()).filter(Boolean)) {
    const i = p.length === 1 ? DAYS.indexOf(p) : -1;
    if (i >= 0) days.add(i);
    else etc = true;
  }
  return { days: [...days].sort((a, b) => a - b), etc };
}

const kind = (r, p) => {
  const { days, etc } = parseDays(r[`${p}_EMSN_DOW`]);
  return {
    days,
    ...(etc && { etc }),
    begin: time(r[`${p}_EMSN_BGNG_TM`]),
    end: time(r[`${p}_EMSN_END_TM`]),
    how: clean(r[`${p}_EMSN_MTHD`]),
  };
};

/** 원본에 '시'가 빠진 이름 보정 */
const SGG_FIX = { 남양주: '남양주시', 동두천: '동두천시' };

const hash = (v) => createHash('sha1').update(v).digest('hex').slice(0, 10);

/**
 * 지역마다 { schedules, spots }를 만들어요.
 * - schedules: 요일·시간·방법이 서로 다른 일정 (id는 내용 해시)
 * - spots: 사용자가 고르는 동네·구역. s는 schedules의 순번, id는 이름+대상 지역 해시라 일정이 바뀌어도 그대로예요.
 */
export function transform(rows) {
  const regions = new Map();
  for (const r of rows) {
    const code = clean(r.OPN_ATMY_GRP_CD);
    const sido = clean(r.CTPV_NM);
    if (!/^\d{7}$/.test(code) || !sido) continue;
    if (!regions.has(code)) {
      const sgg = clean(r.SGG_NM);
      regions.set(code, { code, sido, sgg: SGG_FIX[sgg] ?? sgg, schedules: new Map(), spots: new Map() });
    }
    const region = regions.get(code);
    const schedule = {
      general: kind(r, 'LF_WST'),
      food: kind(r, 'FOD_WST'),
      recycle: kind(r, 'RCYCL'),
      bulk: {
        how: clean(r.TMPRY_BULK_WASTE_EMSN_MTHD),
        place: clean(r.TMPRY_BULK_WASTE_EMSN_PLC),
        begin: time(r.TMPRY_BULK_WASTE_EMSN_BGNG_TM),
        end: time(r.TMPRY_BULK_WASTE_EMSN_END_TM),
      },
      placeType: clean(r.EMSN_PLC_TYPE),
      off: clean(r.UNCLLT_DAY),
      dept: clean(r.MNG_DEPT_NM),
      tel: clean(r.MNG_DEPT_TELNO),
    };
    const sid = hash(JSON.stringify(schedule));
    if (!region.schedules.has(sid)) region.schedules.set(sid, { id: sid, ...schedule });

    const name = clean(r.MNG_ZONE_NM);
    const area = clean(r.MNG_ZONE_TRGT_RGN_NM);
    const id = hash(`${name}|${area}`);
    const key = `${id}|${sid}`;
    if (!region.spots.has(key)) region.spots.set(key, { id, sid, name, area, places: new Set(), date: '' });
    const spot = region.spots.get(key);
    const place = clean(r.EMSN_PLC);
    if (place && place !== name && place !== area) spot.places.add(place);
    const date = clean(r.DAT_CRTR_YMD);
    if (date > spot.date) spot.date = date;
  }

  const ko = (a, b) => a.localeCompare(b, 'ko', { numeric: true });
  return [...regions.values()]
    .map(({ schedules, spots, ...region }) => {
      const ids = [...schedules.keys()].sort();
      if (ids.length === 1) {
        // 지역 전체 일정이 같으면 동네를 고를 필요가 없어요
        const all = [...spots.values()];
        const places = [...new Set(all.flatMap((x) => [...x.places]))];
        const date = all.reduce((d, x) => (x.date > d ? x.date : d), '');
        const whole = { id: 'all', name: '', area: '', date, places: places.length <= 3 ? places.sort(ko) : [], s: 0 };
        return { ...region, schedules: [schedules.get(ids[0])], spots: [whole] };
      }
      return {
        ...region,
        schedules: ids.map((id) => schedules.get(id)),
        spots: [...spots.values()]
          .map(({ sid, places, ...x }) => ({ ...x, places: [...places].sort(ko), s: ids.indexOf(sid) }))
          .sort((a, b) => ko(a.name || a.area, b.name || b.area) || ko(a.area, b.area) || a.s - b.s),
      };
    })
    .sort((a, b) => ko(a.sido, b.sido) || ko(a.sgg, b.sgg));
}
