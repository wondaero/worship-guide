import { useEffect, useRef, useState } from 'react';
import { UiIcon } from '../icons';
import { isRenderableImage } from '../idb';
import { PX_MM, SHEET_H, SHEET_W } from '../store';
import type { StudioDoc } from '../types';
import { ElementNode } from './ElementNode';

interface PrintProofModalProps {
  doc: StudioDoc;
  onPatchDoc: (patch: Partial<StudioDoc>) => void;
  onPrintNow: () => void;
  onClose: () => void;
}

/** 안내선 없이 실제 A4 양면 인쇄물을 나란히 교정 확인하는 모달 */
export function PrintProofModal({ doc, onPatchDoc, onPrintNow, onClose }: PrintProofModalProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.45);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const calc = () => {
      if (el.clientWidth < 60) return;
      const stacked = el.clientWidth < 760;
      const availW = stacked ? el.clientWidth - 24 : (el.clientWidth - 28) / Math.min(2, doc.pages.length);
      const availH = stacked ? Math.max(240, el.clientHeight * 0.65) : el.clientHeight - 44;
      setScale(Math.max(0.18, Math.min(0.75, availW / (SHEET_W * PX_MM), availH / (SHEET_H * PX_MM))));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc.pages.length]);

  const wPx = SHEET_W * PX_MM * scale;
  const hPx = SHEET_H * PX_MM * scale;

  return (
    <div className="modal-backdrop center" onPointerDown={onClose}>
      <div className="proof-modal" onPointerDown={(e) => e.stopPropagation()}>
        <header className="proof-head">
          <div>
            <h2>양면 인쇄 교정 미리보기 (A4 가로)</h2>
            <p>접는 선과 안전선은 인쇄되지 않습니다 · 프린터 설정: A4 · 가로 · 배율 100% · 여백 없음 · 짧은 쪽 양면 넘기기</p>
          </div>
          <div className="proof-actions">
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
            <button type="button" className="tb-btn primary" onClick={onPrintNow}>
              <UiIcon.Print />
              <span>지금 인쇄</span>
            </button>
            <button type="button" className="cd-close" onClick={onClose} aria-label="닫기">
              ×
            </button>
          </div>
        </header>

        <div className="proof-body" ref={wrapRef}>
          {doc.pages.map((p, idx) => (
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
                      idx === 1 && (doc.backOffsetX || doc.backOffsetY)
                        ? { transform: `translate(${doc.backOffsetX}mm, ${doc.backOffsetY}mm)` }
                        : undefined
                    }
                  >
                    {p.elements.map((el) => (
                      <ElementNode key={el.id} el={el} data={doc.data} interactive={false} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
