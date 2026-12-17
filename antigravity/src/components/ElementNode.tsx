import { memo, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { ChurchIcon } from '../icons';
import { isRenderableImage } from '../idb';
import { clearFitCache, computeAutoFit, ensureFontLoaded } from '../perf';
import { fontCss, type BulletinData, type FitStatus, type StudioEl } from '../types';
import { buildVarMap, resolveVars } from '../vars';
import { DataBlockView, QrCodeImg } from './DataRenderer';

const VALIGN: Record<StudioEl['valign'], string> = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
};

interface Props {
  el: StudioEl;
  data: BulletinData;
  isEditing?: boolean;
  onCommitText?: (id: string, text: string) => void;
  onStopEdit?: () => void;
  onFitChange?: (id: string, status: FitStatus) => void;
  interactive?: boolean;
}

export const ElementNode = memo(function ElementNode({
  el,
  data,
  isEditing = false,
  onCommitText,
  onStopEdit,
  onFitChange,
  interactive = true,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (el.font) ensureFontLoaded(el.font);
  }, [el.font]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [isEditing]);

  const rawText = el.type === 'text' && el.dataField ? data[el.dataField] : el.text;
  const varMap = useMemo(() => buildVarMap(data), [data]);
  const displayText = useMemo(() => (el.type === 'text' ? resolveVars(rawText, varMap) : ''), [el.type, rawText, varMap]);
  const varsSig = useMemo(() => JSON.stringify(data.vars ?? {}), [data.vars]);
  const tableSig = useMemo(
    () => (el.type === 'table' ? JSON.stringify(el.tableData ?? null) : ''),
    [el.type, el.tableData],
  );
  const minScale = el.minScale ?? 0.66;

  // O(log N) binary-search auto-fit + document.fonts.ready + ResizeObserver (skipped mid-drag)
  useLayoutEffect(() => {
    if (el.type !== 'text' && el.type !== 'data' && el.type !== 'table') return;
    if (isEditing) return;
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;

    let alive = true;
    const contentSig =
      el.type === 'text'
        ? displayText
        : el.type === 'table'
          ? `${tableSig}|${varsSig}`
          : [
              el.dataKind,
              data.date,
              data.issue,
              data.sermon.title,
              data.sermon.scripture,
              data.news.map((n) => `${n.title.length}:${n.body.length}:${n.numbered ? 1 : 0}`).join(','),
              data.services.map((s) => `${s.name}:${s.rows.length}`).join(','),
              data.message.title.length,
              data.message.body.length,
              data.worshipTimes.length,
              data.serveNext.length,
              data.cleaning.length,
              data.accounts.length,
              data.vision.goals.length,
              varsSig,
            ].join('|');

    const measureNow = (bypassCache = false) => {
      if (!alive || !boxRef.current || !innerRef.current) return;
      const b = boxRef.current;
      const inn = innerRef.current;
      const cacheKey = bypassCache
        ? undefined
        : `${el.type}|${el.w}|${el.h}|${b.clientWidth}|${b.clientHeight}|${el.fontSize}|${el.font}|${el.lineHeight}|${el.letterSpacing}|${el.padX}|${el.padY}|${el.autoFit ? 1 : 0}|${minScale}|${contentSig}`;
      const status = computeAutoFit(b, inn, el.fontSize, el.autoFit, minScale, cacheKey);
      onFitChange?.(el.id, status);
    };

    measureNow(false);

    // Re-measure once web fonts finish loading (prevents wrong initial overflow verdict)
    document.fonts?.ready.then(() => {
      if (!alive) return;
      clearFitCache();
      measureNow(true);
    });

    // Re-measure when box dimensions actually change (skipping active drag/resize)
    let lastW = box.clientWidth;
    let lastH = box.clientHeight;
    const ro = new ResizeObserver(() => {
      if (!alive || document.body.dataset.interacting === '1') return;
      const b = boxRef.current;
      if (!b) return;
      if (b.clientWidth !== lastW || b.clientHeight !== lastH) {
        lastW = b.clientWidth;
        lastH = b.clientHeight;
        measureNow(true);
      }
    });
    ro.observe(box);

    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [
    el.id,
    el.type,
    el.w,
    el.h,
    el.fontSize,
    el.font,
    el.lineHeight,
    el.letterSpacing,
    el.padX,
    el.padY,
    displayText,
    varsSig,
    tableSig,
    el.dataKind,
    el.autoFit,
    minScale,
    data,
    isEditing,
    onFitChange,
  ]);

  if (el.hidden) return null;

  const wrapperStyle: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: `${el.w}mm`,
    height: `${el.h}mm`,
    transform: el.rot
      ? `translate3d(${el.x}mm, ${el.y}mm, 0) rotate(${el.rot}deg)`
      : `translate3d(${el.x}mm, ${el.y}mm, 0)`,
    transformOrigin: 'center center',
    opacity: el.opacity,
    pointerEvents: interactive ? 'auto' : 'none',
    contain: isEditing ? undefined : 'layout style',
  };

  const borderCss =
    el.strokeWidth > 0 ? `${el.strokeWidth}mm ${el.strokeStyle || 'solid'} ${el.stroke}` : undefined;

  const boxVisual: CSSProperties = {
    background: el.fill === 'transparent' ? 'transparent' : el.fill,
    border: borderCss,
    borderRadius: el.type === 'ellipse' ? '50%' : el.radius ? `${el.radius}mm` : undefined,
    boxShadow: el.shadow ? '0 2mm 6mm rgba(15, 23, 42, 0.14)' : undefined,
  };

  let content: JSX.Element | null = null;

  switch (el.type) {
    case 'rect':
    case 'ellipse':
      content = <div className="st-shape" style={boxVisual} />;
      break;

    case 'line':
      content = (
        <div className="st-line-wrap">
          <div
            className="st-line"
            style={{
              borderTop: `${Math.max(0.2, el.strokeWidth || 0.4)}mm ${el.strokeStyle || 'solid'} ${el.stroke}`,
            }}
          />
        </div>
      );
      break;

    case 'icon':
      content = (
        <div className="st-icon-wrap" style={{ ...boxVisual, padding: `${el.padY}mm ${el.padX}mm` }}>
          <ChurchIcon id={el.iconId || 'cross-thin'} color={el.color} />
        </div>
      );
      break;

    case 'image':
      content = (
        <div className="st-img-wrap" style={boxVisual}>
          {isRenderableImage(el.src) ? (
            <img
              src={el.src}
              alt={el.name}
              draggable={false}
              decoding="async"
              style={{ objectFit: el.imageFit || 'cover' }}
            />
          ) : (
            <div className="st-img-empty">이미지</div>
          )}
        </div>
      );
      break;

    case 'qr': {
      const targetUrl = el.qrUrl?.trim() || data.publicUrl || 'https://example.org/bulletin';
      content = (
        <div className="st-qr-wrap" style={boxVisual}>
          <div className="st-qr-box">
            <QrCodeImg url={targetUrl} dark={el.color} />
          </div>
          {el.qrLabel && (
            <span
              className="st-qr-label"
              style={{
                background: el.accentColor || '#6f7548',
                fontSize: `${el.fontSize || 7}pt`,
              }}
            >
              {el.qrLabel}
            </span>
          )}
        </div>
      );
      break;
    }

    case 'text': {
      const textCss: CSSProperties = {
        fontFamily: fontCss(el.font),
        fontSize: `${el.fontSize}pt`,
        fontWeight: el.fontWeight,
        fontStyle: el.italic ? 'italic' : 'normal',
        textDecoration: el.underline ? 'underline' : 'none',
        color: el.color,
        textAlign: el.align,
        lineHeight: el.lineHeight,
        letterSpacing: `${el.letterSpacing}em`,
      };
      content = (
        <div
          ref={boxRef}
          className="st-text-box"
          style={{
            ...boxVisual,
            padding: `${el.padY}mm ${el.padX}mm`,
            justifyContent: VALIGN[el.valign],
          }}
        >
          {isEditing ? (
            <textarea
              ref={textareaRef}
              className="st-inline-editor"
              style={textCss}
              value={rawText}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onCommitText?.(el.id, e.target.value)}
              onBlur={() => onStopEdit?.()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onStopEdit?.();
                }
              }}
            />
          ) : (
            <div ref={innerRef} className="st-text-inner" style={textCss}>
              {displayText || ' '}
            </div>
          )}
        </div>
      );
      break;
    }

    case 'data':
      content = (
        <div
          ref={boxRef}
          className="st-data-box"
          style={{
            ...boxVisual,
            padding: `${el.padY}mm ${el.padX}mm`,
          }}
        >
          <div ref={innerRef} className="st-data-inner" style={{ fontSize: `${el.fontSize}pt` }}>
            <DataBlockView el={el} data={data} />
          </div>
        </div>
      );
      break;

    case 'table': {
      const td = el.tableData ?? {
        rows: [
          ['구분', '내용'],
          ['항목 1', ''],
        ],
        headerRow: true,
      };
      const rows = td.rows.length ? td.rows : [['']];
      const colCount = Math.max(1, ...rows.map((r) => r.length));
      const rawWidths =
        td.colWidths && td.colWidths.length === colCount
          ? td.colWidths
          : Array.from({ length: colCount }, () => Math.round(100 / colCount));
      const wSum = rawWidths.reduce((a, b) => a + Math.max(1, b), 0) || 100;
      const pctWidths = rawWidths.map((w) => `${(Math.max(1, w) / wSum) * 100}%`);
      const aligns = td.colAligns ?? [];
      const headerBg1 = el.accentColor || '#6f7548';
      const headerBg2 = el.accent2Color || '#a87d6f';
      const stripeBg = el.softColor || '#f6f3ec';
      const hasBorder = el.strokeWidth > 0 && Boolean(el.stroke) && el.stroke !== 'transparent';
      const cellBorder = hasBorder ? `${el.strokeWidth}mm ${el.strokeStyle || 'solid'} ${el.stroke}` : 'none';
      const headerCells = td.headerRow && rows.length > 0 ? rows[0] : null;
      const bodyRows = td.headerRow ? rows.slice(1) : rows;

      content = (
        <div
          ref={boxRef}
          className="st-table-box"
          style={{
            background: el.fill === 'transparent' ? 'transparent' : el.fill,
            borderRadius: el.radius ? `${el.radius}mm` : undefined,
            boxShadow: el.shadow ? '0 2mm 6mm rgba(15, 23, 42, 0.14)' : undefined,
            border: cellBorder,
            overflow: 'hidden',
          }}
        >
          <div
            ref={innerRef}
            className="st-table-inner"
            style={{
              fontFamily: fontCss(el.font),
              fontSize: `${el.fontSize}pt`,
              lineHeight: el.lineHeight || 1.38,
              color: el.color,
            }}
          >
            <table className="el-table">
              <colgroup>
                {pctWidths.map((w, ci) => (
                  <col key={ci} style={{ width: w }} />
                ))}
              </colgroup>
              {headerCells && (
                <thead>
                  <tr>
                    {Array.from({ length: colCount }).map((_, ci) => {
                      const bg = td.headerTwoTone && ci % 2 === 1 ? headerBg2 : headerBg1;
                      return (
                        <th
                          key={ci}
                          style={{
                            background: bg,
                            color: '#ffffff',
                            textAlign: aligns[ci] || 'center',
                            borderRight: ci < colCount - 1 ? cellBorder : 'none',
                            borderBottom: cellBorder,
                          }}
                        >
                          {resolveVars(headerCells[ci] ?? '', varMap) || '\u00a0'}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
              )}
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr
                    key={ri}
                    style={{
                      background: td.striped && ri % 2 === 1 ? stripeBg : 'transparent',
                    }}
                  >
                    {Array.from({ length: colCount }).map((_, ci) => (
                      <td
                        key={ci}
                        style={{
                          textAlign: aligns[ci] || 'left',
                          borderRight: ci < colCount - 1 ? cellBorder : 'none',
                          borderBottom: ri < bodyRows.length - 1 ? cellBorder : 'none',
                        }}
                      >
                        {resolveVars(row[ci] ?? '', varMap) || '\u00a0'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
      break;
    }

    case 'group':
      content = (
        <div className="st-group">
          {(el.children ?? []).map((child) => (
            <ElementNode
              key={child.id}
              el={child}
              data={data}
              interactive={false}
              onFitChange={onFitChange}
            />
          ))}
        </div>
      );
      break;
  }

  return (
    <div
      className={`st-el st-el-${el.type}${el.locked ? ' is-locked' : ''}`}
      style={wrapperStyle}
      data-el-id={interactive ? el.id : undefined}
    >
      {content}
    </div>
  );
});
