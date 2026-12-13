import { useState } from 'react';
import { useDb, update, createNext, formatDate, byDateDesc, viewerBaseUrl } from '../store';
import { Qr } from './Qr';

export function AdminHome() {
  const db = useDb();
  const list = [...db.bulletins].sort(byDateDesc);
  const url = viewerBaseUrl(db);
  const [armed, setArmed] = useState('');
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* 복사 불가 환경 */
    }
  };

  return (
    <div className="admin">
      <AdminBar />
      <div className="admin-grid">
        <section className="card">
          <div className="card-head">
            <h2>주보</h2>
            <button className="primary" onClick={() => (location.hash = `edit-${createNext()}`)}>
              다음 주 주보 만들기
            </button>
          </div>
          <p className="hint">가장 최근 주보를 복사해 날짜를 일주일 뒤로 바꾼 초안을 만듭니다.</p>
          <ul className="blist">
            {list.map((b) => (
              <li key={b.id}>
                <div>
                  <strong>{formatDate(b.date)}</strong>
                  <span>{b.sermon.title}</span>
                </div>
                <span className={`badge ${b.status}`}>{b.status === 'published' ? '발행됨' : '임시저장'}</span>
                <div className="actions">
                  <a className="btn" href={`#edit-${b.id}`}>편집</a>
                  <a className="btn" href={`#print-${b.id}`}>인쇄</a>
                  {b.status === 'published' && <a className="btn" href={`#b-${b.date}`}>교인 화면</a>}
                  <button
                    className={armed === b.id ? 'danger' : 'ghost'}
                    onClick={() => {
                      if (armed !== b.id) return setArmed(b.id);
                      update((d) => {
                        d.bulletins = d.bulletins.filter((x) => x.id !== b.id);
                      });
                      setArmed('');
                    }}
                    onBlur={() => setArmed('')}
                  >
                    {armed === b.id ? '정말 삭제' : '삭제'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card qrcard">
          <h2>교인용 QR</h2>
          <p className="hint">이 QR은 항상 가장 최근에 발행한 주보를 보여줍니다. 한 번 인쇄해서 계속 쓰면 됩니다.</p>
          <Qr url={url} size={180} />
          <code className="url">{url}</code>
          <button onClick={copy}>{copied ? '복사됨' : '주소 복사'}</button>
        </section>
      </div>
    </div>
  );
}

export function AdminBar({ children }: { children?: React.ReactNode }) {
  const db = useDb();
  return (
    <header className="abar no-print">
      <a href="#admin" className="brand">
        {db.settings.churchName} <span>주보 관리</span>
      </a>
      <div className="abar-r">
        {children}
        <a href="#design">디자인</a>
        <a href="#settings">설정</a>
        <a href="#">교인 화면</a>
      </div>
    </header>
  );
}
