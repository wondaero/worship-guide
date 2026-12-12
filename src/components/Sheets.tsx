import type { CSSProperties, ReactNode } from 'react';
import type { Bulletin, SectionId, Settings, Theme } from '../types';
import { fontStack } from '../theme';
import { formatDate } from '../store';
import { Qr } from './Qr';

interface Props {
  b: Bulletin;
  theme: Theme;
  settings: Settings;
  qrUrl: string;
}

export function sectionVars(theme: Theme, s: SectionId): CSSProperties {
  const st = theme.sections[s];
  return {
    background: st.bg,
    color: st.fg,
    '--accent': st.accent,
    '--tfont': fontStack(st.titleFont),
    '--tsize': `${st.titleSize}pt`,
  } as CSSProperties;
}

function Panel({ w, s, theme, children }: { w: number; s: SectionId; theme: Theme; children: ReactNode }) {
  const st = theme.sections[s];
  return (
    <section className={`panel p-${s} frame-${st.frame}`} style={{ width: `${w}mm`, ...sectionVars(theme, s) }}>
      {st.bgImage && <div className="panel-bg" style={{ backgroundImage: `url(${st.bgImage})`, opacity: st.bgImageOpacity }} />}
      <div className="panel-body">{children}</div>
    </section>
  );
}

const Lines = ({ text }: { text: string }) => (
  <>
    {text.split('\n').filter(Boolean).map((l, i) => (
      <p key={i}>{l}</p>
    ))}
  </>
);

/** A4 가로 3단 접지: 바깥면 1장 + 안쪽면 1장 */
export function Sheets({ b, theme, settings, qrUrl }: Props) {
  const p = settings.print;
  const outer = p.outer;
  const inner = [...outer].reverse() as [number, number, number];
  const sheetStyle = { fontFamily: fontStack(theme.bodyFont) };
  const guides = p.guides ? ' guides' : '';

  return (
    <div className="sheets">
      <div className={`sheet${guides}`} style={sheetStyle}>
        <div className="sheet-row">
          <Panel w={outer[0]} s="news" theme={theme}>
            <h2 className="ptitle">교회 소식</h2>
            <ol className="news">
              {b.news.map((n) => (
                <li key={n.id}>
                  <strong>{n.title}</strong>
                  <span>{n.body}</span>
                </li>
              ))}
            </ol>
            {b.prayer.trim() && (
              <div className="prayer">
                <h3>함께 기도해요</h3>
                <Lines text={b.prayer} />
              </div>
            )}
          </Panel>
          <Panel w={outer[1]} s="info" theme={theme}>
            <h2 className="ptitle">{settings.churchName}</h2>
            <dl className="info">
              <dt>담임목사</dt>
              <dd>{settings.pastor}</dd>
              <dt>주소</dt>
              <dd>{settings.address}</dd>
              <dt>전화</dt>
              <dd>{settings.phone}</dd>
            </dl>
            <div className="times">
              <h3>예배 안내</h3>
              <Lines text={settings.worshipTimes} />
            </div>
            <div className="qrbox">
              <Qr url={qrUrl} size={86} />
              <span>휴대폰으로 주보 보기</span>
            </div>
          </Panel>
          <Panel w={outer[2]} s="cover" theme={theme}>
            <div className="cover">
              <div className="cover-top">
                <span className="en">{settings.churchNameEn}</span>
                <h1 className="ptitle">{settings.churchName}</h1>
              </div>
              <div className="cover-mid">
                <p className="date">{formatDate(b.date)}</p>
                <p className="day">{b.title}</p>
              </div>
              <blockquote>
                <p>{b.coverVerse}</p>
                <cite>{b.coverVerseRef}</cite>
              </blockquote>
              <p className="motto">
                {settings.motto}
                {settings.mottoVerse && <small> · {settings.mottoVerse}</small>}
              </p>
            </div>
          </Panel>
        </div>
      </div>

      <div className={`sheet${guides}`} style={sheetStyle}>
        <div className="sheet-row" style={{ transform: `translate(${p.offsetX}mm, ${p.offsetY}mm)` }}>
          <Panel w={inner[0]} s="worship" theme={theme}>
            <h2 className="ptitle">예배 순서</h2>
            <p className="sub">{b.title} · 인도 담임목사</p>
            <ul className="order">
              {b.worship.map((w) => (
                <li key={w.id}>
                  <span className="l">
                    {w.standing && <i>*</i>}
                    {w.label}
                  </span>
                  <span className="d">{w.detail}</span>
                  <span className="r">{w.person}</span>
                </li>
              ))}
            </ul>
            <p className="note">* 표시는 일어서서 함께합니다</p>
          </Panel>
          <Panel w={inner[1]} s="sermon" theme={theme}>
            <h2 className="ptitle">말씀</h2>
            <p className="sermon-title">{b.sermon.title}</p>
            <p className="sub">
              {b.sermon.scripture} · {b.sermon.preacher}
            </p>
            <blockquote className="scripture">{b.sermon.text}</blockquote>
            <div className="summary">
              <h3>말씀 노트</h3>
              <Lines text={b.sermon.summary} />
              <div className="memo" />
            </div>
          </Panel>
          <Panel w={inner[2]} s="servants" theme={theme}>
            <h2 className="ptitle">섬기는 이</h2>
            <table className="servants">
              <thead>
                <tr>
                  <th />
                  <th>이번 주</th>
                  <th>다음 주</th>
                </tr>
              </thead>
              <tbody>
                {b.servants.map((s) => (
                  <tr key={s.id}>
                    <th>{s.role}</th>
                    <td>{s.thisWeek}</td>
                    <td>{s.nextWeek}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      </div>
    </div>
  );
}
