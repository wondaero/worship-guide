import { useEffect, useRef, useState } from 'react';
import { TEMPLATES, uid } from './data';
import { Editor } from './Editor';
import { fmtBytes } from './image';
import { Print } from './Print';
import { useQr, viewerUrl } from './render';
import {
  canRedo, canUndo, currentBulletin, currentDesign, fmtDateLong, redo, replaceAll, resetSample, storageInfo, undo, update, useProject,
} from './store';
import type { Project } from './types';
import { Viewer } from './Viewer';
import { Week } from './Week';

type Mode = 'week' | 'design' | 'print' | 'phone';
const MODES: [Mode, string, string][] = [
  ['week', '이번 주', '글 입력'],
  ['design', '디자인', '절기마다'],
  ['print', '인쇄', 'A4 양면'],
  ['phone', '교인 화면', '모바일'],
];

const readHash = (): Mode | 'view' => {
  const h = location.hash.replace('#', '');
  if (h === 'view') return 'view';
  return (MODES.find(([m]) => m === h)?.[0] ?? 'week') as Mode;
};

export function App() {
  const [mode, setModeState] = useState<Mode | 'view'>(readHash());
  useEffect(() => {
    const on = () => setModeState(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const setMode = (m: Mode) => {
    location.hash = m;
    setModeState(m);
  };

  // 되돌리기 (입력칸 밖에서만)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') (e.preventDefault(), e.shiftKey ? redo() : undo());
      if (k === 'y') (e.preventDefault(), redo());
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  if (mode === 'view') return <Viewer />;

  return (
    <div className="app">
      <TopBar mode={mode} setMode={setMode} />
      <main className={`main main-${mode}`}>
        {mode === 'week' && <Week go={setMode} />}
        {mode === 'design' && <Editor />}
        {mode === 'print' && <Print />}
        {mode === 'phone' && <Phone />}
      </main>
    </div>
  );
}

function TopBar({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  const p = useProject();
  const b = currentBulletin(p);
  const d = currentDesign(p);
  const info = storageInfo();
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const LIMIT = 5e6;

  const save = () => {
    const blob = new Blob([JSON.stringify(p)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `주보-${b.date}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <header className="top no-print">
      <div className="brand">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
          <rect x="1" y="4" width="7.5" height="18" rx="1.5" fill="var(--brand2)" />
          <rect x="9.25" y="4" width="7.5" height="18" rx="1.5" fill="var(--brand)" />
          <rect x="17.5" y="4" width="7.5" height="18" rx="1.5" fill="var(--brand2)" />
          <path d="M13 8v10M9.8 11h6.4" stroke="#fff" strokeWidth="1.4" />
        </svg>
        <div>
          <b>주보 스튜디오</b>
          <small>Claude</small>
        </div>
      </div>
      <nav className="modes">
        {MODES.map(([m, l, s]) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
            {l}
            <small>{s}</small>
          </button>
        ))}
      </nav>
      <div className="grow" />
      <label className="pick">
        <span>주보</span>
        <select value={b.id} onChange={(e) => update((pp) => ({ ...pp, current: e.target.value }))}>
          {[...p.bulletins].sort((x, y) => y.date.localeCompare(x.date)).map((x) => (
            <option key={x.id} value={x.id}>{fmtDateLong(x.date)}</option>
          ))}
        </select>
      </label>
      <label className="pick">
        <span>디자인</span>
        <select
          value={d.id}
          onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith('new:')) {
              const t = TEMPLATES.find((x) => x.id === v.slice(4))!;
              const nd = { ...t.make(), id: uid() };
              nd.name = `${nd.name} (새로)`;
              update((pp) => ({ ...pp, designs: [...pp.designs, nd], design: nd.id }));
            } else if (v === 'dup') {
              const nd = { ...structuredClone(d), id: uid(), name: `${d.name} 사본` };
              update((pp) => ({ ...pp, designs: [...pp.designs, nd], design: nd.id }));
            } else update((pp) => ({ ...pp, design: v }));
          }}
        >
          {p.designs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          <optgroup label="새 디자인">
            <option value="dup">지금 디자인 복제</option>
            {TEMPLATES.map((t) => <option key={t.id} value={`new:${t.id}`}>견본에서: {t.make().name}</option>)}
          </optgroup>
        </select>
      </label>
      <div className="hist">
        <button disabled={!canUndo()} onClick={undo} title="되돌리기 (Ctrl+Z)">되돌리기</button>
        <button disabled={!canRedo()} onClick={redo} title="다시 (Ctrl+Y)">다시</button>
      </div>
      <div className="more">
        <button onClick={() => setMenu((v) => !v)} aria-expanded={menu}>파일</button>
        {menu && (
          <div className="menu" onMouseLeave={() => setMenu(false)}>
            <div className={`meter ${info.error ? 'bad' : ''}`}>
              <span>브라우저 저장 공간</span>
              <div className="bar"><i style={{ width: `${Math.min(100, (info.bytes / LIMIT) * 100)}%` }} /></div>
              <small>{info.error || `${fmtBytes(info.bytes)} / 약 5MB 사용`}</small>
            </div>
            <button onClick={save}>파일로 저장 (백업)</button>
            <button onClick={() => fileRef.current?.click()}>파일 불러오기…</button>
            <button
              onClick={() => {
                if (!confirm('견본 상태로 되돌릴까요? (되돌리기로 취소할 수 있습니다)')) return;
                resetSample();
                setMenu(false);
              }}
            >
              견본으로 초기화
            </button>
            {p.designs.length > 1 && (
              <button
                className="danger"
                onClick={() => {
                  if (!confirm(`"${d.name}" 디자인을 지울까요?`)) return;
                  update((pp) => {
                    const rest = pp.designs.filter((x) => x.id !== d.id);
                    return { ...pp, designs: rest, design: rest[0].id };
                  });
                  setMenu(false);
                }}
              >
                이 디자인 지우기
              </button>
            )}
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const pj = JSON.parse(await f.text()) as Project;
              if (pj.version !== 1 || !pj.designs || !pj.bulletins) throw new Error();
              replaceAll(pj);
              setMenu(false);
            } catch {
              alert('주보 스튜디오 파일이 아닙니다.');
            }
          }}
        />
      </div>
      {info.error && <div className="save-err">{info.error}</div>}
    </header>
  );
}

function Phone() {
  const p = useProject();
  const url = viewerUrl(p.church);
  const qr = useQr(url, '#222222');
  return (
    <div className="phone-page">
      <div className="phone">
        <div className="phone-notch" />
        <div className="phone-screen">
          <Viewer embedded />
        </div>
      </div>
      <aside className="phone-side">
        <h2>교인 화면</h2>
        <p>표지는 인쇄 디자인을 그대로 잘라 쓰고, 본문은 휴대폰에서 읽기 좋게 큰 글자·한 줄 배치로 다시 짭니다.</p>
        <div className="qr-card">
          {qr && <img src={qr} alt="교인 화면 QR" />}
          <div>
            <b>이 주소로 열립니다</b>
            <code>{url}</code>
            <a href="#view" target="_blank" rel="noreferrer">새 창에서 열기</a>
          </div>
        </div>
        <div className="note">
          <b>한계 (솔직하게)</b>
          지금은 이 브라우저에만 저장됩니다. 그래서 교인 휴대폰에서는 이 내용이 보이지 않습니다. 실제로 나누려면 서버 저장소(예: Supabase)를 붙여야
          합니다. 붙이면 이 화면이 그대로 교인 주소가 됩니다.
        </div>
      </aside>
    </div>
  );
}
