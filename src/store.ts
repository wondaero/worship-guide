/**
 * 데이터 저장소. 지금은 브라우저 localStorage에 저장한다(MVP).
 * 나중에 Supabase로 바꿀 때는 이 파일의 load/persist만 교체하면 된다.
 */
import { useSyncExternalStore } from 'react';
import type { Bulletin, Db } from './types';
import { seed } from './seed';

const KEY = 'worship-guide:v1';
const subs = new Set<() => void>();

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d?.version === 1) return d as Db;
    }
  } catch {
    /* 저장소를 못 쓰면 샘플로 시작 */
  }
  return seed();
}

let db: Db = load();
let saveError = '';

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    saveError = '';
  } catch (e) {
    saveError = '저장 공간이 부족하거나 저장할 수 없습니다. 큰 배경 이미지를 줄여 주세요.';
    console.warn(e);
  }
}

const emit = () => subs.forEach((f) => f());

// 다른 탭(예: 관리자 탭에서 수정 → 교인 화면 탭)에 바로 반영
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    db = load();
    emit();
  }
});

export function useDb(): Db {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => db,
  );
}

export const getSaveError = () => saveError;

export function update(fn: (d: Db) => void) {
  const next = structuredClone(db);
  fn(next);
  db = next;
  persist();
  emit();
}

export function resetDb() {
  db = seed();
  persist();
  emit();
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export const byDateDesc = (a: Bulletin, b: Bulletin) => b.date.localeCompare(a.date);

export function latestPublished(d: Db): Bulletin | undefined {
  return d.bulletins.filter((b) => b.status === 'published').sort(byDateDesc)[0];
}

function addDays(date: string, days: number) {
  const [y, m, dd] = date.split('-').map(Number);
  const t = new Date(y, m - 1, dd + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

export function nextSunday(): string {
  const t = new Date();
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  return addDays(today, (7 - t.getDay()) % 7);
}

/** 가장 최근 주보를 복사해 다음 주 주보 초안을 만든다. */
export function createNext(): string {
  const id = uid();
  update((d) => {
    const last = [...d.bulletins].sort(byDateDesc)[0];
    const date = last ? addDays(last.date, 7) : nextSunday();
    const src: Bulletin = last ?? seed().bulletins[0];
    const copy: Bulletin = structuredClone(src);
    copy.id = id;
    copy.date = date;
    copy.status = 'draft';
    copy.updatedAt = Date.now();
    copy.worship.forEach((w) => (w.id = uid()));
    copy.news.forEach((w) => (w.id = uid()));
    // 봉사자: 지난주의 '다음 주'가 이번 주로 올라온다
    copy.servants = copy.servants.map((s) => ({ ...s, id: uid(), thisWeek: s.nextWeek, nextWeek: '' }));
    d.bulletins.push(copy);
  });
  return id;
}

export function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

export function viewerBaseUrl(d: Db) {
  return d.settings.publicUrl.trim() || location.origin + location.pathname;
}
