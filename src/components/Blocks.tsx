/**
 * 주보 내용 블록. 인쇄(시트)와 교인 화면이 같이 쓴다.
 * 크기는 em 단위 → 인쇄는 pt 기준, 교인 화면은 px 기준으로 커진다.
 */
import type { CSSProperties, ReactNode } from 'react';
import type { Bulletin, HeadingKey, SectionId, Settings, Theme } from '../types';
import { fontStack } from '../theme';
import { dotDate, issueOf } from '../store';
import { Qr } from './Qr';

export function sectionVars(theme: Theme, s: SectionId): CSSProperties {
  const st = theme.sections[s];
  return {
    background: st.bg,
    color: st.fg,
    '--accent': st.accent,
    '--accent2': st.accent2,
    '--soft': st.soft,
    '--tfont': fontStack(st.titleFont),
    '--tsize': `${st.titleSize}pt`,
  } as CSSProperties;
}

export function themeVars(theme: Theme): CSSProperties {
  return {
    fontFamily: fontStack(theme.bodyFont),
    '--hand': fontStack(theme.handFont),
    '--brush': fontStack(theme.brushFont),
  } as CSSProperties;
}

export function Pill({ s, k, alt }: { s: Settings; k: HeadingKey; alt?: boolean }) {
  const h = s.headings[k];
  return (
    <h2 className={`pill${alt ? ' alt' : ''}`}>
      {h.ko} <span>{h.en}</span>
    </h2>
  );
}

export const Lines = ({ text, cls }: { text: string; cls?: string }) => (
  <>
    {text.split('\n').filter((l) => l.trim()).map((l, i) => (
      <p key={i} className={cls}>
        {l}
      </p>
    ))}
  </>
);

/* ---------- 접는 면: 예배 안내 / 다음주 섬김 / 청소 ---------- */
export function TimesTable({ s }: { s: Settings }) {
  return (
    <table className="times">
      <tbody>
        {s.worshipTimes.map((w) => (
          <tr key={w.id}>
            <th>{w.name}</th>
            {w.time ? (
              <>
                <td className="t">{w.time}</td>
                <td>{w.place}</td>
              </>
            ) : (
              <td colSpan={2}>{w.place}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ServeGrid({ b }: { b: Bulletin }) {
  return (
    <div className="serve">
      {b.serveNext.map((p) => (
        <div key={p.id}>
          <span className="tag">{p.a}</span>
          <strong>{p.b}</strong>
        </div>
      ))}
    </div>
  );
}

export function CleanTable({ b }: { b: Bulletin }) {
  return (
    <table className="clean">
      <thead>
        <tr>
          <th>구분</th>
          <th>담당</th>
        </tr>
      </thead>
      <tbody>
        {b.cleaning.map((p) => (
          <tr key={p.id}>
            <td>{p.a}</td>
            <td>{p.b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Guide({ b, s }: { b: Bulletin; s: Settings }) {
  return (
    <>
      <Pill s={s} k="worship" />
      <TimesTable s={s} />
      <Pill s={s} k="notice" />
      <ServeGrid b={b} />
      <Pill s={s} k="service" />
      <CleanTable b={b} />
    </>
  );
}

/* ---------- 뒷표지: 교회소식 ---------- */
function NewsBody({ body, numbered }: { body: string; numbered: boolean }) {
  const lines = body.split('\n').filter((l) => l.trim());
  if (!numbered) return <Lines text={body} />;
  const items: { main: string; subs: string[] }[] = [];
  for (const l of lines) {
    if (l.trim().startsWith('-') && items.length) items[items.length - 1].subs.push(l.trim());
    else items.push({ main: l, subs: [] });
  }
  return (
    <ol className="nlist">
      {items.map((it, i) => (
        <li key={i}>
          {it.main}
          {it.subs.map((sub, j) => (
            <span key={j} className="subl">
              {sub}
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}

export function Announce({ b, s }: { b: Bulletin; s: Settings }) {
  return (
    <>
      <Pill s={s} k="announce" />
      <NewsList b={b} s={s} />
    </>
  );
}

export function NewsList({ b, s }: { b: Bulletin; s: Settings }) {
  return (
    <>
      <div className="news">
        {b.news.map((g, i) => (
          <section key={g.id}>
            <h3>
              <span className="num">{i + 1}</span>
              {g.title}
            </h3>
            {g.kind === 'accounts' ? (
              <table className="accts">
                <tbody>
                  {s.accounts.map((a) => (
                    <tr key={a.id}>
                      <th>
                        {a.purpose}({a.bank})
                      </th>
                      <td>{a.number}</td>
                      <td>{a.holder}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <NewsBody body={g.body} numbered={g.numbered} />
            )}
          </section>
        ))}
      </div>
    </>
  );
}

/* ---------- 앞표지 ---------- */
export function Cover({ b, s, qrBase }: { b: Bulletin; s: Settings; qrBase: string }) {
  return (
    <div className="cover">
      <div className="cover-top">
        <span className="tag">{issueOf(b)}</span>
        <span className="tag">{dotDate(b.date)}</span>
      </div>
      <div className="year">
        <p className="year-t">{s.yearTitle}</p>
        <p className="year-l">{s.yearLead}</p>
      </div>
      <div className="verse">
        {s.coverImage ? <img src={s.coverImage} alt={s.coverVerse} /> : <p className="brush">{s.coverVerse}</p>}
        <p className="ref">{s.coverVerseRef}</p>
      </div>
      <ChurchInfo s={s} />
      <QrRow s={s} qrBase={qrBase} />
    </div>
  );
}

export function ChurchInfo({ s }: { s: Settings }) {
  return (
    <div className="church">
      <p className="cname">
        <small>{s.denomination}</small>
        <b>{s.churchName}</b>
      </p>
      <StaffList s={s} />
      <p className="addr">{s.address}</p>
      <p className="addr">{s.website}</p>
      <p className="addr">{s.fax}</p>
    </div>
  );
}

export function QrRow({ s, qrBase }: { s: Settings; qrBase: string }) {
  return (
    <div className="qrs">
      {s.links.map((l) => (
        <div key={l.id}>
          <Qr url={l.url || qrBase} size={64} />
          <span className="tag">{l.label}</span>
        </div>
      ))}
    </div>
  );
}

export function StaffList({ s }: { s: Settings }) {
  return (
    <>
      {s.staff.map((p) => (
        <p key={p.id} className="staff">
          <span className="tag">{p.role}</span> <b>{p.name}</b> {p.phone}
        </p>
      ))}
    </>
  );
}

/* ---------- 안쪽 왼쪽: 교회비전 ---------- */
export function Vision({ s }: { s: Settings }) {
  return (
    <>
      <Pill s={s} k="vision" />
      <VisionBox s={s} />
      <Goals s={s} />
    </>
  );
}

export function VisionBox({ s }: { s: Settings }) {
  return (
    <div className="vbox">
      <p className="hand vhead">{s.vision.heading}</p>
      <p>{s.vision.intro}</p>
    </div>
  );
}

export function Goals({ s }: { s: Settings }) {
  const goals = s.vision.goals.split(/\n\s*\n/).filter((g) => g.trim());
  return (
    <>
      <ol className="goals">
        {goals.map((g, i) => {
          const [first, ...rest] = g.trim().split('\n');
          return (
            <li key={i} className={i % 2 ? 'alt' : ''}>
              <span className="gnum">{i + 1}</span>
              <div>
                <p>{first}</p>
                {rest.map((r, j) => (
                  <p key={j} className="hand">
                    {r}
                  </p>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/* ---------- 안쪽 가운데: 예배 순서 ---------- */
export function Order({ b, s }: { b: Bulletin; s: Settings }) {
  return (
    <>
      <Pill s={s} k="order" />
      {s.orderMotto && <p className="hand motto">{s.orderMotto}</p>}
      <Services b={b} />
    </>
  );
}

export function Services({ b }: { b: Bulletin }) {
  return (
    <>
      {b.services.map((sv, i) => (
        <section key={sv.id} className="service">
          <h3 className={`subpill${i % 2 ? '' : ' alt'}`}>{sv.name}</h3>
          <ul className="order">
            {sv.rows.map((r) =>
              r.kind === 'sermon' ? (
                <li key={r.id} className="sermon">
                  <p className="series">{b.sermon.series}</p>
                  <p className="stitle">{b.sermon.title}</p>
                  <p className="sref">본문: {b.sermon.scripture}</p>
                </li>
              ) : (
                <li key={r.id}>
                  <span className="l">{[...r.label.replace(/\s/g, '')].map((c, k) => <span key={k}>{c}</span>)}</span>
                  <span className="dots" />
                  <span className="r">
                    {r.person}
                    {r.note && <small>{r.note}</small>}
                  </span>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
    </>
  );
}

/* ---------- 안쪽 오른쪽: 말씀 에세이 ---------- */
export function Message({ b, s }: { b: Bulletin; s: Settings }) {
  return (
    <>
      <Pill s={s} k="message" />
      {b.message.title && <p className="mtitle">{b.message.title}</p>}
      <Essay b={b} />
    </>
  );
}

export function Essay({ b }: { b: Bulletin }) {
  return (
    <div className="essay">
      <Lines text={b.message.body} />
    </div>
  );
}

export function Panel({ w, sec, theme, children }: { w?: number; sec: SectionId; theme: Theme; children: ReactNode }) {
  const st = theme.sections[sec];
  return (
    <section className={`panel p-${sec} frame-${st.frame}`} style={{ ...(w ? { width: `${w}mm` } : {}), ...sectionVars(theme, sec) }}>
      {st.bgImage && <div className="panel-bg" style={{ backgroundImage: `url(${st.bgImage})`, opacity: st.bgImageOpacity }} />}
      <div className="panel-body">{children}</div>
    </section>
  );
}
