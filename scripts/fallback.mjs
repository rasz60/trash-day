#!/usr/bin/env node
/**
 * 수집이 실패했을 때 지금 배포된 실제 데이터를 그대로 다시 받아 유지해요.
 * 유지할 데이터가 없으면 unavailable 상태로 만들어요. 예시 데이터를 대신 내보내지 않아요.
 *   node scripts/fallback.mjs https://<계정>.github.io/<저장소>/data
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeData } from './write-data.mjs';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public/data');
const base = process.argv[2];
const get = async (path) => {
  const res = await fetch(`${base}/${path}`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (res.status === 404 && path === 'index.json') return null; // 아직 배포한 적이 없음
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.json();
};

const now = new Date().toISOString();
// 일시적인 오류면 여기서 실패해 배포를 멈춰요 → 지금 배포된 사이트가 그대로 남아요
const prev = await get('index.json');
if (prev && !prev.isMock && !prev.unavailable && prev.regions?.length) {
  const regions = [];
  for (const r of prev.regions) regions.push(await get(`r/${r.code}.json`));
  await writeData(OUT, regions, { updatedAt: prev.updatedAt, collectFailedAt: now });
  console.log(`기존 데이터를 유지해요 (수집일 ${prev.updatedAt}).`);
} else {
  await writeData(OUT, [], { updatedAt: now, unavailable: true });
  console.log('유지할 실제 데이터가 없어 "조회 불가" 상태로 배포해요.');
}
