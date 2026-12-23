#!/usr/bin/env node
/**
 * 공공데이터포털 "행정안전부_생활쓰레기배출정보 조회서비스"를 모두 받아 public/data에 저장해요.
 *   DATA_GO_KR_KEY=일반인증키(Decoding) node scripts/collect.mjs
 *   node scripts/collect.mjs --from 저장해둔응답.json   (네트워크 없이 변환만)
 *
 * 인증키는 앱 코드에 넣지 마세요. 이 스크립트는 GitHub Actions에서만 돌려요.
 * 일부만 받은 데이터가 배포되지 않게, 건수가 맞지 않으면 실패로 끝내요.
 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from './transform.mjs';
import { writeData } from './write-data.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/data');
const ENDPOINT = 'https://apis.data.go.kr/1741000/household_waste_info/info';
const PAGE_SIZE = 100; // 더 크게 요청해도 100건만 와요
const MIN_REGIONS = 180; // 2026년 12월 기준 223곳
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const bodyOf = (json) => (json.response ?? json).body;
const rowsOf = (body) => {
  const item = body?.items?.item ?? body?.items ?? [];
  return Array.isArray(item) ? item : 'MNG_NO' in item ? [item] : Object.values(item);
};

async function fetchPage(key, pageNo) {
  const params = new URLSearchParams({ serviceKey: key, pageNo: String(pageNo), numOfRows: String(PAGE_SIZE), returnType: 'JSON' });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(30_000) });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      if (/OpenAPI_ServiceResponse|cmmMsgHeader/.test(text)) throw new Error(`게이트웨이 오류: ${text.slice(0, 300)}`);
      const json = JSON.parse(text);
      const header = (json.response ?? json).header;
      if (header?.resultCode && !/^0+$/.test(String(header.resultCode))) {
        throw new Error(`API 오류 ${header.resultCode}: ${header.resultMsg}`);
      }
      const body = bodyOf(json);
      if (!body) throw new Error('응답에 body가 없어요');
      return { rows: rowsOf(body), total: Number(body.totalCount), size: Number(body.numOfRows) || PAGE_SIZE };
    } catch (e) {
      // 오류 문구에 인증키가 섞여 로그로 나가지 않게 지워요
      const message = String(e.message).replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***');
      if (attempt === 4) throw new Error(`${pageNo}페이지: ${message}`);
      await sleep(3000 * attempt);
    }
  }
}

async function fetchAll() {
  const key = process.env.DATA_GO_KR_KEY?.trim();
  if (!key) throw new Error('DATA_GO_KR_KEY 환경변수에 공공데이터포털 인증키를 넣어주세요.');
  const first = await fetchPage(key, 1);
  if (!(first.total > 0)) throw new Error('전체 건수(totalCount)를 확인할 수 없어요.');
  const pages = Math.ceil(first.total / first.size);
  console.log(`전체 ${first.total}건, ${pages}페이지`);
  const rows = [...first.rows];
  for (let p = 2; p <= pages; p++) {
    await sleep(150);
    rows.push(...(await fetchPage(key, p)).rows);
    if (p % 50 === 0) console.log(`${p}/${pages}페이지`);
  }
  if (rows.length !== first.total) throw new Error(`건수가 맞지 않아요: 전체 ${first.total}, 받은 ${rows.length}`);
  return rows;
}

try {
  const from = process.argv.indexOf('--from');
  let rows;
  if (from > 0) {
    const json = JSON.parse(await readFile(process.argv[from + 1], 'utf8'));
    rows = rowsOf(bodyOf(json.data ?? json));
  } else {
    rows = await fetchAll();
  }
  const regions = transform(rows);
  if (regions.length < MIN_REGIONS) throw new Error(`지역이 ${regions.length}곳뿐이라 저장하지 않아요 (최소 ${MIN_REGIONS}).`);
  await writeData(OUT, regions, { updatedAt: new Date().toISOString() });
  console.log(`저장 완료: ${rows.length}건 → 지역 ${regions.length}곳, 일정 ${regions.reduce((n, r) => n + r.schedules.length, 0)}개, 구역 ${regions.reduce((n, r) => n + r.spots.length, 0)}개`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
