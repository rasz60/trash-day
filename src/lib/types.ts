export type KindId = 'general' | 'food' | 'recycle';

export interface KindRule {
  /** 배출 요일 (0=일 … 6=토) */
  days: number[];
  /** 원본에 '기타'가 섞여 있어 요일만으로는 알 수 없는 경우 */
  etc?: boolean;
  begin: string;
  end: string;
  how: string;
}
export interface Schedule extends Record<KindId, KindRule> {
  id: string;
  bulk: { how: string; place: string; begin: string; end: string };
  placeType: string;
  /** 미수거일 (원문 그대로) */
  off: string;
  dept: string;
  tel: string;
}
export interface Spot {
  id: string;
  name: string;
  area: string;
  places: string[];
  date: string;
  /** schedules의 순번 */
  s: number;
}
export interface RegionInfo {
  code: string;
  sido: string;
  sgg: string;
}
export interface RegionData extends RegionInfo {
  schedules: Schedule[];
  spots: Spot[];
}
export interface DataIndex {
  source: string;
  updatedAt: string;
  isMock?: boolean;
  unavailable?: boolean;
  collectFailedAt?: string;
  regions: RegionInfo[];
}
/** 저장하는 선택값. 일정 내용이 아니라 동네를 가리켜서 일정이 바뀌면 자동으로 새 일정을 보여줘요. */
export interface Selection {
  region: string;
  spot: string;
  schedule: string;
}
