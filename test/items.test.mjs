import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemOfDay, searchItems, sentences, waysOf } from '../src/lib/items.ts';

const ways = (how) => waysOf({ name: '', how });

test('공식 문구에 나온 배출 방법만 뽑기', () => {
  assert.deepEqual(ways('· 복합재질로 재활용이 어려우므로 일반쓰레기로 배출합니다.'), ['general']);
  assert.deepEqual(ways('· 종량제봉투 또는 대형폐기물로 배출합니다.'), ['general', 'bulk']);
  assert.deepEqual(ways('· 식물지지대는 고철로 배출합니다.'), ['recycle']);
  assert.deepEqual(ways('· 음식물류 폐기물 종량제봉투로 배출합니다.'), ['food']);
  assert.deepEqual(ways('· 전용수거함으로 배출합니다.'), ['box']);
  assert.deepEqual(ways('· 음식물 등 이물질을 제거한 후 비닐류로 배출합니다.'), ['recycle']);
  assert.deepEqual(ways('· 신문지, 백상지 등 기타 종이류와 함께 배출합니다.'), ['recycle']);
  assert.deepEqual(ways('· 재활용이 어려우며 불에 타지 않는 불연성 폐기물로 전용봉투(마대)에 담아 배출합니다.'), ['hard']);
  assert.deepEqual(ways('· 상태가 좋은 의류는 의류 수거함으로 배출합니다. · 다만, 솜이불 등 의류 수거함으로 배출하기 어려운 품목이 있으며 해당 품목들은 일반폐기물, 대형폐기물 배출방법에 의거하여 배출합니다.'), []);
  assert.deepEqual(ways('· 솜 제품은 의류 수거함으로 배출하기 어려운 품목이며 일반쓰레기로 배출합니다.'), ['general']);
  assert.deepEqual(ways('· 펌프는 재활용이 어려우므로 제거한 후 일반쓰레기로 배출합니다.'), []);
  assert.deepEqual(ways('· 종이로 재활용하고 있습니다. · 비닐 코팅된 종이가방은 종량제봉투로 배출합니다.'), ['general', 'recycle']);
  assert.deepEqual(ways('· 벽돌은 불에타지 않은 폐기물로 불연성종량제봉투(마대)로 배출합니다.'), ['hard']);
  assert.deepEqual(ways('· 크기가 커 종량제봉투로 배출하기 어려운 경우에는 대형폐기물로 배출합니다.'), ['bulk']);
  assert.deepEqual(ways('· 스키신발은 재활용이 어렵습니다.'), []);
  assert.deepEqual(ways('· 음식물쓰레기로 배출하지 않습니다.'), []);
});
test('문장 나누기: 단어 사이 가운뎃점은 그대로', () => {
  assert.deepEqual(sentences('· 배출·수거를 합니다. ·해지면 버립니다.'), ['배출·수거를 합니다.', '해지면 버립니다.']);
});
test('검색 순서: 같은 이름 → 시작 → 포함', () => {
  const items = ['나무칼', '칼집', '칼(금속)'].map((name) => ({ name, how: '' }));
  assert.deepEqual(searchItems(items, '칼').map((i) => i.name), ['칼(금속)', '칼집', '나무칼']);
});
test('오늘의 품목은 날짜마다 바뀌어요', () => {
  const items = Array.from({ length: 886 }, (_, i) => ({ name: String(i), how: '' }));
  assert.equal(itemOfDay(items, '2026-12-23'), itemOfDay(items, '2026-12-23'));
  assert.notEqual(itemOfDay(items, '2026-12-23'), itemOfDay(items, '2026-12-24'));
  assert.equal(itemOfDay([], '2026-12-23'), null);
});
