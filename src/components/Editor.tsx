import { useEffect, useRef, useState } from 'react';
import type { Bulletin, SectionId, SectionStyle, Theme, Frame } from '../types';
import { useDb, update, uid, viewerBaseUrl, formatDate, getSaveError } from '../store';
import { FONTS, SECTION_LABELS, SECTION_ORDER } from '../theme';
import { AdminBar } from './Admin';
import { Sheets } from './Sheets';
import { Area, Field, ListEditor, Text, readImage } from './fields';

type Tab = 'basic' | 'worship' | 'sermon' | 'news' | 'servants' | 'design';
const TABS: [Tab, string][] = [
  ['basic', '기본'],
  ['worship', '예배 순서'],
  ['sermon', '말씀'],
  ['news', '소식'],
  ['servants', '섬기는 이'],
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
        <p className="pad">주보를 찾을 수 없습니다. <a href="#admin">목록으로</a></p>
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
          <span className="hint">{err || '입력하는 즉시 자동 저장됩니다'}</span>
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
              {dupDate && <p className="warn">같은 날짜의 주보가 이미 있습니다. 교인 화면에는 그중 하나만 보입니다.</p>}
              <Field label="주일 명칭">
                <Text value={b.title} onChange={(v) => set((x) => (x.title = v))} placeholder="예: 대림절 셋째 주일" />
              </Field>
              <Field label="표지 말씀" wide>
                <Area value={b.coverVerse} onChange={(v) => set((x) => (x.coverVerse = v))} />
              </Field>
              <Field label="표지 말씀 장절">
                <Text value={b.coverVerseRef} onChange={(v) => set((x) => (x.coverVerseRef = v))} />
              </Field>
            </div>
          )}

          {tab === 'worship' && (
            <ListEditor
              items={b.worship}
              onChange={(items) => set((x) => (x.worship = items))}
              make={() => ({ id: uid(), label: '', detail: '', person: '', standing: false })}
              addLabel="순서 추가"
              render={(w, p) => (
                <>
                  <input aria-label="순서" placeholder="순서" value={w.label} onChange={(e) => p({ label: e.target.value })} />
                  <input aria-label="내용" placeholder="내용" value={w.detail} onChange={(e) => p({ detail: e.target.value })} />
                  <input aria-label="담당" placeholder="담당" value={w.person} onChange={(e) => p({ person: e.target.value })} />
                  <label className="check">
                    <input type="checkbox" checked={w.standing} onChange={(e) => p({ standing: e.target.checked })} />
                    기립
                  </label>
                </>
              )}
            />
          )}

          {tab === 'sermon' && (
            <div className="form">
              <Field label="설교 제목">
                <Text value={b.sermon.title} onChange={(v) => set((x) => (x.sermon.title = v))} />
              </Field>
              <Field label="본문">
                <Text value={b.sermon.scripture} onChange={(v) => set((x) => (x.sermon.scripture = v))} />
              </Field>
              <Field label="설교자">
                <Text value={b.sermon.preacher} onChange={(v) => set((x) => (x.sermon.preacher = v))} />
              </Field>
              <Field label="본문 말씀" wide>
                <Area rows={5} value={b.sermon.text} onChange={(v) => set((x) => (x.sermon.text = v))} />
              </Field>
              <Field label="말씀 노트 (한 줄에 하나)" wide>
                <Area rows={4} value={b.sermon.summary} onChange={(v) => set((x) => (x.sermon.summary = v))} />
              </Field>
            </div>
          )}

          {tab === 'news' && (
            <>
              <ListEditor
                items={b.news}
                onChange={(items) => set((x) => (x.news = items))}
                make={() => ({ id: uid(), title: '', body: '' })}
                addLabel="소식 추가"
                render={(n, p) => (
                  <div className="stackf">
                    <input aria-label="제목" placeholder="제목" value={n.title} onChange={(e) => p({ title: e.target.value })} />
                    <textarea aria-label="내용" placeholder="내용" rows={2} value={n.body} onChange={(e) => p({ body: e.target.value })} />
                  </div>
                )}
              />
              <div className="form">
                <Field label="기도 제목 (한 줄에 하나)" wide>
                  <Area rows={3} value={b.prayer} onChange={(v) => set((x) => (x.prayer = v))} />
                </Field>
              </div>
            </>
          )}

          {tab === 'servants' && (
            <ListEditor
              items={b.servants}
              onChange={(items) => set((x) => (x.servants = items))}
              make={() => ({ id: uid(), role: '', thisWeek: '', nextWeek: '' })}
              addLabel="역할 추가"
              render={(s, p) => (
                <>
                  <input aria-label="역할" placeholder="역할" value={s.role} onChange={(e) => p({ role: e.target.value })} />
                  <input aria-label="이번 주" placeholder="이번 주" value={s.thisWeek} onChange={(e) => p({ thisWeek: e.target.value })} />
                  <input aria-label="다음 주" placeholder="다음 주" value={s.nextWeek} onChange={(e) => p({ nextWeek: e.target.value })} />
                </>
              )}
            />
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
  ['double', '이중선'],
  ['rounded', '둥근 상자'],
];

function DesignPanel({
  b,
  theme,
  themes,
  setB,
}: {
  b: Bulletin;
  theme: Theme;
  themes: Theme[];
  setB: (fn: (x: Bulletin) => void) => void;
}) {
  const [sec, setSec] = useState<SectionId>('cover');
  const st = theme.sections[sec];
  const users = useDb().bulletins.filter((x) => x.themeId === theme.id).length;

  const setTheme = (fn: (t: Theme) => void) =>
    update((d) => {
      fn(d.themes.find((t) => t.id === theme.id)!);
    });
  const setSt = (patch: Partial<SectionStyle>) => setTheme((t) => Object.assign(t.sections[sec], patch));

  const duplicate = () => {
    const id = uid();
    update((d) => {
      d.themes.push({ ...structuredClone(theme), id, name: `${theme.name} 복사본` });
      d.bulletins.find((x) => x.id === b.id)!.themeId = id;
    });
  };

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
        {users > 1 && (
          <p className="warn wide">
            이 테마는 주보 {users}개가 함께 씁니다. 여기서 바꾸면 모두 바뀝니다. 이번 주만 바꾸려면 먼저 복제하세요.
          </p>
        )}
        <Field label="테마 이름">
          <Text value={theme.name} onChange={(v) => setTheme((t) => (t.name = v))} />
        </Field>
        <Field label="본문 글꼴">
          <select value={theme.bodyFont} onChange={(e) => setTheme((t) => (t.bodyFont = e.target.value))}>
            {FONTS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Field>
      </div>

      <h3 className="design-h">영역별 디자인</h3>
      <div className="seg" role="tablist">
        {SECTION_ORDER.map((s) => (
          <button key={s} role="tab" aria-selected={sec === s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>
            {SECTION_LABELS[s]}
          </button>
        ))}
      </div>

      <div className="form">
        <Field label="배경색">
          <input type="color" value={st.bg} onChange={(e) => setSt({ bg: e.target.value })} />
        </Field>
        <Field label="글자색">
          <input type="color" value={st.fg} onChange={(e) => setSt({ fg: e.target.value })} />
        </Field>
        <Field label="강조색">
          <input type="color" value={st.accent} onChange={(e) => setSt({ accent: e.target.value })} />
        </Field>
        <Field label="제목 글꼴">
          <select value={st.titleFont} onChange={(e) => setSt({ titleFont: e.target.value })}>
            {FONTS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Field>
        <Field label={`제목 크기 ${st.titleSize}pt`}>
          <input type="range" min={10} max={40} value={st.titleSize} onChange={(e) => setSt({ titleSize: +e.target.value })} />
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
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(st.bgImageOpacity * 100)}
              onChange={(e) => setSt({ bgImageOpacity: +e.target.value / 100 })}
            />
          </Field>
        )}
      </div>
    </div>
  );
}
