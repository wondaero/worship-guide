import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { uid } from './data';
import { focusElement } from './Editor';
import { FitInfo, SHEET_W, Sheet } from './render';
import { createNextWeek, currentBulletin, currentDesign, fmtDateLong, patchBulletin, update, useProject } from './store';
import type { Bulletin, Church, El, Pair, SideKey } from './types';

const PX = 96 / 25.4;

/* ---------------- 입력 부품 ---------------- */

function T({ label, v, set, ph, k }: { label: string; v: string; set: (s: string) => void; ph?: string; k: string }) {
  return (
    <label className="f">
      <span>{label}</span>
      <input value={v} placeholder={ph} onChange={(e) => set(e.target.value)} data-k={k} />
    </label>
  );
}
function A({ label, v, set, rows = 3, ph }: { label: string; v: string; set: (s: string) => void; rows?: number; ph?: string }) {
  return (
    <label className="f">
      <span>{label}</span>
      <textarea rows={rows} value={v} placeholder={ph} onChange={(e) => set(e.target.value)} />
    </label>
  );
}

function move<T>(a: T[], i: number, d: number) {
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  const n = [...a];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

function PairList({
  items, set, labels, add, three,
}: {
  items: Pair[]; set: (p: Pair[]) => void; labels: [string, string, string?]; add: string; three?: boolean;
}) {
  return (
    <div className="plist">
      <div className={`plist-head ${three ? 'three' : ''}`}>
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
        {three && <span>{labels[2]}</span>}
        <span />
      </div>
      {items.map((it, i) => (
        <div key={it.id} className={`prow ${three ? 'three' : ''}`}>
          <input value={it.a} onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, a: e.target.value } : x)))} aria-label={labels[0]} />
          <input value={it.b} onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, b: e.target.value } : x)))} aria-label={labels[1]} />
          {three && <input value={it.c ?? ''} onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, c: e.target.value } : x)))} aria-label={labels[2]} />}
          <div className="rbtn">
            <button onClick={() => set(move(items, i, -1))} aria-label="위로">↑</button>
            <button onClick={() => set(move(items, i, 1))} aria-label="아래로">↓</button>
            <button onClick={() => set(items.filter((x) => x.id !== it.id))} aria-label="삭제">×</button>
          </div>
        </div>
      ))}
      <button className="add" onClick={() => set([...items, { id: uid(), a: '', b: '', c: '' }])}>+ {add}</button>
    </div>
  );
}

/* ---------------- 이번 주 ---------------- */

type Sec = 'cover' | 'order' | 'news' | 'serve' | 'essay' | 'church';
const SECS: [Sec, string][] = [
  ['cover', '표지·설교'],
  ['order', '예배 순서'],
  ['news', '교회 소식'],
  ['serve', '섬김·청소'],
  ['essay', '말씀 에세이'],
  ['church', '교회 정보'],
];

export function Week({ go }: { go: (m: 'design') => void }) {
  const p = useProject();
  const b = currentBulletin(p);
  const d = currentDesign(p);
  const [sec, setSec] = useState<Sec>('cover');
  const set = (fn: (b: Bulletin) => Bulletin, key: string) => patchBulletin(fn, `b:${b.id}:${key}`);
  const setC = (fn: (c: Church) => Church, key: string) => update((pp) => ({ ...pp, church: fn(pp.church) }), `c:${key}`);

  return (
    <div className="week">
      <section className="week-form">
        <div className="week-head">
          <div>
            <h2>{fmtDateLong(b.date)} 주보</h2>
            <p className="hint">글만 입력하세요. 디자인은 "{d.name}"이 자동으로 입혀집니다.</p>
          </div>
          <button className="primary" onClick={() => createNextWeek()}>다음 주 주보 만들기</button>
        </div>
        <div className="tabs">
          {SECS.map(([k, l]) => (
            <button key={k} className={sec === k ? 'on' : ''} onClick={() => setSec(k)}>{l}</button>
          ))}
        </div>

        {sec === 'cover' && (
          <div className="fgrid">
            <label className="f">
              <span>날짜</span>
              <input type="date" value={b.date} onChange={(e) => set((x) => ({ ...x, date: e.target.value }), 'date')} />
            </label>
            <T k="issue" label="호수" v={b.issue} set={(v) => set((x) => ({ ...x, issue: v }), 'issue')} />
            <T k="season" label="절기·주일 이름" v={b.season} ph="예: 대림절 셋째 주일" set={(v) => set((x) => ({ ...x, season: v }), 'season')} />
            <div className="wide">
              <A label="표지 말씀 (줄바꿈 그대로 인쇄)" rows={2} v={b.verse.text} set={(v) => set((x) => ({ ...x, verse: { ...x.verse, text: v } }), 'vt')} />
            </div>
            <T k="vref" label="말씀 장절" v={b.verse.ref} set={(v) => set((x) => ({ ...x, verse: { ...x.verse, ref: v } }), 'vr')} />
            <T k="series" label="설교 시리즈" v={b.sermon.series} set={(v) => set((x) => ({ ...x, sermon: { ...x.sermon, series: v } }), 'ss')} />
            <div className="wide">
              <T k="stitle" label="설교 제목" v={b.sermon.title} set={(v) => set((x) => ({ ...x, sermon: { ...x.sermon, title: v } }), 'st')} />
            </div>
            <T k="scripture" label="본문" v={b.sermon.scripture} set={(v) => set((x) => ({ ...x, sermon: { ...x.sermon, scripture: v } }), 'sc')} />
            <T k="preacher" label="설교자" v={b.sermon.preacher} set={(v) => set((x) => ({ ...x, sermon: { ...x.sermon, preacher: v } }), 'sp')} />
          </div>
        )}

        {sec === 'order' && (
          <div>
            {b.services.map((s, si) => (
              <div key={s.id} className="card-box">
                <div className="crow">
                  <input className="svc-name" value={s.name} onChange={(e) => set((x) => ({ ...x, services: x.services.map((y) => (y.id === s.id ? { ...y, name: e.target.value } : y)) }), `sn${s.id}`)} />
                  <button className="mini" onClick={() => set((x) => ({ ...x, services: move(x.services, si, -1) }), 'smv')}>↑</button>
                  <button className="mini" onClick={() => set((x) => ({ ...x, services: x.services.filter((y) => y.id !== s.id) }), 'sdel')}>예배 삭제</button>
                </div>
                <PairList
                  three
                  labels={['순서', '맡은 이', '비고 (찬송 등)']}
                  add="순서 추가"
                  items={s.rows.map((r) => ({ id: r.id, a: r.label, b: r.value, c: r.note }))}
                  set={(rows) =>
                    set((x) => ({ ...x, services: x.services.map((y) => (y.id === s.id ? { ...y, rows: rows.map((r) => ({ id: r.id, label: r.a, value: r.b, note: r.c })) } : y)) }), `rows${s.id}`)
                  }
                />
              </div>
            ))}
            <button className="add" onClick={() => set((x) => ({ ...x, services: [...x.services, { id: uid(), name: '새 예배', rows: [] }] }), 'sadd')}>+ 예배 추가</button>
            <p className="hint">"설교"가 들어간 첫 순서 아래에 설교 제목 카드가 자동으로 붙습니다.</p>
          </div>
        )}

        {sec === 'news' && (
          <div>
            {b.news.map((n, i) => (
              <div key={n.id} className="card-box news-edit">
                <div className="crow">
                  <span className="num">{i + 1}</span>
                  <input value={n.title} placeholder="제목" onChange={(e) => set((x) => ({ ...x, news: x.news.map((y) => (y.id === n.id ? { ...y, title: e.target.value } : y)) }), `nt${n.id}`)} />
                  <button className="mini" onClick={() => set((x) => ({ ...x, news: move(x.news, i, -1) }), 'nmv')}>↑</button>
                  <button className="mini" onClick={() => set((x) => ({ ...x, news: move(x.news, i, 1) }), 'nmv')}>↓</button>
                  <button className="mini" onClick={() => set((x) => ({ ...x, news: x.news.filter((y) => y.id !== n.id) }), 'ndel')}>×</button>
                </div>
                <textarea rows={2} value={n.body} placeholder="내용" onChange={(e) => set((x) => ({ ...x, news: x.news.map((y) => (y.id === n.id ? { ...y, body: e.target.value } : y)) }), `nb${n.id}`)} />
              </div>
            ))}
            <button className="add" onClick={() => set((x) => ({ ...x, news: [...x.news, { id: uid(), title: '', body: '' }] }), 'nadd')}>+ 소식 추가</button>
          </div>
        )}

        {sec === 'serve' && (
          <div>
            <h4>다음 주 섬김</h4>
            <PairList labels={['역할', '이름']} add="섬김 추가" items={b.serve} set={(v) => set((x) => ({ ...x, serve: v }), 'serve')} />
            <h4>청소 안내</h4>
            <PairList labels={['구역', '담당']} add="구역 추가" items={b.cleaning} set={(v) => set((x) => ({ ...x, cleaning: v }), 'clean')} />
            <p className="hint">줄이 늘어도 "스킨"이 줄마다 깔리므로 배경 그림을 다시 만들 필요가 없습니다.</p>
          </div>
        )}

        {sec === 'essay' && (
          <div>
            <T k="etitle" label="제목" v={b.essay.title} set={(v) => set((x) => ({ ...x, essay: { ...x.essay, title: v } }), 'et')} />
            <A label="본문 (빈 줄로 문단 구분)" rows={14} v={b.essay.body} set={(v) => set((x) => ({ ...x, essay: { ...x.essay, body: v } }), 'eb')} />
            <p className="hint">{b.essay.body.replace(/\s/g, '').length}자</p>
          </div>
        )}

        {sec === 'church' && (
          <div>
            <p className="hint">거의 바뀌지 않는 정보입니다. 모든 주보에 함께 쓰입니다.</p>
            <div className="fgrid">
              <T k="cname" label="교회 이름" v={p.church.name} set={(v) => setC((c) => ({ ...c, name: v }), 'name')} />
              <T k="csub" label="영문 이름" v={p.church.nameSub} set={(v) => setC((c) => ({ ...c, nameSub: v }), 'sub')} />
              <T k="ytitle" label="올해 주제" v={p.church.yearTitle} set={(v) => setC((c) => ({ ...c, yearTitle: v }), 'yt')} />
              <T k="ylead" label="주제 문구" v={p.church.yearLead} set={(v) => setC((c) => ({ ...c, yearLead: v }), 'yl')} />
              <T k="addr" label="주소" v={p.church.address} set={(v) => setC((c) => ({ ...c, address: v }), 'addr')} />
              <T k="web" label="홈페이지" v={p.church.web} set={(v) => setC((c) => ({ ...c, web: v }), 'web')} />
              <div className="wide">
                <T k="vurl" label="교인용 주보 주소 (QR) — 비우면 이 스튜디오의 #view" v={p.church.viewerUrl} set={(v) => setC((c) => ({ ...c, viewerUrl: v }), 'vurl')} />
              </div>
            </div>
            <h4>교역자</h4>
            <PairList three labels={['직분', '이름', '연락처']} add="교역자 추가" items={p.church.staff} set={(v) => setC((c) => ({ ...c, staff: v }), 'staff')} />
            <h4>예배 안내 시간표</h4>
            <PairList three labels={['예배', '시간', '장소']} add="예배 추가" items={p.church.times} set={(v) => setC((c) => ({ ...c, times: v }), 'times')} />
            <h4>교회 비전</h4>
            <T k="vhead" label="머리말" v={p.church.vision.heading} set={(v) => setC((c) => ({ ...c, vision: { ...c.vision, heading: v } }), 'vh')} />
            <A label="소개" v={p.church.vision.intro} set={(v) => setC((c) => ({ ...c, vision: { ...c.vision, intro: v } }), 'vi')} />
            <PairList labels={['핵심어', '설명']} add="목표 추가" items={p.church.vision.goals} set={(v) => setC((c) => ({ ...c, vision: { ...c.vision, goals: v } }), 'vg')} />
            <h4>링크 (QR로 연결)</h4>
            <PairList labels={['이름', '주소']} add="링크 추가" items={p.church.links} set={(v) => setC((c) => ({ ...c, links: v }), 'links')} />
          </div>
        )}
      </section>

      <WeekPreview go={go} />
    </div>
  );
}

/* ---------------- 미리보기 + 점검 ---------------- */

function WeekPreview({ go }: { go: (m: 'design') => void }) {
  const p = useProject();
  const b = currentBulletin(p);
  const d = currentDesign(p);
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [fits, setFits] = useState<Record<string, FitInfo>>({});
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onFit = useCallback((id: string, f: FitInfo) => setFits((m) => (m[id]?.over === f.over && Math.abs((m[id]?.scale ?? 1) - f.scale) < 0.005 ? m : { ...m, [id]: f })), []);
  const s = w / (SHEET_W * PX);
  const all: [SideKey, El][] = (['outside', 'inside'] as const).flatMap((sd) => d.sides[sd].els.filter((e) => !e.hidden).map((e) => [sd, e] as [SideKey, El]));
  const bad = all.filter(([, e]) => fits[e.id]?.over);
  const small = all.filter(([, e]) => !fits[e.id]?.over && (fits[e.id]?.scale ?? 1) < 0.97);
  const name = (e: El) => e.name || (e.type === 'text' ? e.text : e.type);

  return (
    <section className="week-prev" ref={boxRef}>
      <div className={`check ${bad.length ? 'bad' : small.length ? 'mid' : 'good'}`}>
        <b>{bad.length ? `넘치는 칸 ${bad.length}개` : '인쇄 준비 완료 — 모든 칸이 들어갑니다'}</b>
        {bad.map(([sd, e]) => (
          <div key={e.id} className="check-row">
            <span>{sd === 'outside' ? '바깥면' : '안쪽면'} · {name(e)}</span>
            <button className="mini" onClick={() => (focusElement(sd, e.id), go('design'))}>칸 고치기</button>
          </div>
        ))}
        {small.map(([sd, e]) => (
          <div key={e.id} className="check-row soft">
            <span>{sd === 'outside' ? '바깥면' : '안쪽면'} · {name(e)} — 글자 {Math.round((fits[e.id]?.scale ?? 1) * 100)}%로 자동 축소</span>
          </div>
        ))}
        {bad.length > 0 && <p className="hint">내용을 줄이거나, "칸 고치기"로 칸을 키우세요.</p>}
      </div>
      {(['outside', 'inside'] as const).map((sd) => (
        <div key={sd} className="prev-sheet">
          <span className="lbl">{sd === 'outside' ? '바깥면 (접는면 · 뒷표지 · 앞표지)' : '안쪽면 (비전 · 예배 순서 · 에세이)'}</span>
          <div style={{ width: w, height: (w * 210) / 297, overflow: 'hidden' }}>
            <div style={{ transform: `scale(${s})`, transformOrigin: '0 0' }}>
              <Sheet design={d} side={sd} b={b} c={p.church} onFit={onFit} className="shadow" />
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

export function Field({ children }: { children: ReactNode }) {
  return <div className="f">{children}</div>;
}
