#!/usr/bin/env node
/** 인증키 없이 화면을 볼 때 쓰는 예시 데이터예요. 실제 배출 일정이 아니에요. */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from './transform.mjs';
import { writeData } from './write-data.mjs';

const row = (n, sido, code, sgg, zone, area, general, food, recycle) => ({
  MNG_NO: String(n), CTPV_NM: sido, OPN_ATMY_GRP_CD: code, SGG_NM: sgg, MNG_ZONE_NM: zone, MNG_ZONE_TRGT_RGN_NM: area,
  LF_WST_EMSN_DOW: general, LF_WST_EMSN_BGNG_TM: '20:00', LF_WST_EMSN_END_TM: '05:00', LF_WST_EMSN_MTHD: '종량제봉투에 담아 배출',
  FOD_WST_EMSN_DOW: food, FOD_WST_EMSN_BGNG_TM: '20:00', FOD_WST_EMSN_END_TM: '05:00', FOD_WST_EMSN_MTHD: '물기를 빼고 전용용기에 배출',
  RCYCL_EMSN_DOW: recycle, RCYCL_EMSN_BGNG_TM: '19:00', RCYCL_EMSN_END_TM: '23:59', RCYCL_EMSN_MTHD: '품목별로 투명 봉투에 담아 배출',
  TMPRY_BULK_WASTE_EMSN_MTHD: '주민센터에 신고 후 스티커를 붙여 배출', TMPRY_BULK_WASTE_EMSN_PLC: '집 앞',
  EMSN_PLC: '집 앞', EMSN_PLC_TYPE: '문전수거', UNCLLT_DAY: '일요일+명절', MNG_DEPT_NM: '예시과', MNG_DEPT_TELNO: '', DAT_CRTR_YMD: '2026-12-01',
});
const rows = [
  row(1, '예시도', '9000001', '가상시', '1권역', '하늘동', '월+수+금', '일+화+목', '수'),
  row(2, '예시도', '9000001', '가상시', '2권역', '바다동+노을동', '일+화+목', '월+수+금', '일+목'),
  row(3, '예시도', '9000002', '보기군', '없음', '별빛면', '일+월+화+수+목+금', '화+금', '기타'),
];
const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public/data');
await writeData(out, transform(rows), { updatedAt: new Date().toISOString(), isMock: true });
console.log('예시 데이터를 만들었어요 (실제 배출 일정 아님).');
