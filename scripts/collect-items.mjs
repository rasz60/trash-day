#!/usr/bin/env node
/**
 * "기후에너지환경부_분리배출 정보조회 서비스"의 품목별 배출방법을 모아 public/data/items.json에 저장해요.
 *   DATA_GO_KR_KEY=일반인증키(Decoding) node scripts/collect-items.mjs [지금 배포된 데이터 주소]
 *
 * - 품목명(itemNm)이 필수인 검색 API라서 item-names.json의 이름으로 나눠 찾고, 결과를 합쳐요.
 * - 받은 지 7일이 안 된 배포 데이터가 있으면 다시 받지 않아요.
 * - 실패하면 배포된 데이터를 유지하고, 그것도 없으면 파일을 만들지 않아요(앱에서 메뉴가 숨겨져요).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../public/data/items.json');
const ENDPOINT = 'https://apis.data.go.kr/1482000/WasteRecyclingService/getItem';
const PAGE_SIZE = 100;
const MIN_ITEMS = 300;
const FRESH_MS = 7 * 86_400_000 - 3_600_000;
const WORKERS = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = process.env.DATA_GO_KR_KEY?.trim();
const mask = (s) => (key ? String(s).replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***') : String(s));

class Denied extends Error {}

async function getPage(name, pageNo) {
  const params = new URLSearchParams({ serviceKey: key, pageNo: String(pageNo), numOfRows: String(PAGE_SIZE), itemNm: name });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(20_000) });
      const text = await res.text();
      if (res.status === 401 || res.status === 403 || /ACCESS_DENIED|NOT_REGISTERED|LIMITED_NUMBER/.test(text)) {
        throw new Denied(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      const json = JSON.parse(text);
      const root = json.response ?? json;
      const code = String(root.header?.resultCode ?? '');
      if (code === '03' || code === '3') return { rows: [], total: 0 }; // NODATA
      if (code && !/^0+$/.test(code)) throw new Error(`API 오류 ${code}: ${root.header.resultMsg}`);
      if (!root.body) throw new Error(`응답에 body가 없어요: ${text.slice(0, 200)}`);
      const item = root.body.items?.item ?? root.body.items ?? [];
      const rows = Array.isArray(item) ? item : item && typeof item === 'object' && item.itemNm ? [item] : [];
      return { rows, total: Number(root.body.totalCount) || rows.length };
    } catch (e) {
      if (e instanceof Denied || attempt === 3) throw e;
      await sleep(1500 * attempt);
    }
  }
}
async function search(name) {
  const first = await getPage(name, 1);
  const rows = [...first.rows];
  for (let p = 2; rows.length < first.total; p++) {
    const next = (await getPage(name, p)).rows;
    if (!next.length) break;
    rows.push(...next);
  }
  return rows;
}

const clean = (s) => String(s ?? '')
  .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\r/g, '').trim();

async function collect() {
  const found = new Map(); // 품목명 → 배출방법
  const add = (rows) => {
    for (const r of rows) {
      const name = clean(r.itemNm).replace(/\s+/g, ' ');
      const how = clean(r.dschgMthd);
      if (name && how) found.set(name, how);
    }
  };
  const names = JSON.parse(await readFile(resolve(HERE, 'item-names.json'), 'utf8'));
  // 첫 호출로 활용신청 여부를 확인하고, 응답 형태를 로그에 남겨요
  const probe = await search('이불');
  console.log(`응답 예: ${JSON.stringify(probe.slice(0, 2)).slice(0, 600)}`);
  add(probe);
  let i = 0;
  let failed = 0;
  let calls = 0;
  let denied = null;
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    while (i < names.length && !denied) {
      const name = names[i++];
      if (found.has(name)) continue; // 다른 검색에서 이미 나온 품목
      try {
        calls++;
        add(await search(name));
      } catch (e) {
        if (e instanceof Denied) denied = e;
        else if (++failed <= 3) console.warn(`"${name}" 실패: ${mask(e.message)}`);
      }
      await sleep(60);
    }
  }));
  if (denied) throw denied;
  if (failed > names.length * 0.05) throw new Error(`${failed}개 품목을 받지 못해 저장하지 않아요.`);
  if (found.size < MIN_ITEMS) throw new Error(`품목이 ${found.size}개뿐이라 저장하지 않아요 (최소 ${MIN_ITEMS}).`);
  console.log(`검색 ${calls}번 → 품목 ${found.size}개, 실패 ${failed}번`);
  return [...found].sort((a, b) => a[0].localeCompare(b[0], 'ko')).map(([name, how]) => ({ name, how }));
}

/** 배출방법 값이 바뀌면 앱의 분류(src/lib/items.ts)도 손봐야 해서, 어떤 값이 몇 개인지 로그에 남겨요. */
function report(items) {
  const n = new Map();
  for (const i of items) n.set(i.how, [...(n.get(i.how) ?? []), i.name]);
  console.log(`배출방법 ${n.size}가지`);
  for (const [how, names] of [...n].sort((a, b) => b[1].length - a[1].length).slice(0, 150)) {
    console.log(`  ${names.length}개 | ${how.replace(/\s+/g, ' ').slice(0, 160)} | ${names.slice(0, 4).join(', ')}`);
  }
}

const save = async (data) => {
  report(data.items);
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data));
};

const base = process.argv[2];
let prev = null;
if (base) {
  const res = await fetch(`${base}/items.json`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (res?.ok) prev = await res.json().catch(() => null);
}
if (prev?.items?.length && Date.now() - Date.parse(prev.updatedAt) < FRESH_MS) {
  await save(prev);
  console.log(`품목 ${prev.items.length}개를 그대로 써요 (수집일 ${prev.updatedAt}).`);
} else {
  try {
    if (!key) throw new Error('DATA_GO_KR_KEY가 없어요.');
    await save({ source: '기후에너지환경부 분리배출 정보조회 서비스 (공공데이터포털)', updatedAt: new Date().toISOString(), items: await collect() });
  } catch (e) {
    const hint = e instanceof Denied ? ' → 공공데이터포털에서 이 API(15156866)도 활용신청했는지 확인하세요.' : '';
    console.log(`::warning::품목 사전을 받지 못했어요. ${mask(e.message)}${hint}`);
    if (prev?.items?.length) await save(prev);
  }
}
