import { useSyncExternalStore } from 'react';
import { sampleProject, uid } from './data';
import type { Bulletin, Design, Project } from './types';

const KEY = 'worship-guide:claude-studio:v1';

function load(): Project {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Project;
      if (p.version === 1 && p.designs?.length && p.bulletins?.length) return p;
    }
  } catch {
    /* 깨진 저장값은 무시 */
  }
  return sampleProject();
}

let state: Project = load();
let saveError = '';
let savedBytes = 0;
const listeners = new Set<() => void>();
const past: Project[] = [];
const future: Project[] = [];
let lastKey = '';
let lastAt = 0;
let timer = 0;

const emit = () => listeners.forEach((l) => l());

function persist() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    try {
      const s = JSON.stringify(state);
      localStorage.setItem(KEY, s);
      savedBytes = s.length * 2; // UTF-16 기준 대략
      saveError = '';
    } catch (e) {
      saveError = '브라우저 저장 공간이 가득 찼습니다. 큰 이미지를 줄이거나 지우고, "파일로 저장"으로 백업하세요.';
      void e;
    }
    emit();
  }, 250);
}

export function useProject(): Project {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );
}
export const getProject = () => state;
export const storageInfo = () => ({ error: saveError, bytes: savedBytes });

/**
 * 상태 변경. key가 같고 1.2초 안에 이어지는 변경(글자 입력, 드래그)은 되돌리기 한 번으로 묶는다.
 */
export function update(fn: (p: Project) => Project, key = '') {
  const next = fn(state);
  if (next === state) return;
  const now = Date.now();
  if (!(key && key === lastKey && now - lastAt < 1200)) {
    past.push(state);
    if (past.length > 120) past.shift();
  }
  lastKey = key;
  lastAt = now;
  future.length = 0;
  state = next;
  persist();
  emit();
}
/** 드래그 중 미리보기: 되돌리기 기록 없이 바꾼다. 끝나면 commitFrom(시작상태)로 한 번에 기록 */
export function preview(next: Project) {
  state = next;
  emit();
}
export function commitFrom(start: Project) {
  if (state === start) return;
  past.push(start);
  future.length = 0;
  lastKey = '';
  persist();
  emit();
}
export function undo() {
  const p = past.pop();
  if (!p) return;
  future.push(state);
  state = p;
  lastKey = '';
  persist();
  emit();
}
export function redo() {
  const n = future.pop();
  if (!n) return;
  past.push(state);
  state = n;
  lastKey = '';
  persist();
  emit();
}
export const canUndo = () => past.length > 0;
export const canRedo = () => future.length > 0;

export function replaceAll(p: Project) {
  update(() => p);
}
export function resetSample() {
  update(() => sampleProject());
}

/* ---------- 편의 함수 ---------- */

export const currentBulletin = (p: Project) => p.bulletins.find((b) => b.id === p.current) ?? p.bulletins[0];
export const currentDesign = (p: Project) => p.designs.find((d) => d.id === p.design) ?? p.designs[0];

export function patchBulletin(fn: (b: Bulletin) => Bulletin, key = '') {
  update((p) => {
    const cur = currentBulletin(p);
    return { ...p, bulletins: p.bulletins.map((b) => (b.id === cur.id ? fn(b) : b)) };
  }, key);
}
export function patchDesign(fn: (d: Design) => Design, key = '') {
  update((p) => {
    const cur = currentDesign(p);
    return { ...p, designs: p.designs.map((d) => (d.id === cur.id ? fn(d) : d)) };
  }, key);
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 다음 주 주보: 가장 최근 주보를 복사해 날짜 +7일, 호수 +1, 에세이·소식 본문은 그대로 두고 에세이만 비운다 */
export function createNextWeek() {
  update((p) => {
    const last = [...p.bulletins].sort((a, b) => b.date.localeCompare(a.date))[0];
    const num = last.issue.match(/\d+/);
    const reid = <T extends { id: string }>(a: T[]) => a.map((x) => ({ ...x, id: uid() }));
    const nb: Bulletin = {
      ...structuredClone(last),
      id: uid(),
      date: addDays(last.date, 7),
      issue: num ? last.issue.replace(num[0], String(Number(num[0]) + 1)) : last.issue,
      services: last.services.map((s) => ({ ...s, id: uid(), rows: reid(s.rows) })),
      news: reid(last.news),
      serve: reid(last.serve),
      cleaning: reid(last.cleaning),
      essay: { title: '', body: '' },
    };
    return { ...p, bulletins: [...p.bulletins, nb], current: nb.id };
  });
}

export const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
};
export const fmtDateLong = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};
