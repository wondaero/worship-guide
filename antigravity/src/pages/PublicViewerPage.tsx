import { useEffect, useMemo, useState } from 'react';
import { buildShareUrl, type AppRoute } from '../router';
import { composeBulletinData, formatKoreanDate, loadDoc, sortBulletinsDesc } from '../store';
import {
  fetchPublicBulletinFromCloud,
  isSupabaseConfigured,
  type PublicBulletinFetchResult,
} from '../supabase';
import type { StudioDoc } from '../types';
import { resolveBulletinDataVars } from '../vars';

interface PublicViewerPageProps {
  slug?: string;
  localDoc?: StudioDoc;
  onNavigate: (route: AppRoute, replace?: boolean) => void;
}

function renderVisionEmphasis(text: string, accent: string) {
  if (!text.includes('**')) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} style={{ color: accent }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function normalizeTelHref(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, '');
  return digits ? `tel:${digits}` : '';
}

function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function PublicViewerPage({ slug, localDoc: propLocalDoc, onNavigate }: PublicViewerPageProps) {
  const [cloudResult, setCloudResult] = useState<PublicBulletinFetchResult | null>(null);
  const [fallbackDoc, setFallbackDoc] = useState<StudioDoc | null>(() =>
    propLocalDoc ?? (isSupabaseConfigured ? null : loadDoc()),
  );
  const [loadingCloud, setLoadingCloud] = useState(isSupabaseConfigured);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [toast, setToast] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2400);
  };

  // Lazy-load demo doc only in non-Supabase local preview mode when localStorage is empty
  useEffect(() => {
    if (isSupabaseConfigured || propLocalDoc || fallbackDoc) return;
    let alive = true;
    void import('../templates').then((m) => {
      if (alive) setFallbackDoc(m.createInitialDoc('olive-classic'));
    });
    return () => {
      alive = false;
    };
  }, [propLocalDoc, fallbackDoc]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoadingCloud(false);
      return;
    }
    let alive = true;
    setLoadingCloud(true);
    fetchPublicBulletinFromCloud(slug).then((res) => {
      if (!alive) return;
      setCloudResult(res);
      setLoadingCloud(false);
    });
    return () => {
      alive = false;
    };
  }, [slug, reloadNonce]);

  // Only fall back to localDoc when Supabase is NOT configured (local preview / static demo)
  const localDoc = propLocalDoc ?? fallbackDoc;
  const viewData = useMemo(() => {
    if (isSupabaseConfigured) {
      if (cloudResult?.status !== 'ok') return null;
      const payload = cloudResult.payload;
      const merged = composeBulletinData(payload.church, payload.bulletin);
      return {
        source: 'cloud' as const,
        bulletin: payload.bulletin,
        data: resolveBulletinDataVars(merged),
        history: payload.history,
        palette: payload.palette,
      };
    }
    if (!localDoc) return null;

    const sortedAll = sortBulletinsDesc(localDoc.bulletins);
    const published = sortedAll.filter((b) => b.status === 'published');
    const pool = published.length > 0 ? published : sortedAll;
    const found = slug ? sortedAll.find((b) => b.slug === slug) ?? pool[0] : pool[0];
    const merged = composeBulletinData(localDoc.church, found);
    return {
      source: 'local' as const,
      bulletin: found,
      data: resolveBulletinDataVars(merged),
      history: pool.map((b) => ({
        id: b.id,
        slug: b.slug,
        date: b.date,
        issue: b.issue,
        title: b.sermon.title || '주일예배 주보',
      })),
      palette: localDoc.palette,
    };
  }, [cloudResult, localDoc, slug]);

  // Keep URL canonicalized to /view/YYYYMMDD and sync page title
  useEffect(() => {
    if (!loadingCloud && !slug && viewData?.bulletin?.slug) {
      onNavigate({ page: 'viewer', slug: viewData.bulletin.slug }, true);
    }
    if (viewData?.data) {
      document.title = `${viewData.data.churchName} 주보 — ${formatKoreanDate(viewData.data.date)}`;
    }
  }, [loadingCloud, slug, viewData?.bulletin?.slug, viewData?.data, onNavigate]);

  if (loadingCloud || (!isSupabaseConfigured && !viewData)) {
    return (
      <div className="pv-shell" style={{ background: '#fbfaf6' }}>
        <div className="pv-loading">주보를 불러오는 중입니다…</div>
      </div>
    );
  }

  if (!viewData) {
    const isErr = cloudResult?.status === 'error';
    return (
      <div className="pv-shell" style={{ background: '#fbfaf6' }}>
        <main className="pv-card" style={{ marginTop: 48, textAlign: 'center', padding: '44px 24px' }}>
          <h1 className="pv-church-name" style={{ fontSize: 20, marginBottom: 10 }}>
            {isErr ? '주보를 불러오지 못했습니다' : '아직 공개된 주보가 없습니다'}
          </h1>
          <p style={{ color: '#6b655c', fontSize: 14, lineHeight: 1.6, marginBottom: 22 }}>
            {isErr
              ? '네트워크 상태를 확인한 뒤 다시 시도해 주세요.'
              : '관리자가 이번 주 주보를 발행하면 이 주소에서 바로 보실 수 있습니다.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {isErr && (
              <button
                type="button"
                className="pv-share-btn primary"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                다시 시도
              </button>
            )}
            <button
              type="button"
              className="pv-share-btn"
              onClick={() => onNavigate({ page: 'login' })}
            >
              관리자 로그인
            </button>
          </div>
        </main>
      </div>
    );
  }

  const { bulletin, data, history, palette } = viewData;
  const accent = palette[0] || '#6f7548';
  const accent2 = palette[1] || '#a87d6f';
  const bg = palette[4] || '#fbfaf6';

  const curIdx = history.findIndex((h) => h.slug === bulletin.slug);
  const newerItem = curIdx > 0 ? history[curIdx - 1] : null;
  const olderItem = curIdx >= 0 && curIdx < history.length - 1 ? history[curIdx + 1] : null;

  const shareUrl = buildShareUrl(bulletin.slug);

  const handleShare = async () => {
    const title = `${data.churchName} 주보 — ${formatKoreanDate(data.date)}`;
    const text = `${data.sermon.title} (${data.sermon.scripture})`;
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return;
      } catch {
        // user canceled or unsupported — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('주보 링크가 복사되었습니다. 카톡방에 붙여넣어 공유하세요.');
    } catch {
      notify(shareUrl);
    }
  };

  const copyLinkOnly = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify(`링크 복사됨: /view/${bulletin.slug}`);
    } catch {
      notify(shareUrl);
    }
  };

  const copyAccount = async (num: string, purpose: string) => {
    try {
      await navigator.clipboard.writeText(num);
      notify(`${purpose} 계좌번호(${num}) 복사됨`);
    } catch {
      notify(num);
    }
  };

  return (
    <div className="pv-shell" style={{ background: bg }}>
      {/* Top sticky viewer bar: history selector + Share */}
      <header className="pv-topbar">
        <div className="pv-topbar-inner">
          <div className="pv-history-nav">
            <button
              type="button"
              className="pv-nav-btn"
              disabled={!olderItem}
              onClick={() => olderItem && onNavigate({ page: 'viewer', slug: olderItem.slug })}
              title="이전 주보"
              aria-label="이전 주보"
            >
              ‹
            </button>
            <select
              className="pv-history-select"
              value={bulletin.slug}
              onChange={(e) => onNavigate({ page: 'viewer', slug: e.target.value })}
              aria-label="주보 날짜 선택"
            >
              {!history.some((h) => h.slug === bulletin.slug) && (
                <option value={bulletin.slug}>
                  {bulletin.date} ({bulletin.issue}) · 미리보기
                </option>
              )}
              {history.map((h) => (
                <option key={h.slug} value={h.slug}>
                  {h.date} ({h.issue})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="pv-nav-btn"
              disabled={!newerItem}
              onClick={() => newerItem && onNavigate({ page: 'viewer', slug: newerItem.slug })}
              title="다음 주보"
              aria-label="다음 주보"
            >
              ›
            </button>
          </div>

          <div className="pv-share-group">
            <button type="button" className="pv-share-btn primary" onClick={handleShare}>
              공유하기
            </button>
            <button type="button" className="pv-share-btn" onClick={copyLinkOnly} title="링크 복사">
              링크 복사
            </button>
          </div>
        </div>
      </header>

      <main className="pv-card">
        {bulletin.status === 'draft' && (
          <div className="pv-draft-pill">임시저장(미발행) 미리보기 · 발행 후 교인에게 공개됩니다</div>
        )}

        {/* Cover Hero */}
        <section className="pv-cover" style={{ borderBottomColor: accent }}>
          <div className="pv-meta">
            <span className="pv-chip" style={{ background: accent }}>
              {data.issue}
            </span>
            <span className="pv-chip" style={{ background: accent2 }}>
              {formatKoreanDate(data.date)}
            </span>
          </div>
          <p className="pv-year-title" style={{ color: accent }}>
            {data.yearTitle}
          </p>
          <p className="pv-year-lead">{data.yearLead}</p>
          <blockquote className="pv-verse">{data.coverVerse}</blockquote>
          <cite className="pv-verse-ref">{data.coverVerseRef}</cite>
          <h1 className="pv-church-name">{data.churchName}</h1>
          <p className="pv-denom">{data.denomination}</p>
        </section>

        {/* Sermon Highlight */}
        <section className="pv-section">
          <h2 style={{ color: accent }}>오늘의 말씀</h2>
          <div className="pv-sermon-card" style={{ borderColor: accent }}>
            {data.sermon.series && <span className="pv-sermon-series">{data.sermon.series}</span>}
            <strong>{data.sermon.title}</strong>
            <p>
              {data.sermon.scripture} · {data.sermon.preacher}
            </p>
          </div>
        </section>

        {/* Worship Order */}
        <section className="pv-section">
          <h2 style={{ color: accent }}>예배 순서</h2>
          {data.services.map((svc) => (
            <div key={svc.id} className="pv-svc-block">
              <h3 style={{ background: accent }}>{svc.name}</h3>
              <ul className="pv-order-list">
                {svc.rows.map((r) =>
                  r.kind === 'sermon' ? (
                    <li key={r.id} className="pv-order-sermon" style={{ borderColor: accent }}>
                      <b>{data.sermon.title}</b>
                      <span>
                        {data.sermon.scripture} · {data.sermon.preacher}
                      </span>
                    </li>
                  ) : (
                    <li key={r.id}>
                      <span className="pv-ord-label">{r.label}</span>
                      <span className="pv-ord-person">
                        {r.person}
                        {r.note ? <small> ({r.note})</small> : null}
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </section>

        {/* Church News */}
        <section className="pv-section">
          <h2 style={{ color: accent }}>교회 소식</h2>
          {data.news
            .filter((n) => !/^\{\{\s*(통장안내|헌금계좌)\s*\}\}$/.test(n.body.trim()))
            .map((n, idx) => (
              <div key={n.id} className="pv-news-block">
                <h4>
                  <span className="pv-num" style={{ background: accent2 }}>
                    {idx + 1}
                  </span>
                  {n.title}
                </h4>
                {n.body
                  .split('\n')
                  .filter((l) => l.trim())
                  .map((line, i) => (
                    <p key={i}>
                      {n.numbered && !line.trim().startsWith('-') ? `${i + 1}. ` : ''}
                      {line}
                    </p>
                  ))}
              </div>
            ))}
        </section>

        {/* Serve Next & Cleaning (with {{vars}} resolved from this bulletin's snapshot!) */}
        {(data.serveNext.length > 0 || data.cleaning.length > 0) && (
          <section className="pv-section">
            <h2 style={{ color: accent }}>섬김 · 청소 안내</h2>
            {data.serveNext.length > 0 && (
              <div className="pv-serve-grid">
                {data.serveNext.map((item) => (
                  <div key={item.id} className="pv-serve-card">
                    <span className="pv-serve-role" style={{ background: accent }}>
                      {item.a}
                    </span>
                    <strong style={{ whiteSpace: 'pre-line' }}>{item.b}</strong>
                  </div>
                ))}
              </div>
            )}
            {data.cleaning.length > 0 && (
              <table className="pv-table">
                <thead>
                  <tr>
                    <th style={{ background: accent }}>구분</th>
                    <th style={{ background: accent2 }}>담당</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cleaning.map((c) => (
                    <tr key={c.id}>
                      <td>{c.a}</td>
                      <td>
                        <strong>{c.b}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* Essay */}
        {(data.message.title || data.message.body) && (
          <section className="pv-section">
            <h2 style={{ color: accent }}>말씀 에세이</h2>
            {data.message.title && <h3 className="pv-essay-title">{data.message.title}</h3>}
            {data.message.body
              .split('\n\n')
              .filter(Boolean)
              .map((para, i) => (
                <p key={i} className="pv-essay-p">
                  {para}
                </p>
              ))}
          </section>
        )}

        {/* Worship Times */}
        {data.worshipTimes.length > 0 && (
          <section className="pv-section">
            <h2 style={{ color: accent }}>예배 시간 안내</h2>
            <table className="pv-times">
              <tbody>
                {data.worshipTimes.map((wt) => (
                  <tr key={wt.id}>
                    <th style={{ whiteSpace: 'pre-line' }}>{wt.name}</th>
                    {wt.time.trim() && !wt.place.trim() ? (
                      <td colSpan={2} style={{ textAlign: 'right' }}>
                        {wt.time}
                      </td>
                    ) : (
                      <>
                        <td style={{ color: accent }}>{wt.time}</td>
                        <td>{wt.place}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Offering Accounts (Tap to Copy) */}
        {data.accounts.length > 0 && (
          <section className="pv-section">
            <h2 style={{ color: accent }}>헌금 계좌 안내</h2>
            <div className="pv-accounts">
              {data.accounts.map((ac) => (
                <div key={ac.id} className="pv-acc-row">
                  <div>
                    <strong>
                      {ac.purpose} ({ac.bank})
                    </strong>
                    <span>
                      {ac.number} · {ac.holder}
                    </span>
                  </div>
                  <button type="button" className="pv-copy-mini" onClick={() => copyAccount(ac.number, ac.purpose)}>
                    복사
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Church Vision (Collapsible) */}
        {(data.vision?.intro || (data.vision?.goals?.length ?? 0) > 0) && (
          <section className="pv-section">
            <details className="pv-vision-details">
              <summary style={{ color: accent }}>교회 비전 보기</summary>
              <div className="pv-vision-body">
                {data.vision.heading && <strong className="pv-vision-head">{data.vision.heading}</strong>}
                {data.vision.intro && <p className="pv-vision-intro">{data.vision.intro}</p>}
                {data.vision.goals.length > 0 && (
                  <ol className="pv-vision-goals">
                    {data.vision.goals.map((g, idx) => (
                      <li key={idx}>
                        <span className="pv-num" style={{ background: idx % 2 === 1 ? accent2 : accent }}>
                          {idx + 1}
                        </span>
                        <span>{renderVisionEmphasis(g, accent)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </details>
          </section>
        )}

        {/* Staff Contacts (Tap to Call) */}
        {data.staff.length > 0 && (
          <section className="pv-section">
            <h2 style={{ color: accent }}>교역자 연락처</h2>
            <div className="pv-staff-list">
              {data.staff.map((st) => {
                const telHref = normalizeTelHref(st.phone);
                return (
                  <div key={st.id} className="pv-staff-row">
                    <div>
                      <span className="pv-staff-role" style={{ background: accent }}>
                        {st.role}
                      </span>
                      <strong>{st.name}</strong>
                      <span className="pv-staff-phone">{st.phone}</span>
                    </div>
                    {telHref && (
                      <a href={telHref} className="pv-copy-mini pv-call-btn">
                        전화
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Church Footer */}
        <footer className="pv-footer">
          <strong>{data.churchName}</strong>
          <p>{data.address}</p>
          <p>
            {data.website}
            {data.fax ? ` · ${data.fax}` : ''}
          </p>
          <div className="pv-footer-links">
            <button type="button" onClick={handleShare}>
              이 주보 공유하기
            </button>
            {normalizeHttpUrl(data.youtubeUrl) && (
              <a
                href={normalizeHttpUrl(data.youtubeUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="pv-footer-ext"
              >
                유튜브 채널
              </a>
            )}
            <button type="button" onClick={() => onNavigate({ page: 'admin' })}>
              관리자 스튜디오
            </button>
          </div>
        </footer>
      </main>

      {toast && <div className="studio-toast">{toast}</div>}
    </div>
  );
}
