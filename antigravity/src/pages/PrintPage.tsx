import { useEffect, useMemo, useRef, useState } from 'react';
import { ElementNode } from '../components/ElementNode';
import { UiIcon } from '../icons';
import { isRenderableImage } from '../idb';
import { buildShareUrl, type AppRoute } from '../router';
import { composeBulletinData, formatKoreanDate, PX_MM, SHEET_H, SHEET_W, sortBulletinsDesc } from '../store';
import type { BulletinStatus, StudioDoc } from '../types';
import { collectDocUnresolvedVars } from '../vars';

interface PrintPageProps {
  slug?: string;
  doc: StudioDoc;
  onPatchDoc: (patch: Partial<StudioDoc>) => void;
  onSetBulletinStatus: (bulletinId: string, status: BulletinStatus) => void;
  onSelectBulletin: (bulletinId: string) => void;
  onPrintNow: (overridePages?: StudioDoc['pages'], offset?: { x: number; y: number }) => void;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string) => void;
}

export function PrintPage({
  slug,
  doc,
  onPatchDoc,
  onSetBulletinStatus,
  onSelectBulletin,
  onPrintNow,
  onNavigate,
  onNotify,
}: PrintPageProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.48);
  const [preferCurrentDesign, setPreferCurrentDesign] = useState(false);

  const sorted = useMemo(() => sortBulletinsDesc(doc.bulletins), [doc.bulletins]);
  const targetBulletin = useMemo(() => {
    if (slug) {
      const found = doc.bulletins.find((b) => b.slug === slug);
      if (found) return found;
    }
    return doc.bulletins.find((b) => b.id === doc.activeBulletinId) ?? sorted[0];
  }, [slug, doc.bulletins, doc.activeBulletinId, sorted]);

  // Reset toggle whenever user switches to another week
  useEffect(() => {
    setPreferCurrentDesign(false);
  }, [targetBulletin?.id]);

  // Sync active bulletin so window.print() renders the exact requested slug
  useEffect(() => {
    if (targetBulletin && targetBulletin.id !== doc.activeBulletinId) {
      onSelectBulletin(targetBulletin.id);
    }
  }, [targetBulletin, doc.activeBulletinId, onSelectBulletin]);

  const historicalDesign = useMemo(() => {
    const id = targetBulletin?.designId;
    if (!id || id === 'active') return null;
    return doc.designSnapshots?.[id] ?? null;
  }, [targetBulletin?.designId, doc.designSnapshots]);

  const usingHistorical = Boolean(historicalDesign && !preferCurrentDesign);
  const renderPages = usingHistorical && historicalDesign ? historicalDesign.pages : doc.pages;
  const renderOffsetX = usingHistorical && historicalDesign ? historicalDesign.backOffsetX : doc.backOffsetX;
  const renderOffsetY = usingHistorical && historicalDesign ? historicalDesign.backOffsetY : doc.backOffsetY;

  const targetData = useMemo(
    () => composeBulletinData(doc.church, targetBulletin),
    [doc.church, targetBulletin],
  );
  const unresolvedVars = useMemo(
    () => collectDocUnresolvedVars(renderPages, targetData),
    [renderPages, targetData],
  );

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const calc = () => {
      if (el.clientWidth < 60) return;
      const stacked = el.clientWidth < 860;
      const availW = stacked ? el.clientWidth - 28 : (el.clientWidth - 48) / Math.min(2, renderPages.length);
      const availH = stacked ? Math.max(240, el.clientHeight * 0.7) : Math.max(280, el.clientHeight - 56);
      setScale(Math.max(0.18, Math.min(0.8, availW / (SHEET_W * PX_MM), availH / (SHEET_H * PX_MM))));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [renderPages.length]);

  const wPx = SHEET_W * PX_MM * scale;
  const hPx = SHEET_H * PX_MM * scale;
  const isPublished = targetBulletin.status === 'published';
  const viewerUrl = buildShareUrl(targetBulletin.slug);

  const copyViewerLink = async () => {
    try {
      await navigator.clipboard.writeText(viewerUrl);
      onNotify(`교인 뷰어 링크 복사됨: /view/${targetBulletin.slug}`);
    } catch {
      onNotify(viewerUrl);
    }
  };

  return (
    <div className="print-page">
      <div className="pp-toolbar">
        <div className="pp-left">
          <select
            className="wk-issue-select"
            value={targetBulletin.slug}
            onChange={(e) => onNavigate({ page: 'print', slug: e.target.value })}
            aria-label="인쇄할 주보 선택"
          >
            {sorted.map((b) => (
              <option key={b.id} value={b.slug}>
                {formatKoreanDate(b.date)} ({b.issue}) · {b.status === 'published' ? '공개됨' : '임시저장'}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`pp-status-btn${isPublished ? ' published' : ''}`}
            onClick={() => {
              const next: BulletinStatus = isPublished ? 'draft' : 'published';
              onSetBulletinStatus(targetBulletin.id, next);
              onNotify(
                next === 'published'
                  ? `/view/${targetBulletin.slug} 주보를 교인에게 공개(발행)하고 현재 시즌 디자인을 스냅샷 보관했습니다.`
                  : '주보를 임시저장(비공개)으로 전환했습니다.',
              );
            }}
          >
            {isPublished ? '● 교인 공개 중 (비공개 전환)' : '○ 임시저장 (발행하기)'}
          </button>

          <button
            type="button"
            className="tb-btn"
            onClick={() => onNavigate({ page: 'viewer', slug: targetBulletin.slug })}
          >
            <UiIcon.Phone />
            <span>뷰어 열기 (/view/{targetBulletin.slug})</span>
          </button>
          <button type="button" className="tb-btn" onClick={copyViewerLink}>
            공유 링크 복사
          </button>
        </div>

        <div className="pp-right">
          <label className="proof-num">
            뒷면 X(mm)
            <input
              type="number"
              step={0.5}
              value={doc.backOffsetX}
              onChange={(e) => onPatchDoc({ backOffsetX: parseFloat(e.target.value) || 0 })}
            />
          </label>
          <label className="proof-num">
            뒷면 Y(mm)
            <input
              type="number"
              step={0.5}
              value={doc.backOffsetY}
              onChange={(e) => onPatchDoc({ backOffsetY: parseFloat(e.target.value) || 0 })}
            />
          </label>
          <button
            type="button"
            className="tb-btn primary"
            onClick={() =>
              onPrintNow(
                usingHistorical ? renderPages : undefined,
                usingHistorical ? { x: renderOffsetX, y: renderOffsetY } : undefined,
              )
            }
          >
            <UiIcon.Print />
            <span>A4 양면 인쇄</span>
          </button>
        </div>
      </div>

      {historicalDesign && (
        <div className="pp-snapshot-bar">
          <span>
            {usingHistorical
              ? `발행 당시 보관된 시즌 디자인(${historicalDesign.name})으로 표시 중입니다.`
              : '현재 활성 디자인으로 미리보기 중입니다.'}
          </span>
          <button
            type="button"
            className="btn-sm"
            onClick={() => setPreferCurrentDesign((v) => !v)}
          >
            {usingHistorical ? '현재 디자인으로 보기' : '발행 당시 디자인으로 보기'}
          </button>
        </div>
      )}

      {unresolvedVars.length > 0 && (
        <div className="pp-warn-bar">
          <strong>인쇄 전 확인:</strong> 치환되지 않은 변수가 남아 있습니다 —{' '}
          {unresolvedVars.map((v) => `{{${v}}}`).join(', ')}. 데이터 관리에서 변수를 등록하거나 오타를 수정해 주세요.
        </div>
      )}

      <div className="pp-guide-bar">
        프린터 설정 권장: <strong>A4 · 가로 · 배율 100%(실제 크기) · 여백 없음 · 짧은 쪽 양면 넘기기</strong>
      </div>

      <div className="proof-body pp-body" ref={wrapRef}>
        {renderPages.map((p, idx) => (
          <div key={p.id} className="proof-sheet-col">
            <div className="proof-sheet-title">
              {idx + 1}면 · {p.name} <span>({p.subtitle})</span>
            </div>
            <div className="proof-sheet-frame" style={{ width: wPx, height: hPx }}>
              <div
                className="proof-sheet-real"
                style={{
                  background: p.bg,
                  transform: `scale(${scale})`,
                  transformOrigin: '0 0',
                }}
              >
                {isRenderableImage(p.bgImage) && (
                  <div
                    className="sheet-bg-img"
                    style={{ backgroundImage: `url(${p.bgImage})`, opacity: p.bgImageOpacity ?? 0.25 }}
                  />
                )}
                <div
                  className="sheet-elements"
                  style={
                    idx === 1 && (renderOffsetX || renderOffsetY)
                      ? { transform: `translate(${renderOffsetX}mm, ${renderOffsetY}mm)` }
                      : undefined
                  }
                >
                  {p.elements.map((el) => (
                    <ElementNode key={el.id} el={el} data={targetData} interactive={false} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
