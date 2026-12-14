import { useEffect, useRef, useState } from 'react';
import { FONTS, SHEET_H, SHEET_W, Sheet, themeVars } from './render';
import { currentBulletin, currentDesign, fmtDateLong, useProject } from './store';

const PX = 96 / 25.4;

/** 교인용 모바일 주보: 표지는 인쇄 디자인을 그대로 잘라 쓰고, 본문은 휴대폰에서 읽기 좋게 다시 짠다 */
export function Viewer({ embedded = false }: { embedded?: boolean }) {
  const p = useProject();
  const b = currentBulletin(p);
  const d = currentDesign(p);
  const t = d.theme;
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const x0 = d.folds[1];
  const coverW = SHEET_W - x0 - 0.5;
  const s = w / (coverW * PX);
  const sermonShown = { v: false };

  const nav: [string, string][] = [
    ['order', '예배'],
    ['news', '소식'],
    ['essay', '에세이'],
    ['serve', '섬김'],
    ['info', '안내'],
  ];

  return (
    <div className={`viewer ${embedded ? 'embedded' : ''}`} style={{ ...themeVars(t), fontFamily: FONTS[t.body].css }} ref={ref}>
      <div className="v-cover" style={{ height: SHEET_H * PX * s }}>
        <div style={{ transform: `scale(${s}) translateX(-${x0 + 0.5}mm)`, transformOrigin: '0 0' }}>
          <Sheet design={d} side="outside" b={b} c={p.church} />
        </div>
      </div>
      <nav className="v-nav">
        {nav.map(([id, l]) => (
          <a key={id} href={`#v-${id}`} onClick={(e) => {
            e.preventDefault();
            ref.current?.querySelector(`#v-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}>{l}</a>
        ))}
      </nav>

      <div className="v-body">
        <p className="v-date">{fmtDateLong(b.date)} · {b.season}</p>

        <section id="v-order">
          <h2>예배 순서</h2>
          {b.services.map((sv) => (
            <div key={sv.id} className="v-svc">
              <h3>{sv.name}</h3>
              {sv.rows.map((r) => {
                const here = !sermonShown.v && /설교/.test(r.label);
                if (here) sermonShown.v = true;
                return (
                  <div key={r.id}>
                    <div className="v-row">
                      <span>{r.label}</span>
                      <span>{r.note && <small>{r.note} · </small>}{r.value}</span>
                    </div>
                    {here && (
                      <div className="v-sermon">
                        <small>{b.sermon.series}</small>
                        <strong style={{ fontFamily: FONTS[t.head].css }}>{b.sermon.title}</strong>
                        <span>{b.sermon.scripture} · {b.sermon.preacher}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>

        <section id="v-news">
          <h2>교회 소식</h2>
          <ol className="v-news">
            {b.news.map((n) => (
              <li key={n.id}>
                <b>{n.title}</b>
                {n.body && <p>{n.body}</p>}
              </li>
            ))}
          </ol>
        </section>

        {(b.essay.title || b.essay.body) && (
          <section id="v-essay">
            <h2>말씀 에세이</h2>
            {b.essay.title && <h3 className="v-essay-title" style={{ fontFamily: FONTS[t.head].css }}>{b.essay.title}</h3>}
            {b.essay.body.split(/\n\s*\n/).filter(Boolean).map((para, i) => <p key={i} className="v-essay">{para}</p>)}
          </section>
        )}

        <section id="v-serve">
          <h2>다음 주 섬김</h2>
          <div className="v-cards">
            {b.serve.map((r) => (
              <div key={r.id}><small>{r.a}</small><b>{r.b}</b></div>
            ))}
          </div>
          <h3 className="v-sub">청소 안내</h3>
          {b.cleaning.map((r) => (
            <div key={r.id} className="v-row"><span>{r.a}</span><b>{r.b}</b></div>
          ))}
        </section>

        <section id="v-info">
          <h2>예배 안내</h2>
          {p.church.times.map((r) => (
            <div key={r.id} className="v-row three"><span>{r.a}</span><b>{r.b}</b><span>{r.c}</span></div>
          ))}
          <div className="v-church">
            <b>{p.church.name}</b>
            {p.church.staff.map((s2) => <div key={s2.id}>{s2.a} {s2.b}</div>)}
            <div>{p.church.address}</div>
            <div className="v-links">
              {p.church.links.map((l) => <a key={l.id} href={l.b} target="_blank" rel="noreferrer">{l.a}</a>)}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
