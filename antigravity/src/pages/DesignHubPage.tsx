import { useMemo } from 'react';
import { UiIcon } from '../icons';
import { SHEET_H, SHEET_W } from '../store';
import { TEMPLATES } from '../templates';
import type { SavedTemplate, StudioDoc, StudioPage } from '../types';

interface DesignHubPageProps {
  doc: StudioDoc;
  onOpenDesign: (designId: string) => void;
  onApplyDesign: (designId: string) => void;
  onDuplicateDesign: (designId: string) => void;
  onDeleteDesign: (designId: string) => void;
  onStartBlank: () => void;
  onStartFromTemplate: (templateId: string) => void;
}

function formatSavedTime(ts?: number): string {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
  } catch {
    return '';
  }
}

/** 초경량 A4 3단 SVG 축소 썸네일 (DOM autoFit 비용 0, 실제 요소 배치 반영) */
function MiniSheetPreview({ page, palette }: { page?: StudioPage; palette: string[] }) {
  const bg = page?.bg || '#fbfaf6';
  const primary = palette[0] || '#6f7548';
  const secondary = palette[1] || '#a87d6f';
  const soft = palette[2] || '#f0ebe0';
  const elements = page?.elements ?? [];

  return (
    <div className="dh-thumb" style={{ background: bg }}>
      <svg viewBox={`0 0 ${SHEET_W} ${SHEET_H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect x={0} y={0} width={SHEET_W} height={SHEET_H} fill={bg} />
        {/* 3-fold subtle guide lines */}
        <line x1={97} y1={0} x2={97} y2={SHEET_H} stroke="rgba(15,23,42,0.1)" strokeDasharray="3 3" strokeWidth={0.8} />
        <line x1={197} y1={0} x2={197} y2={SHEET_H} stroke="rgba(15,23,42,0.1)" strokeDasharray="3 3" strokeWidth={0.8} />
        {elements.slice(0, 60).map((el) => {
          if (el.hidden) return null;
          if (el.type === 'rect') {
            return (
              <rect
                key={el.id}
                x={el.x}
                y={el.y}
                width={Math.max(1, el.w)}
                height={Math.max(1, el.h)}
                rx={el.radius || 0}
                fill={el.fill && el.fill !== 'transparent' ? el.fill : 'none'}
                stroke={el.stroke && el.stroke !== 'transparent' ? el.stroke : 'none'}
                strokeWidth={el.strokeWidth || 0.6}
                opacity={el.opacity ?? 1}
              />
            );
          }
          if (el.type === 'ellipse') {
            return (
              <ellipse
                key={el.id}
                cx={el.x + el.w / 2}
                cy={el.y + el.h / 2}
                rx={el.w / 2}
                ry={el.h / 2}
                fill={el.fill && el.fill !== 'transparent' ? el.fill : primary}
                opacity={el.opacity ?? 1}
              />
            );
          }
          if (el.type === 'line') {
            return (
              <line
                key={el.id}
                x1={el.x}
                y1={el.y + el.h / 2}
                x2={el.x + el.w}
                y2={el.y + el.h / 2}
                stroke={el.stroke || primary}
                strokeWidth={Math.max(0.8, el.strokeWidth || 0.8)}
                opacity={el.opacity ?? 1}
              />
            );
          }
          if (el.type === 'data') {
            return (
              <g key={el.id} opacity={0.88}>
                <rect
                  x={el.x}
                  y={el.y}
                  width={Math.max(4, el.w)}
                  height={Math.max(4, el.h)}
                  rx={2}
                  fill={soft}
                  opacity={0.45}
                />
                <rect
                  x={el.x + 2}
                  y={el.y + 2}
                  width={Math.max(6, el.w * 0.55)}
                  height={3}
                  rx={1.5}
                  fill={el.accentColor || primary}
                />
                <rect
                  x={el.x + 2}
                  y={el.y + 7}
                  width={Math.max(6, el.w * 0.82)}
                  height={2}
                  rx={1}
                  fill="rgba(30,41,59,0.22)"
                />
                {el.h > 18 && (
                  <rect
                    x={el.x + 2}
                    y={el.y + 11.5}
                    width={Math.max(6, el.w * 0.68)}
                    height={2}
                    rx={1}
                    fill="rgba(30,41,59,0.16)"
                  />
                )}
              </g>
            );
          }
          if (el.type === 'text') {
            const barH = Math.min(Math.max(2.5, (el.fontSize || 9) * 0.42), el.h);
            return (
              <rect
                key={el.id}
                x={el.x + 1}
                y={el.y + Math.max(0, (el.h - barH) / 2)}
                width={Math.max(4, el.w - 2)}
                height={barH}
                rx={1}
                fill={el.color || secondary}
                opacity={0.72}
              />
            );
          }
          if (el.type === 'table') {
            return (
              <g key={el.id} opacity={0.9}>
                <rect
                  x={el.x}
                  y={el.y}
                  width={Math.max(4, el.w)}
                  height={Math.max(4, el.h)}
                  rx={1.5}
                  fill="#ffffff"
                  stroke={el.stroke || '#cbd5e1'}
                  strokeWidth={0.6}
                />
                <rect
                  x={el.x}
                  y={el.y}
                  width={Math.max(4, el.w)}
                  height={Math.min(5, el.h * 0.3)}
                  rx={1}
                  fill={el.accentColor || primary}
                />
                <line
                  x1={el.x}
                  y1={el.y + el.h * 0.62}
                  x2={el.x + el.w}
                  y2={el.y + el.h * 0.62}
                  stroke="#cbd5e1"
                  strokeWidth={0.5}
                />
              </g>
            );
          }
          if (el.type === 'image' || el.type === 'qr') {
            return (
              <rect
                key={el.id}
                x={el.x}
                y={el.y}
                width={Math.max(2, el.w)}
                height={Math.max(2, el.h)}
                rx={2}
                fill={el.type === 'qr' ? 'rgba(30,41,59,0.55)' : 'rgba(100,116,139,0.25)'}
              />
            );
          }
          return null;
        })}
        {elements.length === 0 && (
          <text
            x={SHEET_W / 2}
            y={SHEET_H / 2 + 4}
            textAnchor="middle"
            fontSize={12}
            fill="rgba(100,116,139,0.55)"
          >
            빈 도화지
          </text>
        )}
      </svg>
    </div>
  );
}

export function DesignHubPage({
  doc,
  onOpenDesign,
  onApplyDesign,
  onDuplicateDesign,
  onDeleteDesign,
  onStartBlank,
  onStartFromTemplate,
}: DesignHubPageProps) {
  const designs = useMemo<SavedTemplate[]>(() => {
    const list = [...(doc.customTemplates ?? [])];
    return list.sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
  }, [doc.customTemplates]);

  const scrollToTemplates = () => {
    document.getElementById('dh-templates')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="dh-page">
      <div className="dh-container">
        <header className="dh-head">
          <div>
            <h2>주보 디자인 관리</h2>
            <p>
              최근 내 디자인을 열어 수정(덮어쓰기 · 다른 이름으로 저장)하거나, 빈 도화지·기본 템플릿으로 새 시즌 디자인을
              만들 수 있습니다. 디자인을 수정·교체해도 <strong>이미 발행된 지난 주보는 당시 디자인 그대로</strong> 보존됩니다.
            </p>
          </div>
        </header>

        {/* Quick-Start Cards */}
        <section className="dh-start-grid" aria-label="새 디자인 시작하기">
          <button type="button" className="dh-start-card blank" onClick={onStartBlank}>
            <div className="dh-start-icon">+</div>
            <div className="dh-start-text">
              <strong>새로 추가 (빈 도화지)</strong>
              <span>아무 요소도 없는 A4 3단 2면 백지에서 자유롭게 시작합니다.</span>
            </div>
          </button>

          <button type="button" className="dh-start-card tpl" onClick={scrollToTemplates}>
            <div className="dh-start-icon">
              <UiIcon.Template />
            </div>
            <div className="dh-start-text">
              <strong>템플릿으로 시작</strong>
              <span>기본 템플릿 복사본으로 편집 후 내 디자인에 새로 저장합니다. (원본 유지)</span>
            </div>
          </button>
        </section>

        {/* Recent Saved User Designs */}
        <section className="dh-section" aria-label="최근 내 디자인">
          <div className="dh-sec-head">
            <div>
              <h3>최근 내 디자인 ({designs.length})</h3>
              <p>열어서 수정할 때 덮어쓰기 저장, 다른 이름으로 저장, 선택형 자동 저장을 모두 사용할 수 있습니다.</p>
            </div>
          </div>

          <div className="dh-grid">
            {designs.map((ct) => {
              const isActive = doc.templateId === ct.id;
              const elCount = ct.pages.reduce((acc, p) => acc + p.elements.length, 0);
              return (
                <article key={ct.id} className={`dh-card${isActive ? ' active' : ''}`}>
                  <div className="dh-card-preview" onClick={() => onOpenDesign(ct.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenDesign(ct.id); }}>
                    <MiniSheetPreview page={ct.pages[0]} palette={ct.palette} />
                    {isActive && <span className="dh-active-badge">● 현재 주보 적용 중</span>}
                  </div>
                  <div className="dh-card-body">
                    <div className="dh-card-title-row">
                      <strong>{ct.name}</strong>
                      <span className="tpl-tag">{ct.season}</span>
                    </div>
                    <div className="dh-card-meta">
                      <span>요소 {elCount}개</span>
                      <span>·</span>
                      <span>{formatSavedTime(ct.updatedAt ?? ct.createdAt)}</span>
                    </div>
                    <div className="tpl-swatches">
                      {ct.palette.slice(0, 5).map((c, idx) => (
                        <i key={idx} style={{ background: c }} />
                      ))}
                    </div>
                    <div className="dh-card-actions">
                      <button type="button" className="btn-sm primary-sm" onClick={() => onOpenDesign(ct.id)}>
                        편집
                      </button>
                      {!isActive && (
                        <button type="button" className="btn-sm" onClick={() => onApplyDesign(ct.id)}>
                          주보에 적용
                        </button>
                      )}
                      <button type="button" className="btn-sm" onClick={() => onDuplicateDesign(ct.id)}>
                        복제
                      </button>
                      {designs.length > 1 && (
                        <button
                          type="button"
                          className="btn-sm danger-ghost"
                          title={isActive ? '현재 주보에 적용 중인 디자인은 다른 디자인을 먼저 적용한 뒤 삭제할 수 있습니다' : '이 디자인 삭제'}
                          disabled={isActive}
                          onClick={() => onDeleteDesign(ct.id)}
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Built-in Read-Only Starter Templates */}
        <section id="dh-templates" className="dh-section" aria-label="템플릿으로 시작">
          <div className="dh-sec-head">
            <div>
              <h3>템플릿으로 시작 ({TEMPLATES.length})</h3>
              <p>
                기본 제공 템플릿은 <strong>원본이 수정되지 않으며</strong>, 편집 후 저장하면 위 <strong>내 디자인</strong> 목록에 새 항목으로 추가됩니다.
              </p>
            </div>
          </div>

          <div className="dh-grid">
            {TEMPLATES.map((tpl) => (
              <article key={tpl.id} className="dh-card dh-tpl-card">
                <div
                  className="dh-card-preview tpl-preview"
                  style={{ background: tpl.previewBg }}
                  onClick={() => onStartFromTemplate(tpl.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onStartFromTemplate(tpl.id);
                  }}
                >
                  <div className="tpl-mini-cols">
                    <div className="tpl-mini-col">
                      <span className="bar" style={{ background: tpl.palette[3] }} />
                      <span className="line" />
                      <span className="line short" />
                      <span className="box" style={{ background: tpl.palette[4] }} />
                    </div>
                    <div className="tpl-mini-col">
                      <span className="bar" style={{ background: tpl.palette[2] }} />
                      <span className="line" />
                      <span className="line" />
                      <span className="line short" />
                    </div>
                    <div className="tpl-mini-col cover" style={{ borderColor: tpl.palette[2] }}>
                      <span className="dot" style={{ background: tpl.palette[2] }} />
                      <span className="title-bar" style={{ background: tpl.palette[2] }} />
                      <span className="line short" />
                      <div className="qr-dots">
                        <i style={{ background: tpl.palette[1] }} />
                        <i style={{ background: tpl.palette[1] }} />
                      </div>
                    </div>
                  </div>
                  <span className="dh-readonly-badge">기본 템플릿 · 원본 유지</span>
                </div>
                <div className="dh-card-body">
                  <div className="dh-card-title-row">
                    <strong>{tpl.name}</strong>
                    <span className="tpl-tag">{tpl.tag}</span>
                  </div>
                  <p className="dh-card-desc">{tpl.description}</p>
                  <div className="tpl-swatches">
                    {tpl.palette.map((c, idx) => (
                      <i key={idx} style={{ background: c }} />
                    ))}
                  </div>
                  <div className="dh-card-actions">
                    <button type="button" className="btn-sm primary-sm" onClick={() => onStartFromTemplate(tpl.id)}>
                      이 템플릿으로 시작
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
