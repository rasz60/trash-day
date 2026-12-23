import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemOfDay, searchItems, termsOf, waysOf } from '../src/lib/items.ts';

const ways = (how) => waysOf({ name: '', how });

test('공식 용어로 분류하기 (2026-12-23 실제 응답 값)', () => {
  assert.deepEqual(ways('종량제봉투'), ['general']);
  assert.deepEqual(ways('고철 수거함·비닐 수거함, 종량제봉투, 대형폐기물'), ['recycle', 'general', 'bulk']);
  assert.deepEqual(ways('불연성 종량제 특수마대'), ['hard']);
  assert.deepEqual(ways('음식물류폐기물, 종량제봉투'), ['food', 'general']);
  assert.deepEqual(ways('소형전기전자제품 수거함, 무상방문수거'), ['box']);
  assert.deepEqual(ways('처음 보는 방법'), ['box']);
});
test('겹치는 용어는 한 번만', () => {
  assert.deepEqual(termsOf('무상방문수거, 소형전기전자제품 수거함, 무상방문수거'), ['무상방문수거', '소형전기전자제품 수거함']);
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
