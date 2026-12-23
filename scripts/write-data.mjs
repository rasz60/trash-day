import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const SOURCE = '행정안전부 생활쓰레기배출정보 (공공데이터포털)';

/** index.json(지역 목록)과 r/<지역코드>.json(지역별 일정과 구역)을 써요. */
export async function writeData(out, regions, meta) {
  await rm(out, { recursive: true, force: true });
  await mkdir(resolve(out, 'r'), { recursive: true });
  for (const r of regions) await writeFile(resolve(out, 'r', `${r.code}.json`), JSON.stringify(r));
  const index = {
    source: SOURCE,
    ...meta,
    regions: regions.map(({ code, sido, sgg }) => ({ code, sido, sgg })),
  };
  await writeFile(resolve(out, 'index.json'), JSON.stringify(index));
}
