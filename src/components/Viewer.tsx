import { useDb, latestPublished, formatDate, byDateDesc } from '../store';
import { fontStack } from '../theme';
import { sectionVars } from './Sheets';
import type { CSSProperties } from 'react';

const Lines = ({ text }: { text: string }) => (
  <>
    {text.split('\n').filter(Boolean).map((l, i) => (
      <p key={i}>{l}</p>
    ))}
  </>
);

/** 교인용 모바일 화면. date가 없으면 가장 최근 발행본 */
export function Viewer({ date }: { date?: string }) {
  const db = useDb();
  const { settings } = db;
  const b = date
    ? db.bulletins.find((x) => x.date === date && x.status === 'published')
    : latestPublished(db);
  const past = db.bulletins.filter((x) => x.status === 'published' && x.id !== b?.id).sort(byDateDesc).slice(0, 6);

  if (!b) {
    return (
      <div className="viewer empty">
        <h1>{settings.churchName}</h1>
        <p>{date ? `${formatDate(date)} 주보가 없습니다.` : '아직 발행된 주보가 없습니다.'}</p>
        <a href="#">최신 주보로</a>
      </div>
    );
  }
  const theme = db.themes.find((t) => t.id === b.themeId) ?? db.themes[0];
  const sec = (s: Parameters<typeof sectionVars>[1]) => sectionVars(theme, s);

  return (
    <div className="viewer" style={{ fontFamily: fontStack(theme.bodyFont), '--vaccent': theme.sections.worship.accent } as CSSProperties}>
      <header className="v-cover" style={sec('cover')}>
        {theme.sections.cover.bgImage && (
          <div className="panel-bg" style={{ backgroundImage: `url(${theme.sections.cover.bgImage})`, opacity: theme.sections.cover.bgImageOpacity }} />
        )}
        <div className="v-cover-in">
          <span className="en">{settings.churchNameEn}</span>
          <h1 className="ptitle">{settings.churchName}</h1>
          <p className="date">
            {formatDate(b.date)} · {b.title}
          </p>
          <blockquote>
            <p>{b.coverVerse}</p>
            <cite>{b.coverVerseRef}</cite>
          </blockquote>
        </div>
      </header>

      <nav className="v-nav">
        <a href="#v-sermon" onClick={jump}>말씀</a>
        <a href="#v-worship" onClick={jump}>예배 순서</a>
        <a href="#v-news" onClick={jump}>소식</a>
        <a href="#v-servants" onClick={jump}>섬기는 이</a>
      </nav>

      <main>
        <section id="v-sermon" className="v-sec" style={sec('sermon')}>
          <h2 className="ptitle">말씀</h2>
          <p className="sermon-title">{b.sermon.title}</p>
          <p className="sub">
            {b.sermon.scripture} · {b.sermon.preacher}
          </p>
          <blockquote className="scripture">{b.sermon.text}</blockquote>
          <div className="summary">
            <Lines text={b.sermon.summary} />
          </div>
        </section>

        <section id="v-worship" className="v-sec" style={sec('worship')}>
          <h2 className="ptitle">예배 순서</h2>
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
        </section>

        <section id="v-news" className="v-sec" style={sec('news')}>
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
        </section>

        <section id="v-servants" className="v-sec" style={sec('servants')}>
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
        </section>

        <section className="v-sec" style={sec('info')}>
          <h2 className="ptitle">예배 안내</h2>
          <div className="times">
            <Lines text={settings.worshipTimes} />
          </div>
          <p className="sub">
            {settings.address} · {settings.phone}
          </p>
        </section>

        {past.length > 0 && (
          <section className="v-sec v-past">
            <h2>지난 주보</h2>
            <ul>
              {past.map((p) => (
                <li key={p.id}>
                  <a href={`#b-${p.date}`}>
                    {formatDate(p.date)} · {p.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <footer className="v-foot">
        <span>{settings.churchName}</span>
        <a href="#admin">관리자</a>
      </footer>
    </div>
  );
}

function jump(e: React.MouseEvent<HTMLAnchorElement>) {
  // 해시 라우팅과 섞이지 않게 앵커 이동은 스크롤로만 처리
  e.preventDefault();
  const id = e.currentTarget.getAttribute('href')!.slice(1);
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}
