import { useEffect, useRef, useState } from 'react';
import type { Bulletin, Frame, OrderRow, SectionId, SectionStyle, Service, Theme } from '../types';
import { useDb, update, uid, viewerBaseUrl, formatDate, getSaveError, autoIssue } from '../store';
import { FONTS, SECTION_LABELS, SECTION_ORDER } from '../theme';
import { AdminBar } from './Admin';
import { Sheets } from './Sheets';
import { Area, Field, ListEditor, Text, readImage } from './fields';

type Tab = 'basic' | 'order' | 'news' | 'serve' | 'message' | 'design';
const TABS: [Tab, string][] = [
  ['basic', '기본·설교'],
  ['order', '예배 순서'],
  ['news', '교회소식'],
  ['serve', '섬김·청소'],
  ['message', '말씀 에세이'],
  ['design', '디자인'],
];

export function Editor({ id }: { id: string }) {
  const db = useDb();
  const b = db.bulletins.find((x) => x.id === id);
  const [tab, setTab] = useState<Tab>('basic');
  if (!b) {
    return (
      <div className="admin">
        <AdminBar />
        <p className="pad">
          주보를 찾을 수 없습니다. <a href="#admin">목록으로</a>
        </p>
      </div>
    );
  }
  const theme = db.themes.find((t) => t.id === b.themeId) ?? db.themes[0];
  const set = (fn: (x: Bulletin) => void) =>
    update((d) => {
      const x = d.bulletins.find((y) => y.id === id)!;
      fn(x);
      x.updatedAt = Date.now();
    });
  const dupDate = db.bulletins.some((x) => x.id !== id && x.date === b.date);
  const err = getSaveError();

  return (
    <div className="admin editor">
      <AdminBar>
        <a href={`#print-${b.id}`}>인쇄 화면</a>
      </AdminBar>
      <div className="ed-head">
        <div>
          <h1>{formatDate(b.date)}</h1>
          <span className={err ? 'warn' : 'hint'}>{err || '입력하는 즉시 자동 저장됩니다 · 교회비전, 예배 안내 시간, 통장, 표지는 설정에서 바꿉니다'}</span>
        </div>
        <div className="pub">
          <span className={`badge ${b.status}`}>{b.status === 'published' ? '발행됨' : '임시저장'}</span>
          {b.status === 'draft' ? (
            <button className="primary" onClick={() => set((x) => (x.status = 'published'))}>
              발행하기
            </button>
          ) : (
            <button onClick={() => set((x) => (x.status = 'draft'))}>발행 취소</button>
          )}
        </div>
      </div>

      <div className="ed-grid">
        <div className="ed-form">
          <div className="tabs" role="tablist">
            {TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>

          {tab === 'basic' && (
            <div className="form">
              <Field label="날짜">
                <input type="date" value={b.date} onChange={(e) => e.target.value && set((x) => (x.date = e.target.value))} />
              </Field>
              <Field label="호수 (비우면 자동)">
                <Text value={b.issue} placeholder={autoIssue(b.date)} onChange={(v) => set((x) => (x.issue = v))} />
              </Field>
              {dupDate && <p className="warn">같은 날짜의 주보가 이미 있습니다. 교인 화면에는 그중 하나만 보입니다.</p>}
              <Field label="설교 시리즈">
                <Text value={b.sermon.series} onChange={(v) => set((x) => (x.sermon.series = v))} placeholder="예: 믿음의 성격 2" />
              </Field>
              <Field label="설교 본문">
                <Text value={b.sermon.scripture} onChange={(v) => set((x) => (x.sermon.scripture = v))} placeholder="예: 요 21:17-19" />
              </Field>
              <Field label="설교 제목" wide>
                <Text value={b.sermon.title} onChange={(v) => set((x) => (x.sermon.title = v))} />
              </Field>
            </div>
          )}

          {tab === 'order' && <ServicesEditor services={b.services} onChange={(v) => set((x) => (x.services = v))} />}

          {tab === 'news' && (
            <>
              <p className="hint">
                번호 목록을 켜면 한 줄이 한 항목이 됩니다. '-'로 시작하는 줄은 바로 위 항목에 붙습니다. "통장 안내"는 설정의 통장 목록을 그대로 보여줍니다.
              </p>
              <ListEditor
                items={b.news}
                onChange={(items) => set((x) => (x.news = items))}
                make={() => ({ id: uid(), kind: 'text' as const, title: '', body: '', numbered: true })}
                addLabel="소식 묶음 추가"
                render={(n, p) => (
                  <div className="stackf">
                    <input aria-label="제목" placeholder="제목" value={n.title} onChange={(e) => p({ title: e.target.value })} />
                    {n.kind === 'accounts' ? (
                      <p className="hint">설정 › 통장 안내의 목록이 들어갑니다.</p>
                    ) : (
                      <>
                        <textarea aria-label="내용" placeholder="한 줄에 하나" rows={Math.max(2, n.body.split('\n').length)} value={n.body} onChange={(e) => p({ body: e.target.value })} />
                        <label className="check">
                          <input type="checkbox" checked={n.numbered} onChange={(e) => p({ numbered: e.target.checked })} />
                          번호 목록
                        </label>
                      </>
                    )}
                  </div>
                )}
              />
              {!b.news.some((n) => n.kind === 'accounts') && (
                <button type="button" onClick={() => set((x) => x.news.push({ id: uid(), kind: 'accounts', title: '통장 안내', body: '', numbered: false }))}>
                  + 통장 안내 넣기
                </button>
              )}
            </>
          )}

          {tab === 'serve' && (
            <>
              <h3 className="sub-h">다음주 섬김안내</h3>
              <ListEditor
                items={b.serveNext}
                onChange={(items) => set((x) => (x.serveNext = items))}
                make={() => ({ id: uid(), a: '', b: '' })}
                addLabel="역할 추가"
                render={(s, p) => (
                  <>
                    <input aria-label="역할" placeholder="역할" value={s.a} onChange={(e) => p({ a: e.target.value })} />
                    <input aria-label="이름" placeholder="이름" value={s.b} onChange={(e) => p({ b: e.target.value })} />
                  </>
                )}
              />
              <h3 className="sub-h">청소 안내</h3>
              <ListEditor
                items={b.cleaning}
                onChange={(items) => set((x) => (x.cleaning = items))}
                make={() => ({ id: uid(), a: '', b: '' })}
                addLabel="구역 추가"
                render={(s, p) => (
                  <>
                    <input aria-label="구분" placeholder="구분" value={s.a} onChange={(e) => p({ a: e.target.value })} />
                    <input aria-label="담당" placeholder="담당" value={s.b} onChange={(e) => p({ b: e.target.value })} />
                  </>
                )}
              />
            </>
          )}

          {tab === 'message' && (
            <div className="form">
              <Field label="제목 (선택)" wide>
                <Text value={b.message.title} onChange={(v) => set((x) => (x.message.title = v))} />
              </Field>
              <Field label={`본문 · ${b.message.body.length}자 (줄바꿈 = 문단)`} wide>
                <Area rows={16} value={b.message.body} onChange={(v) => set((x) => (x.message.body = v))} />
              </Field>
              <p className="hint wide">인쇄 칸에 넘치면 미리보기에서 글이 잘립니다. 대략 1,100자 안팎이 한 칸에 들어갑니다.</p>
            </div>
          )}

          {tab === 'design' && <DesignPanel b={b} theme={theme} themes={db.themes} setB={set} />}
        </div>

        <div className="ed-preview">
          <Preview>
            <Sheets b={b} theme={theme} settings={db.settings} qrUrl={viewerBaseUrl(db)} />
          </Preview>
        </div>
      </div>
    </div>
  );
}

function ServicesEditor({ services, onChange }: { services: Service[]; onChange: (s: Service[]) => void }) {
  const setSv = (id: string, patch: Partial<Service>) => onChange(services.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const hasSermon = services.some((s) => s.rows.some((r) => r.kind === 'sermon'));
  const row = (kind: OrderRow['kind']): OrderRow => ({ id: uid(), kind, label: '', person: '', note: '' });
  return (
    <div className="services">
      {services.map((sv) => (
        <div key={sv.id} className="svc">
          <div className="svc-head">
            <input aria-label="예배 이름" value={sv.name} onChange={(e) => setSv(sv.id, { name: e.target.value })} />
            <button type="button" className="ghost" onClick={() => onChange(services.filter((s) => s.id !== sv.id))}>
              예배 삭제
            </button>
          </div>
          <ListEditor
            items={sv.rows}
            onChange={(rows) => setSv(sv.id, { rows })}
            make={() => row('row')}
            addLabel="순서 추가"
            render={(r, p) =>
              r.kind === 'sermon' ? (
                <span className="sermon-chip">설교 블록 (시리즈 · 제목 · 본문 — 기본·설교 탭에서 입력)</span>
              ) : (
                <>
                  <input aria-label="순서" placeholder="순서" value={r.label} onChange={(e) => p({ label: e.target.value })} />
                  <input aria-label="담당" placeholder="담당" value={r.person} onChange={(e) => p({ person: e.target.value })} />
                  <input aria-label="비고" placeholder="비고 (예: 1부: 이OO)" value={r.note} onChange={(e) => p({ note: e.target.value })} />
                </>
              )
            }
          />
          {!hasSermon && (
            <button type="button" onClick={() => setSv(sv.id, { rows: [...sv.rows, row('sermon')] })}>
              + 설교 블록 넣기
            </button>
          )}
        </div>
      ))}
      <button type="button" className="add" onClick={() => onChange([...services, { id: uid(), name: '새 예배', rows: [] }])}>
        + 예배 추가
      </button>
    </div>
  );
}

/** 실제 mm 크기 시트를 영역 폭에 맞게 축소해서 보여준다 */
export function Preview({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(0.5);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setZ(Math.min(1, el.clientWidth / ((297 / 25.4) * 96 + 2))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="preview" ref={ref}>
      <div style={{ zoom: z }}>{children}</div>
    </div>
  );
}

const FRAMES: [Frame, string][] = [
  ['none', '없음'],
  ['line', '선'],
  ['dashed', '점선'],
  ['rounded', '둥근 상자'],
];

function FontSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {FONTS.map((f) => (
        <option key={f}>{f}</option>
      ))}
    </select>
  );
}

function DesignPanel({ b, theme, themes, setB }: { b: Bulletin; theme: Theme; themes: Theme[]; setB: (fn: (x: Bulletin) => void) => void }) {
  const [sec, setSec] = useState<SectionId>('cover');
  const st = theme.sections[sec];
  const users = useDb().bulletins.filter((x) => x.themeId === theme.id).length;
  const setTheme = (fn: (t: Theme) => void) => update((d) => fn(d.themes.find((t) => t.id === theme.id)!));
  const setSt = (patch: Partial<SectionStyle>) => setTheme((t) => Object.assign(t.sections[sec], patch));
  const duplicate = () => {
    const nid = uid();
    update((d) => {
      d.themes.push({ ...structuredClone(theme), id: nid, name: `${theme.name} 복사본` });
      d.bulletins.find((x) => x.id === b.id)!.themeId = nid;
    });
  };
  const colors: [keyof SectionStyle, string][] = [
    ['bg', '배경색'],
    ['fg', '글자색'],
    ['accent', '제목 띠 색'],
    ['accent2', '보조 띠·번호 색'],
    ['soft', '흐린 상자 색'],
  ];

  return (
    <div className="design">
      <div className="form">
        <Field label="이 주보의 테마">
          <select value={theme.id} onChange={(e) => setB((x) => (x.themeId = e.target.value))}>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="field">
          <span>&nbsp;</span>
          <button type="button" onClick={duplicate}>
            테마 복제해서 수정
          </button>
        </div>
        {users > 1 && <p className="warn wide">이 테마는 주보 {users}개가 함께 씁니다. 여기서 바꾸면 모두 바뀝니다. 이번 주만 바꾸려면 먼저 복제하세요.</p>}
        <div className="field wide">
          <span>배치 방식: {theme.layout === 'free' ? '자유 배치 (PPT식)' : '고정 6칸'}</span>
          <a className="btn" href={`#design-${theme.id}`}>
            자유 배치 디자인 편집기 열기
          </a>
        </div>
        <Field label="테마 이름">
          <Text value={theme.name} onChange={(v) => setTheme((t) => (t.name = v))} />
        </Field>
        <Field label="본문 글꼴">
          <FontSelect value={theme.bodyFont} onChange={(v) => setTheme((t) => (t.bodyFont = v))} />
        </Field>
        <Field label="손글씨 글꼴 (비전·표어)">
          <FontSelect value={theme.handFont} onChange={(v) => setTheme((t) => (t.handFont = v))} />
        </Field>
        <Field label="표지 말씀 글꼴 (이미지 없을 때)">
          <FontSelect value={theme.brushFont} onChange={(v) => setTheme((t) => (t.brushFont = v))} />
        </Field>
      </div>

      <h3 className="sub-h">영역별 디자인</h3>
      <div className="seg" role="tablist">
        {SECTION_ORDER.map((s) => (
          <button key={s} role="tab" aria-selected={sec === s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>
            {SECTION_LABELS[s]}
          </button>
        ))}
      </div>

      <div className="form">
        {colors.map(([k, l]) => (
          <Field key={k} label={l}>
            <input type="color" value={st[k] as string} onChange={(e) => setSt({ [k]: e.target.value })} />
          </Field>
        ))}
        <Field label="제목 띠 글꼴">
          <FontSelect value={st.titleFont} onChange={(v) => setSt({ titleFont: v })} />
        </Field>
        <Field label={`제목 띠 글자 ${st.titleSize}pt`}>
          <input type="range" min={7} max={16} step={0.5} value={st.titleSize} onChange={(e) => setSt({ titleSize: +e.target.value })} />
        </Field>
        <Field label="테두리">
          <select value={st.frame} onChange={(e) => setSt({ frame: e.target.value as Frame })}>
            {FRAMES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="배경 이미지" wide>
          <div className="imgrow">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setSt({ bgImage: await readImage(f) });
                e.target.value = '';
              }}
            />
            {st.bgImage && (
              <button type="button" onClick={() => setSt({ bgImage: '' })}>
                이미지 빼기
              </button>
            )}
          </div>
        </Field>
        {st.bgImage && (
          <Field label={`이미지 진하기 ${Math.round(st.bgImageOpacity * 100)}%`} wide>
            <input type="range" min={5} max={100} value={Math.round(st.bgImageOpacity * 100)} onChange={(e) => setSt({ bgImageOpacity: +e.target.value / 100 })} />
          </Field>
        )}
      </div>
    </div>
  );
}
