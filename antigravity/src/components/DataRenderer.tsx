import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { getCachedQr, loadQrDataUrl } from '../perf';
import { dotDate } from '../store';
import { fontCss, type BulletinData, type StudioEl } from '../types';
import { resolveBulletinDataVars } from '../vars';

export const QrCodeImg = memo(function QrCodeImg({
  url,
  dark = '#1f2329',
}: {
  url: string;
  sizePx?: number;
  dark?: string;
}) {
  const target = url.trim() || 'https://example.org/bulletin';
  const [src, setSrc] = useState(() => getCachedQr(target, dark) ?? '');

  useEffect(() => {
    const cached = getCachedQr(target, dark);
    if (cached) {
      setSrc(cached);
      return;
    }
    let alive = true;
    loadQrDataUrl(target, dark).then((res) => {
      if (alive) setSrc(res);
    });
    return () => {
      alive = false;
    };
  }, [target, dark]);

  if (!src) return <div className="qr-placeholder">QR</div>;
  return <img src={src} alt="QR" className="qr-img" draggable={false} decoding="async" />;
});

/** **단어** 구간만 손글씨 강조 폰트로 렌더링 (교회비전 1~6 핵심어 강조용) */
function renderEmphasizedText(text: string) {
  if (!text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <span key={idx} className="db-hand-em">
          {part.slice(2, -2)}
        </span>
      );
    }
    return part;
  });
}

function isAccountsSection(title: string, body: string): boolean {
  const trimmed = body.trim();
  if (/^\{\{\s*(통장안내|헌금계좌)\s*\}\}$/.test(trimmed)) return true;
  if (!trimmed && (title.includes('통장') || title.includes('계좌'))) return true;
  return false;
}

export const DataBlockView = memo(function DataBlockView({ el, data: rawData }: { el: StudioEl; data: BulletinData }) {
  const data = useMemo(() => resolveBulletinDataVars(rawData), [rawData]);
  const accent = el.accentColor || '#6f7548';
  const accent2 = el.accent2Color || '#a87d6f';
  const soft = el.softColor || '#f0ebe0';

  const vars = {
    '--db-accent': accent,
    '--db-accent2': accent2,
    '--db-soft': soft,
    fontFamily: fontCss(el.font),
    color: el.color,
    lineHeight: el.lineHeight,
  } as CSSProperties;

  switch (el.dataKind) {
    case 'cover-meta':
      return (
        <div className="db-cover-meta" style={vars}>
          <span className="db-badge">{data.issue || '2026-01'}</span>
          <span className="db-badge alt">{dotDate(data.date)}</span>
        </div>
      );

    case 'worship-times':
      return (
        <table className="db-times" style={vars}>
          <tbody>
            {data.worshipTimes.map((w) => {
              const hasTime = Boolean(w.time.trim());
              const hasPlace = Boolean(w.place.trim());
              return (
                <tr key={w.id}>
                  <th>{w.name}</th>
                  {hasTime && !hasPlace ? (
                    <td className="t span" colSpan={2}>
                      {w.time}
                    </td>
                  ) : !hasTime && hasPlace ? (
                    <td className="p span" colSpan={2}>
                      {w.place}
                    </td>
                  ) : (
                    <>
                      <td className="t">{w.time}</td>
                      <td className="p">{w.place}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      );

    case 'serve-next':
      return (
        <div className="db-serve" style={vars}>
          {data.serveNext.map((p) => (
            <div key={p.id} className="db-serve-card">
              <span className="db-pill-sm">{p.a}</span>
              <strong>{p.b}</strong>
            </div>
          ))}
        </div>
      );

    case 'cleaning':
      return (
        <table className="db-clean" style={vars}>
          <thead>
            <tr>
              <th>구분</th>
              <th>담당</th>
            </tr>
          </thead>
          <tbody>
            {data.cleaning.map((c) => (
              <tr key={c.id}>
                <td>{c.a}</td>
                <td>{c.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );

    case 'news':
      return (
        <div className="db-news" style={vars}>
          {data.news.map((g, idx) => {
            if (isAccountsSection(g.title, g.body)) {
              return (
                <section key={g.id} className="db-news-sec">
                  <h4>
                    <span className="db-num">{idx + 1}</span>
                    <span>{g.title}</span>
                  </h4>
                  <table className="db-accounts db-accounts-inline">
                    <tbody>
                      {data.accounts.map((a) => (
                        <tr key={a.id}>
                          <th>
                            {a.purpose}({a.bank})
                          </th>
                          <td className="num">{a.number}</td>
                          <td className="holder">{a.holder}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              );
            }
            const lines = g.body.split('\n').filter((l) => l.trim());
            const grouped: { main: string; subs: string[] }[] = [];
            if (g.numbered) {
              for (const line of lines) {
                if (line.trim().startsWith('-') && grouped.length) {
                  grouped[grouped.length - 1].subs.push(line.trim());
                } else {
                  grouped.push({ main: line, subs: [] });
                }
              }
            }
            return (
              <section key={g.id} className="db-news-sec">
                <h4>
                  <span className="db-num">{idx + 1}</span>
                  <span>{g.title}</span>
                </h4>
                {g.numbered ? (
                  <ol className="db-nlist">
                    {grouped.map((it, i) => (
                      <li key={i}>
                        {it.main}
                        {it.subs.map((sub, j) => (
                          <span key={j} className="db-subline">
                            {sub}
                          </span>
                        ))}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="db-ntext">
                    {lines.map((l, i) => (
                      <p key={i}>{l}</p>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      );

    case 'accounts':
      return (
        <table className="db-accounts" style={vars}>
          <tbody>
            {data.accounts.map((a) => (
              <tr key={a.id}>
                <th>
                  {a.purpose}({a.bank})
                </th>
                <td className="num">{a.number}</td>
                <td className="holder">{a.holder}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );

    case 'sermon-card':
      return (
        <div className="db-sermon-box" style={vars}>
          {data.sermon.series && <p className="db-series">{data.sermon.series}</p>}
          <p className="db-stitle">{data.sermon.title}</p>
          <p className="db-sref">
            본문: {data.sermon.scripture}
            {data.sermon.preacher ? ` · ${data.sermon.preacher}` : ''}
          </p>
        </div>
      );

    case 'services':
      return (
        <div className="db-services" style={vars}>
          {data.services.map((sv, idx) => (
            <section key={sv.id} className="db-service">
              <div className={`db-subpill${idx % 2 === 1 ? ' alt' : ''}`}>{sv.name}</div>
              <ul className="db-order">
                {sv.rows.map((r) =>
                  r.kind === 'sermon' ? (
                    <li key={r.id} className="db-sermon-inline">
                      {data.sermon.series && <p className="db-series">{data.sermon.series}</p>}
                      <p className="db-stitle">{data.sermon.title}</p>
                      <p className="db-sref">본문: {data.sermon.scripture}</p>
                    </li>
                  ) : (
                    <li key={r.id} className="db-order-row">
                      <span className="l">
                        {[...r.label.replace(/\s/g, '')].map((ch, k) => (
                          <span key={k}>{ch}</span>
                        ))}
                      </span>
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
        </div>
      );

    case 'vision':
      return (
        <div className="db-vision" style={vars}>
          <div className="db-vbox">
            <p className="db-vhead">{data.vision.heading}</p>
            <p className="db-vintro">{data.vision.intro}</p>
          </div>
          <ol className="db-goals">
            {data.vision.goals.map((g, i) => (
              <li key={i} className={i % 2 === 1 ? 'alt' : ''}>
                <span className="db-gnum">{i + 1}</span>
                <span>{renderEmphasizedText(g)}</span>
              </li>
            ))}
          </ol>
        </div>
      );

    case 'essay':
      return (
        <div className="db-essay" style={vars}>
          {data.message.title && <h4 className="db-mtitle">{data.message.title}</h4>}
          {data.message.body
            .split('\n')
            .filter((p) => p.trim())
            .map((p, i) => (
              <p key={i}>{p}</p>
            ))}
        </div>
      );

    case 'church-info':
      return (
        <div className="db-church" style={vars}>
          <div className="db-cname">
            <small>{data.denomination}</small>
            <strong>{data.churchName}</strong>
          </div>
          <div className="db-staff-list">
            {data.staff.map((st) => (
              <p key={st.id}>
                <span className="db-pill-sm alt">{st.role}</span> <b>{st.name}</b> {st.phone}
              </p>
            ))}
          </div>
          <p className="db-addr">{data.address}</p>
          <p className="db-addr">
            {data.website}
            {data.fax ? ` · ${data.fax}` : ''}
          </p>
        </div>
      );

    default:
      return null;
  }
});
