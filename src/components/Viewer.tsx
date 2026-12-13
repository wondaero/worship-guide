import { useDb, latestPublished, formatDate, byDateDesc, issueOf } from '../store';
import { Announce, Guide, Message, Order, Panel, Vision, sectionVars, themeVars } from './Blocks';

const NAV: [string, string][] = [
  ['v-order', '예배 순서'],
  ['v-message', '말씀'],
  ['v-announce', '교회소식'],
  ['v-guide', '섬김·안내'],
  ['v-vision', '비전'],
];

/** 교인용 모바일 화면. date가 없으면 가장 최근 발행본 */
export function Viewer({ date }: { date?: string }) {
  const db = useDb();
  const s = db.settings;
  const b = date ? db.bulletins.find((x) => x.date === date && x.status === 'published') : latestPublished(db);
  const past = db.bulletins.filter((x) => x.status === 'published' && x.id !== b?.id).sort(byDateDesc).slice(0, 8);

  if (!b) {
    return (
      <div className="viewer empty">
        <h1>{s.churchName}</h1>
        <p>{date ? `${formatDate(date)} 주보가 없습니다.` : '아직 발행된 주보가 없습니다.'}</p>
        <a href="#">최신 주보로</a>
      </div>
    );
  }
  const theme = db.themes.find((t) => t.id === b.themeId) ?? db.themes[0];
  const links = s.links.filter((l) => l.url);

  return (
    <div className="viewer" style={themeVars(theme)}>
      <header className="v-cover" style={sectionVars(theme, 'cover')}>
        <p className="v-meta">
          <span className="tag">{issueOf(b)}</span>
          <span>{formatDate(b.date)}</span>
        </p>
        <h1>{s.churchName}</h1>
        <p className="hand v-year">{s.yearTitle}</p>
        <p className="v-lead">{s.yearLead}</p>
        {s.coverImage ? (
          <img className="v-verse-img" src={s.coverImage} alt={s.coverVerse} />
        ) : (
          <p className="brush v-verse">{s.coverVerse}</p>
        )}
        <p className="v-ref">{s.coverVerseRef}</p>
      </header>

      <nav className="v-nav">
        {NAV.map(([id, label]) => (
          <a key={id} href={`#${id}`} onClick={jump}>
            {label}
          </a>
        ))}
      </nav>

      <main>
        <div id="v-order">
          <Panel sec="order" theme={theme}>
            <Order b={b} s={s} />
          </Panel>
        </div>
        {b.message.body.trim() && (
          <div id="v-message">
            <Panel sec="message" theme={theme}>
              <Message b={b} s={s} />
            </Panel>
          </div>
        )}
        <div id="v-announce">
          <Panel sec="announce" theme={theme}>
            <Announce b={b} s={s} />
          </Panel>
        </div>
        <div id="v-guide">
          <Panel sec="guide" theme={theme}>
            <Guide b={b} s={s} />
          </Panel>
        </div>
        <div id="v-vision">
          <Panel sec="vision" theme={theme}>
            <Vision s={s} />
          </Panel>
        </div>

        <section className="v-info" style={sectionVars(theme, 'cover')}>
          <p className="cname">
            <small>{s.denomination}</small> <b>{s.churchName}</b>
          </p>
          {s.staff.map((p) => (
            <p key={p.id}>
              {p.role} {p.name} · {p.phone}
            </p>
          ))}
          <p>{s.address}</p>
          {links.length > 0 && (
            <div className="v-links">
              {links.map((l) => (
                <a key={l.id} className="btn" href={l.url} target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              ))}
            </div>
          )}
        </section>

        {past.length > 0 && (
          <section className="v-past">
            <h2>지난 주보</h2>
            <ul>
              {past.map((p) => (
                <li key={p.id}>
                  <a href={`#b-${p.date}`}>
                    {formatDate(p.date)} · {p.sermon.title}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <footer className="v-foot">
        <span>{s.churchName}</span>
        <a href="#admin">관리자</a>
      </footer>
    </div>
  );
}

function jump(e: React.MouseEvent<HTMLAnchorElement>) {
  e.preventDefault();
  const id = e.currentTarget.getAttribute('href')!.slice(1);
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}
