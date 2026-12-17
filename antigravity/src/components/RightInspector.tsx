import { memo, useEffect, useMemo, useState } from 'react';
import { CHURCH_ICONS, ChurchIcon } from '../icons';
import { ensureFontLoaded, ensureFontsForList } from '../perf';
import { readAndResizeImage } from '../store';
import { uploadDataUrlToCloudStorage } from '../supabase';
import {
  DATA_KIND_LABELS,
  FONT_CATEGORY_LABELS,
  KOREAN_FONTS,
  fontCss,
  type DataKind,
  type FontCategory,
  type PageFormat,
  type StrokeStyle,
  type StudioDoc,
  type StudioEl,
  type StudioPage,
  type TableData,
} from '../types';
import { buildVarMap, findUnresolvedVars, resolveVars } from '../vars';

interface RightInspectorProps {
  doc: StudioDoc;
  page: StudioPage;
  selectedEls: StudioEl[];
  onPatchEl: (patch: Partial<StudioEl>, coalesceKey?: string) => void;
  onPatchPage: (patch: Partial<StudioPage>) => void;
  onPatchDoc: (patch: Partial<StudioDoc>) => void;
  onAlign: (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void;
  onDistribute: (axis: 'x' | 'y') => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onOrder: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onOpenContentDrawer: () => void;
}

const FONT_CATS: Array<'all' | FontCategory> = ['all', 'sans', 'serif', 'hand', 'display'];

function FontPicker({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<'all' | FontCategory>('all');
  const [query, setQuery] = useState('');

  const current = useMemo(
    () => KOREAN_FONTS.find((f) => f.name === value) ?? KOREAN_FONTS[0],
    [value],
  );

  const visibleFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KOREAN_FONTS.filter((f) => {
      if (cat !== 'all' && f.kind !== cat) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.desc.toLowerCase().includes(q)
      );
    });
  }, [cat, query]);

  // Lazily load ONLY the currently visible preview fonts when the picker is open
  useEffect(() => {
    if (!open) return;
    ensureFontsForList(visibleFonts.map((f) => f.name));
  }, [open, visibleFonts]);

  return (
    <div className="prop-block font-picker">
      <div className="fp-label-row">
        <span className="prop-label">글꼴 ({KOREAN_FONTS.length}종)</span>
        <span className="fp-cat-mini">{FONT_CATEGORY_LABELS[current.kind]}</span>
      </div>
      <button
        type="button"
        className={`fp-trigger${open ? ' open' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="fp-trigger-name" style={{ fontFamily: fontCss(current.name) }}>
          {current.label}
        </span>
        <span className="fp-trigger-arrow">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="fp-panel" role="listbox" aria-label="한글 글꼴 선택">
          <div className="fp-cats" role="tablist" aria-label="글꼴 분류">
            {FONT_CATS.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={cat === c}
                className={`fp-cat-btn${cat === c ? ' active' : ''}`}
                onClick={() => setCat(c)}
              >
                {FONT_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          <input
            type="search"
            className="fp-search"
            placeholder="글꼴 이름·용도 검색 (예: 붓글씨, 명조, 수련회)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="fp-list">
            {visibleFonts.length === 0 ? (
              <div className="fp-empty">검색 결과가 없습니다.</div>
            ) : (
              visibleFonts.map((f) => {
                const selected = f.name === value;
                return (
                  <button
                    key={f.name}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`fp-item${selected ? ' active' : ''}`}
                    onClick={() => {
                      ensureFontLoaded(f.name);
                      onChange(f.name);
                      setOpen(false);
                    }}
                  >
                    <div className="fp-item-top">
                      <strong className="fp-item-sample" style={{ fontFamily: fontCss(f.name) }}>
                        {f.label} · 주일예배 주보
                      </strong>
                      {selected && <span className="fp-check">✓</span>}
                    </div>
                    <span className="fp-item-desc">
                      {FONT_CATEGORY_LABELS[f.kind]} · {f.desc}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TableEditorPanel({
  el,
  doc,
  onPatchEl,
}: {
  el: StudioEl;
  doc: StudioDoc;
  onPatchEl: (patch: Partial<StudioEl>, coalesceKey?: string) => void;
}) {
  const td: TableData = el.tableData ?? {
    rows: [
      ['구분', '내용', '담당'],
      ['항목 1', '', ''],
    ],
    headerRow: true,
    headerTwoTone: false,
    striped: true,
  };
  const rows = td.rows.length ? td.rows : [['']];
  const colCount = Math.max(1, ...rows.map((r) => r.length));
  const colWidths =
    td.colWidths && td.colWidths.length === colCount
      ? td.colWidths
      : Array.from({ length: colCount }, () => Math.round(100 / colCount));
  const colAligns: Array<'left' | 'center' | 'right'> = Array.from(
    { length: colCount },
    (_, i) => td.colAligns?.[i] ?? (i === 0 ? 'center' : 'left'),
  );

  const [focusedCell, setFocusedCell] = useState<{ r: number; c: number }>({
    r: td.headerRow && rows.length > 1 ? 1 : 0,
    c: 0,
  });

  const patchTable = (next: Partial<TableData>, coalesceKey = '') => {
    onPatchEl({ tableData: { ...td, rows, colWidths, colAligns, ...next } }, coalesceKey);
  };

  const updateCell = (ri: number, ci: number, val: string) => {
    const nextRows = rows.map((row, rIdx) => {
      if (rIdx !== ri) return row;
      const padded = Array.from({ length: colCount }, (_, cIdx) => row[cIdx] ?? '');
      padded[ci] = val;
      return padded;
    });
    patchTable({ rows: nextRows }, `tbl-cell-${ri}-${ci}`);
  };

  const addRow = () => {
    if (rows.length >= 20) return;
    patchTable({ rows: [...rows, Array.from({ length: colCount }, () => '')] });
  };

  const removeRow = (ri: number) => {
    if (rows.length <= 1) return;
    patchTable({ rows: rows.filter((_, i) => i !== ri) });
  };

  const addCol = () => {
    if (colCount >= 8) return;
    const nextColCount = colCount + 1;
    const nextRows = rows.map((row, ri) => [
      ...Array.from({ length: colCount }, (_, i) => row[i] ?? ''),
      ri === 0 && td.headerRow ? `열 ${nextColCount}` : '',
    ]);
    const equal = Math.max(10, Math.round(100 / nextColCount));
    patchTable({
      rows: nextRows,
      colWidths: [...colWidths, equal],
      colAligns: [...colAligns, 'left'],
    });
  };

  const removeCol = (ci: number) => {
    if (colCount <= 1) return;
    const nextRows = rows.map((row) =>
      Array.from({ length: colCount }, (_, i) => row[i] ?? '').filter((_, i) => i !== ci),
    );
    const nextWidths = colWidths.filter((_, i) => i !== ci);
    const nextAligns = colAligns.filter((_, i) => i !== ci);
    patchTable({ rows: nextRows, colWidths: nextWidths, colAligns: nextAligns });
  };

  const insertVarIntoFocused = (varToken: string) => {
    const r = Math.min(focusedCell.r, rows.length - 1);
    const c = Math.min(focusedCell.c, colCount - 1);
    const curVal = rows[r]?.[c] ?? '';
    updateCell(r, c, `${curVal}${varToken}`);
  };

  return (
    <section className="insp-sec">
      <div className="tbl-head-row">
        <h3>
          표 편집 ({rows.length}행 × {colCount}열)
        </h3>
        <div className="tbl-dim-btns">
          <button type="button" className="btn-xs" disabled={rows.length >= 20} onClick={addRow}>
            + 행
          </button>
          <button type="button" className="btn-xs" disabled={colCount >= 8} onClick={addCol}>
            + 열
          </button>
        </div>
      </div>

      <div className="tbl-toggles">
        <label className="check-row compact">
          <input
            type="checkbox"
            checked={td.headerRow}
            onChange={(e) => patchTable({ headerRow: e.target.checked })}
          />
          <span>첫 행 헤더</span>
        </label>
        {td.headerRow && (
          <label className="check-row compact">
            <input
              type="checkbox"
              checked={Boolean(td.headerTwoTone)}
              onChange={(e) => patchTable({ headerTwoTone: e.target.checked })}
            />
            <span>2톤 헤더</span>
          </label>
        )}
        <label className="check-row compact">
          <input
            type="checkbox"
            checked={Boolean(td.striped)}
            onChange={(e) => patchTable({ striped: e.target.checked })}
          />
          <span>줄무늬</span>
        </label>
      </div>

      {/* Column width ratio & alignment */}
      <div className="prop-block mt-8">
        <span className="prop-label">열 너비 비율 · 정렬</span>
        <div className="tbl-col-list">
          {Array.from({ length: colCount }).map((_, ci) => (
            <div key={ci} className="tbl-col-row">
              <span className="tbl-col-idx">{ci + 1}열</span>
              <input
                type="number"
                min={5}
                max={90}
                value={colWidths[ci]}
                aria-label={`${ci + 1}열 너비 비율`}
                onChange={(e) => {
                  const v = Math.max(5, Math.min(90, parseInt(e.target.value, 10) || 10));
                  patchTable(
                    { colWidths: colWidths.map((w, idx) => (idx === ci ? v : w)) },
                    `tbl-cw-${ci}`,
                  );
                }}
              />
              <div className="tbl-align-mini">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    className={colAligns[ci] === al ? 'active' : ''}
                    onClick={() =>
                      patchTable({ colAligns: colAligns.map((a, idx) => (idx === ci ? al : a)) })
                    }
                  >
                    {al === 'left' ? '좌' : al === 'center' ? '중' : '우'}
                  </button>
                ))}
              </div>
              {colCount > 1 && (
                <button
                  type="button"
                  className="btn-icon-xs"
                  title={`${ci + 1}열 삭제`}
                  onClick={() => removeCol(ci)}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Cell Grid Editor */}
      <div className="prop-block mt-8">
        <span className="prop-label">셀 내용 (Enter 줄바꿈 · {'{{변수}}'} 지원)</span>
        <div className="tbl-grid-wrap">
          {rows.map((row, ri) => (
            <div key={ri} className={`tbl-edit-row${td.headerRow && ri === 0 ? ' is-head' : ''}`}>
              <div
                className="tbl-edit-cells"
                style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: colCount }).map((_, ci) => {
                  const val = row[ci] ?? '';
                  const isFocused = focusedCell.r === ri && focusedCell.c === ci;
                  return (
                    <textarea
                      key={ci}
                      rows={Math.min(4, Math.max(1, val.split('\n').length))}
                      className={`tbl-cell-input${isFocused ? ' focused' : ''}`}
                      value={val}
                      placeholder={td.headerRow && ri === 0 ? `제목 ${ci + 1}` : ''}
                      onFocus={() => setFocusedCell({ r: ri, c: ci })}
                      onChange={(e) => updateCell(ri, ci, e.target.value)}
                    />
                  );
                })}
              </div>
              {rows.length > 1 && (
                <button
                  type="button"
                  className="btn-icon-xs"
                  title={`${ri + 1}행 삭제`}
                  onClick={() => removeRow(ri)}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Quick {{var}} insert into currently focused cell */}
      <div className="var-chip-box mt-6">
        <span className="prop-label">
          선택 셀({Math.min(focusedCell.r, rows.length - 1) + 1}행 {Math.min(focusedCell.c, colCount - 1) + 1}열)에 변수 넣기
        </span>
        <div className="var-chip-list">
          {doc.rotations.map((r) => (
            <button
              key={r.id}
              type="button"
              className="var-chip-btn"
              onClick={() => insertVarIntoFocused(`{{${r.title}}}`)}
              title={`현재 활성: ${doc.data.vars?.[r.title] ?? r.members[r.activeIndex] ?? ''}`}
            >
              {`{{${r.title}}}`}
            </button>
          ))}
        </div>
      </div>

      {/* Header & Stripe Colors */}
      {td.headerRow && (
        <ColorRow
          label="헤더 주색"
          value={el.accentColor || doc.palette[0]}
          palette={doc.palette}
          onChange={(accentColor) => onPatchEl({ accentColor }, 'ac1')}
        />
      )}
      {td.headerRow && td.headerTwoTone && (
        <ColorRow
          label="헤더 보조색 (2톤)"
          value={el.accent2Color || doc.palette[1]}
          palette={doc.palette}
          onChange={(accent2Color) => onPatchEl({ accent2Color }, 'ac2')}
        />
      )}
      {td.striped && (
        <ColorRow
          label="줄무늬 연한 배경색"
          value={el.softColor || doc.palette[2]}
          palette={doc.palette}
          onChange={(softColor) => onPatchEl({ softColor }, 'soft')}
        />
      )}
    </section>
  );
}

function ColorRow({
  label,
  value,
  palette,
  allowTransparent,
  onChange,
}: {
  label: string;
  value: string;
  palette: string[];
  allowTransparent?: boolean;
  onChange: (c: string) => void;
}) {
  const isNone = value === 'transparent';
  return (
    <div className="prop-block">
      <div className="prop-label-row">
        <span>{label}</span>
        <code>{isNone ? '없음' : value.toUpperCase()}</code>
      </div>
      <div className="swatch-row">
        {allowTransparent && (
          <button
            type="button"
            className={`swatch-btn none${isNone ? ' active' : ''}`}
            title="투명(없음)"
            onClick={() => onChange('transparent')}
          />
        )}
        {palette.map((c, idx) => (
          <button
            key={`${c}-${idx}`}
            type="button"
            className={`swatch-btn${value.toLowerCase() === c.toLowerCase() ? ' active' : ''}`}
            style={{ background: c }}
            title={c}
            onClick={() => onChange(c)}
          />
        ))}
        <label className="swatch-picker" title="직접 색상 선택">
          <input
            type="color"
            value={isNone ? '#ffffff' : value}
            onChange={(e) => onChange(e.target.value)}
          />
          <span>+</span>
        </label>
      </div>
    </div>
  );
}

function NumInput({
  label,
  value,
  step = 0.5,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="num-field">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
      />
    </label>
  );
}

export const RightInspector = memo(function RightInspector({
  doc,
  page,
  selectedEls,
  onPatchEl,
  onPatchPage,
  onPatchDoc,
  onAlign,
  onDistribute,
  onGroup,
  onUngroup,
  onDuplicate,
  onDelete,
  onOrder,
  onOpenContentDrawer,
}: RightInspectorProps) {
  // 1. Page inspector (nothing selected)
  if (selectedEls.length === 0) {
    const foldSum = doc.foldWidths[0] + doc.foldWidths[1] + doc.foldWidths[2];
    return (
      <aside className="right-inspector">
        <div className="insp-head">
          <h2>페이지 설정</h2>
          <span className="insp-badge">{page.name}</span>
        </div>

        <section className="insp-sec">
          <h3>종이 배경</h3>
          <ColorRow
            label="배경색"
            value={page.bg}
            palette={['#ffffff', '#fbfaf6', '#faf6ef', '#fcf9f3', '#f6f9fc', '#f3efe9']}
            onChange={(bg) => onPatchPage({ bg })}
          />
          <div className="prop-block">
            <span className="prop-label">배경 이미지 (질감 · 워터마크)</span>
            <div className="inline-row">
              <label className="btn-sm file-label">
                이미지 선택
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const res = await readAndResizeImage(f, 1800);
                      const finalSrc = await uploadDataUrlToCloudStorage(res.src, 'bg');
                      onPatchPage({ bgImage: finalSrc, bgImageOpacity: page.bgImageOpacity ?? 0.25 });
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              {page.bgImage && (
                <button type="button" className="btn-sm ghost" onClick={() => onPatchPage({ bgImage: '' })}>
                  제거
                </button>
              )}
            </div>
            {page.bgImage && (
              <label className="slider-field">
                <span>배경 진하기 {Math.round((page.bgImageOpacity ?? 0.25) * 100)}%</span>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={Math.round((page.bgImageOpacity ?? 0.25) * 100)}
                  onChange={(e) => onPatchPage({ bgImageOpacity: +e.target.value / 100 })}
                />
              </label>
            )}
          </div>
        </section>

        <section className="insp-sec">
          <h3>접지 · 인쇄 판형 (A4 가로)</h3>
          <div className="seg-group">
            {(
              [
                ['trifold-a4', '3단 접지 (6면)'],
                ['bifold-a4', '2단 반접지 (4면)'],
              ] as [PageFormat, string][]
            ).map(([fmt, label]) => (
              <button
                key={fmt}
                type="button"
                className={doc.format === fmt ? 'active' : ''}
                onClick={() => onPatchDoc({ format: fmt })}
              >
                {label}
              </button>
            ))}
          </div>

          {doc.format === 'trifold-a4' && (
            <div className="prop-block">
              <span className="prop-label">바깥면 3단 폭 (mm · 합계 297mm)</span>
              <div className="grid-3">
                {(['접는면', '뒷표지', '앞표지'] as const).map((lbl, idx) => (
                  <NumInput
                    key={lbl}
                    label={lbl}
                    value={doc.foldWidths[idx]}
                    min={50}
                    max={150}
                    onChange={(v) => {
                      const next: [number, number, number] = [...doc.foldWidths];
                      next[idx] = v;
                      onPatchDoc({ foldWidths: next });
                    }}
                  />
                ))}
              </div>
              <p className={`insp-note${foldSum !== 297 ? ' warn' : ''}`}>
                합계 {foldSum}mm {foldSum === 297 ? '(A4 가로와 일치)' : '— 297mm로 맞춰 주세요'}
              </p>
            </div>
          )}

          <div className="grid-2">
            <NumInput
              label="안전 여백 (mm)"
              value={doc.safeMargin}
              min={0}
              max={20}
              onChange={(safeMargin) => onPatchDoc({ safeMargin: Math.max(0, safeMargin) })}
            />
            <div />
            <NumInput
              label="뒷면 보정 X (mm)"
              value={doc.backOffsetX}
              min={-15}
              max={15}
              onChange={(backOffsetX) => onPatchDoc({ backOffsetX })}
            />
            <NumInput
              label="뒷면 보정 Y (mm)"
              value={doc.backOffsetY}
              min={-15}
              max={15}
              onChange={(backOffsetY) => onPatchDoc({ backOffsetY })}
            />
          </div>
          <p className="insp-note">양면 인쇄 시 앞뒷면이 미세하게 어긋나면 뒷면 보정값(mm)을 조절하세요.</p>
        </section>

        <section className="insp-sec">
          <h3>단축키 안내</h3>
          <div className="shortcut-list">
            <div>
              <span>글자 바로 수정</span>
              <kbd>더블클릭</kbd>
            </div>
            <div>
              <span>실행 취소 / 다시</span>
              <kbd>Ctrl+Z / Shift+Z</kbd>
            </div>
            <div>
              <span>복제 / 그룹</span>
              <kbd>Ctrl+D / Ctrl+G</kbd>
            </div>
            <div>
              <span>미세 이동 (0.5 / 5mm)</span>
              <kbd>방향키 / Shift</kbd>
            </div>
            <div>
              <span>비율고정 / 중심기준 확대</span>
              <kbd>Shift / Alt + 핸들</kbd>
            </div>
            <div>
              <span>자석 스냅 끄기</span>
              <kbd>Alt + 이동 드래그</kbd>
            </div>
            <div>
              <span>화면 이동 / 확대</span>
              <kbd>Space / Ctrl+휠</kbd>
            </div>
          </div>
        </section>
      </aside>
    );
  }

  // 2. Multi-selection inspector
  if (selectedEls.length > 1) {
    return (
      <aside className="right-inspector">
        <div className="insp-head">
          <h2>다중 선택</h2>
          <span className="insp-badge">{selectedEls.length}개</span>
        </div>

        <section className="insp-sec">
          <h3>정렬</h3>
          <div className="align-grid">
            <button type="button" onClick={() => onAlign('l')} title="왼쪽 맞춤">
              ⇤ 왼쪽
            </button>
            <button type="button" onClick={() => onAlign('c')} title="가로 가운데">
              ↔ 가운데
            </button>
            <button type="button" onClick={() => onAlign('r')} title="오른쪽 맞춤">
              ⇥ 오른쪽
            </button>
            <button type="button" onClick={() => onAlign('t')} title="위 맞춤">
              ⤒ 위
            </button>
            <button type="button" onClick={() => onAlign('m')} title="세로 가운데">
              ↕ 중간
            </button>
            <button type="button" onClick={() => onAlign('b')} title="아래 맞춤">
              ⤓ 아래
            </button>
          </div>
          {selectedEls.length >= 3 && (
            <div className="grid-2 mt-8">
              <button type="button" className="btn-sm" onClick={() => onDistribute('x')}>
                가로 간격 균등
              </button>
              <button type="button" className="btn-sm" onClick={() => onDistribute('y')}>
                세로 간격 균등
              </button>
            </div>
          )}
        </section>

        <section className="insp-sec">
          <h3>일괄 작업</h3>
          <div className="grid-2">
            <button type="button" className="btn-sm" onClick={onGroup}>
              그룹 묶기 (Ctrl+G)
            </button>
            <button type="button" className="btn-sm" onClick={onDuplicate}>
              복제 (Ctrl+D)
            </button>
            <button type="button" className="btn-sm danger-outline" onClick={onDelete}>
              선택 삭제
            </button>
          </div>
        </section>
      </aside>
    );
  }

  // 3. Single element inspector
  const el = selectedEls[0];
  const isText = el.type === 'text';
  const isData = el.type === 'data';
  const isTable = el.type === 'table';
  const hasBox = el.type !== 'line' && el.type !== 'group';

  return (
    <aside className="right-inspector">
      <div className="insp-head">
        <input
          className="insp-name-input"
          value={el.name}
          onChange={(e) => onPatchEl({ name: e.target.value }, 'name')}
          aria-label="요소 이름"
        />
        <span className="insp-badge">{el.type.toUpperCase()}</span>
      </div>

      {/* Quick Align & Layer Order */}
      <section className="insp-sec">
        <div className="align-strip">
          <button type="button" onClick={() => onAlign('l')} title="페이지 왼쪽">
            ⇤
          </button>
          <button type="button" onClick={() => onAlign('c')} title="페이지 가로 가운데">
            ↔
          </button>
          <button type="button" onClick={() => onAlign('r')} title="페이지 오른쪽">
            ⇥
          </button>
          <button type="button" onClick={() => onAlign('t')} title="페이지 위">
            ⤒
          </button>
          <button type="button" onClick={() => onAlign('m')} title="페이지 세로 가운데">
            ↕
          </button>
          <button type="button" onClick={() => onAlign('b')} title="페이지 아래">
            ⤓
          </button>
        </div>

        <div className="grid-2 mt-8">
          <NumInput label="X (mm)" value={el.x} onChange={(x) => onPatchEl({ x }, 'x')} />
          <NumInput label="Y (mm)" value={el.y} onChange={(y) => onPatchEl({ y }, 'y')} />
          <NumInput label="W (mm)" value={el.w} min={2} onChange={(w) => onPatchEl({ w: Math.max(2, w) }, 'w')} />
          <NumInput label="H (mm)" value={el.h} min={2} onChange={(h) => onPatchEl({ h: Math.max(2, h) }, 'h')} />
          <NumInput label="회전 (°)" value={el.rot} step={1} onChange={(rot) => onPatchEl({ rot }, 'rot')} />
          {hasBox && el.type !== 'ellipse' && (
            <NumInput
              label="둥글기 (mm)"
              value={el.radius}
              min={0}
              onChange={(radius) => onPatchEl({ radius: Math.max(0, radius) }, 'rad')}
            />
          )}
        </div>

        <label className="slider-field mt-8">
          <span>투명도 {Math.round(el.opacity * 100)}%</span>
          <input
            type="range"
            min={5}
            max={100}
            value={Math.round(el.opacity * 100)}
            onChange={(e) => onPatchEl({ opacity: +e.target.value / 100 }, 'op')}
          />
        </label>
      </section>

      {/* Group Controls */}
      {el.type === 'group' && (
        <section className="insp-sec">
          <h3>그룹 ({el.children?.length ?? 0}개 요소)</h3>
          <button type="button" className="btn-sm full" onClick={onUngroup}>
            그룹 풀기 (Ctrl+Shift+G)
          </button>
        </section>
      )}

      {/* Table Controls */}
      {isTable && <TableEditorPanel key={el.id} el={el} doc={doc} onPatchEl={onPatchEl} />}

      {/* Data Widget Controls */}
      {isData && (
        <section className="insp-sec">
          <h3>연동 데이터 블록</h3>
          <label className="prop-block">
            <span className="prop-label">표시할 주보 데이터</span>
            <select
              value={el.dataKind || 'services'}
              onChange={(e) => {
                const kind = e.target.value as DataKind;
                onPatchEl({ dataKind: kind, name: DATA_KIND_LABELS[kind].label });
              }}
            >
              {(Object.keys(DATA_KIND_LABELS) as DataKind[]).map((k) => (
                <option key={k} value={k}>
                  {DATA_KIND_LABELS[k].label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-sm full mt-6" onClick={onOpenContentDrawer}>
            이 블록의 주보 내용 편집 →
          </button>
          <ColorRow
            label="주 강조색 (제목 · 배지)"
            value={el.accentColor || doc.palette[0]}
            palette={doc.palette}
            onChange={(accentColor) => onPatchEl({ accentColor }, 'ac1')}
          />
          <ColorRow
            label="보조 강조색"
            value={el.accent2Color || doc.palette[1]}
            palette={doc.palette}
            onChange={(accent2Color) => onPatchEl({ accent2Color }, 'ac2')}
          />
          <ColorRow
            label="카드 연한 배경색"
            value={el.softColor || doc.palette[2]}
            palette={doc.palette}
            onChange={(softColor) => onPatchEl({ softColor }, 'soft')}
          />
        </section>
      )}

      {/* Text Content & Typography */}
      {(isText || isData || isTable) && (
        <section className="insp-sec">
          <h3>타이포그래피</h3>
          {isText && (
            <>
              <label className="prop-block">
                <span className="prop-label">텍스트 내용 (캔버스 더블클릭 · {'{{변수}}'} 사용 가능)</span>
                <textarea
                  rows={3}
                  value={el.text}
                  onChange={(e) => onPatchEl({ text: e.target.value, dataField: undefined }, 'text')}
                />
              </label>

              <div className="var-chip-box">
                <span className="prop-label">변수 원클릭 넣기</span>
                <div className="var-chip-list">
                  {doc.rotations.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="var-chip-btn"
                      onClick={() =>
                        onPatchEl({ text: `${el.text ? `${el.text}` : ''}{{${r.title}}}`, dataField: undefined })
                      }
                      title={`현재 활성: ${doc.data.vars?.[r.title] ?? r.members[r.activeIndex] ?? ''}`}
                    >
                      {`{{${r.title}}}`}
                    </button>
                  ))}
                  {['날짜', '호수', '설교제목'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="var-chip-btn builtin"
                      onClick={() =>
                        onPatchEl({ text: `${el.text ? `${el.text}` : ''}{{${k}}}`, dataField: undefined })
                      }
                    >
                      {`{{${k}}}`}
                    </button>
                  ))}
                </div>
                {el.text.includes('{{') && (() => {
                  const vm = buildVarMap(doc.data);
                  const missing = findUnresolvedVars(el.text, vm);
                  const preview = resolveVars(el.text, vm);
                  return (
                    <div className={`var-preview-line${missing.length ? ' is-warn' : ''}`}>
                      {missing.length > 0 ? (
                        <span>미연결 변수: {missing.map((m) => `{{${m}}}`).join(', ')}</span>
                      ) : (
                        <span>적용 결과: {preview}</span>
                      )}
                    </div>
                  );
                })()}
              </div>
            </>
          )}
          <FontPicker value={el.font} onChange={(font) => onPatchEl({ font })} />

          <div className="grid-2">
            <NumInput
              label="크기 (pt)"
              value={el.fontSize}
              min={5}
              max={96}
              onChange={(fontSize) => onPatchEl({ fontSize: Math.max(5, fontSize) }, 'fs')}
            />
            <NumInput
              label="줄 간격"
              value={el.lineHeight}
              step={0.05}
              min={0.9}
              max={3}
              onChange={(lineHeight) => onPatchEl({ lineHeight: Math.max(0.9, lineHeight) }, 'lh')}
            />
          </div>

          {isText && (
            <>
              <div className="style-toggle-row mt-8">
                <button
                  type="button"
                  className={el.fontWeight >= 700 ? 'active' : ''}
                  onClick={() => onPatchEl({ fontWeight: el.fontWeight >= 700 ? 400 : 700 })}
                  title="굵게"
                >
                  <strong>B</strong>
                </button>
                <button
                  type="button"
                  className={el.italic ? 'active' : ''}
                  onClick={() => onPatchEl({ italic: !el.italic })}
                  title="기울임"
                >
                  <em>I</em>
                </button>
                <button
                  type="button"
                  className={el.underline ? 'active' : ''}
                  onClick={() => onPatchEl({ underline: !el.underline })}
                  title="밑줄"
                >
                  <u>U</u>
                </button>
                <span className="vsep" />
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={el.align === a ? 'active' : ''}
                    onClick={() => onPatchEl({ align: a })}
                  >
                    {a === 'left' ? '좌' : a === 'center' ? '중' : '우'}
                  </button>
                ))}
              </div>
              <div className="grid-2 mt-8">
                <NumInput
                  label="자간 (em)"
                  value={el.letterSpacing}
                  step={0.02}
                  min={-0.1}
                  max={0.8}
                  onChange={(letterSpacing) => onPatchEl({ letterSpacing }, 'ls')}
                />
                <div className="prop-block compact">
                  <span className="prop-label">세로 정렬</span>
                  <div className="seg-group sm">
                    {(['top', 'middle', 'bottom'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={el.valign === v ? 'active' : ''}
                        onClick={() => onPatchEl({ valign: v })}
                      >
                        {v === 'top' ? '위' : v === 'middle' ? '중' : '아래'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          <ColorRow
            label="글자색"
            value={el.color}
            palette={doc.palette}
            onChange={(color) => onPatchEl({ color }, 'color')}
          />

          <label className="check-row mt-6">
            <input
              type="checkbox"
              checked={el.autoFit}
              onChange={(e) => onPatchEl({ autoFit: e.target.checked })}
            />
            <span>내용이 넘치면 글자 크기 자동 축소</span>
          </label>
          {el.autoFit && (
            <label className="slider-field mt-6">
              <span>최소 축소 하한 {Math.round((el.minScale ?? 0.66) * 100)}% (이하면 넘침 경고)</span>
              <input
                type="range"
                min={50}
                max={95}
                step={2}
                value={Math.round((el.minScale ?? 0.66) * 100)}
                onChange={(e) => onPatchEl({ minScale: +e.target.value / 100 }, 'minscale')}
              />
            </label>
          )}
        </section>
      )}

      {/* Icon Picker */}
      {el.type === 'icon' && (
        <section className="insp-sec">
          <h3>아이콘 모양 · 색상</h3>
          <ColorRow
            label="아이콘 색상"
            value={el.color}
            palette={doc.palette}
            onChange={(color) => onPatchEl({ color }, 'iccol')}
          />
          <div className="mini-icon-grid">
            {CHURCH_ICONS.map((ic) => (
              <button
                key={ic.id}
                type="button"
                className={el.iconId === ic.id ? 'active' : ''}
                title={ic.name}
                onClick={() => onPatchEl({ iconId: ic.id, name: ic.name })}
              >
                <ChurchIcon id={ic.id} color={el.color} />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* QR Controls */}
      {el.type === 'qr' && (
        <section className="insp-sec">
          <h3>QR 코드 설정</h3>
          <label className="prop-block">
            <span className="prop-label">연결 URL (비우면 모바일 주보 주소)</span>
            <input
              type="text"
              placeholder={doc.data.publicUrl}
              value={el.qrUrl || ''}
              onChange={(e) => onPatchEl({ qrUrl: e.target.value }, 'qrurl')}
            />
          </label>
          <label className="prop-block">
            <span className="prop-label">하단 라벨</span>
            <input
              type="text"
              value={el.qrLabel || ''}
              onChange={(e) => onPatchEl({ qrLabel: e.target.value }, 'qrlbl')}
            />
          </label>
          <ColorRow
            label="라벨 배지색"
            value={el.accentColor || doc.palette[0]}
            palette={doc.palette}
            onChange={(accentColor) => onPatchEl({ accentColor }, 'qracc')}
          />
        </section>
      )}

      {/* Image Controls */}
      {el.type === 'image' && (
        <section className="insp-sec">
          <h3>이미지 설정</h3>
          <div className="seg-group">
            <button
              type="button"
              className={(el.imageFit || 'cover') === 'cover' ? 'active' : ''}
              onClick={() => onPatchEl({ imageFit: 'cover' })}
            >
              꽉 채우기
            </button>
            <button
              type="button"
              className={el.imageFit === 'contain' ? 'active' : ''}
              onClick={() => onPatchEl({ imageFit: 'contain' })}
            >
              비율 유지 맞춤
            </button>
          </div>
          <label className="btn-sm file-label full mt-8">
            이미지 교체하기
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const res = await readAndResizeImage(f, 1600);
                  const finalSrc = await uploadDataUrlToCloudStorage(res.src, 'el');
                  onPatchEl({ src: finalSrc });
                }
                e.target.value = '';
              }}
            />
          </label>
        </section>
      )}

      {/* Fill, Border, Shadow, Padding */}
      {el.type !== 'group' && (
        <section className="insp-sec">
          <h3>채우기 · 테두리 · 여백</h3>
          {el.type !== 'line' && (
            <ColorRow
              label="채우기 색상"
              value={el.fill}
              palette={doc.palette}
              allowTransparent
              onChange={(fill) => onPatchEl({ fill }, 'fill')}
            />
          )}
          <ColorRow
            label={el.type === 'line' ? '선 색상' : '테두리 색상'}
            value={el.stroke}
            palette={doc.palette}
            onChange={(stroke) => onPatchEl({ stroke }, 'stroke')}
          />
          <div className="grid-2">
            <NumInput
              label={el.type === 'line' ? '선 두께 (mm)' : '테두리 (mm)'}
              value={el.strokeWidth}
              step={0.1}
              min={0}
              max={10}
              onChange={(strokeWidth) => onPatchEl({ strokeWidth: Math.max(0, strokeWidth) }, 'sw')}
            />
            <label className="num-field">
              <span>선 스타일</span>
              <select
                value={el.strokeStyle || 'solid'}
                onChange={(e) => onPatchEl({ strokeStyle: e.target.value as StrokeStyle })}
              >
                <option value="solid">실선</option>
                <option value="dashed">파선</option>
                <option value="dotted">점선</option>
              </select>
            </label>
          </div>
          {(isText || isData) && (
            <div className="grid-2 mt-8">
              <NumInput
                label="안쪽 좌우 (mm)"
                value={el.padX}
                min={0}
                onChange={(padX) => onPatchEl({ padX: Math.max(0, padX) }, 'px')}
              />
              <NumInput
                label="안쪽 상하 (mm)"
                value={el.padY}
                min={0}
                onChange={(padY) => onPatchEl({ padY: Math.max(0, padY) }, 'py')}
              />
            </div>
          )}
          {hasBox && (
            <label className="check-row mt-8">
              <input
                type="checkbox"
                checked={el.shadow}
                onChange={(e) => onPatchEl({ shadow: e.target.checked })}
              />
              <span>부드러운 그림자 효과</span>
            </label>
          )}
        </section>
      )}

      {/* Layer ordering & actions */}
      <section className="insp-sec">
        <h3>레이어 순서 · 관리</h3>
        <div className="grid-2">
          <button type="button" className="btn-sm" onClick={() => onOrder('front')}>
            맨 앞으로
          </button>
          <button type="button" className="btn-sm" onClick={() => onOrder('forward')}>
            앞으로
          </button>
          <button type="button" className="btn-sm" onClick={() => onOrder('backward')}>
            뒤로
          </button>
          <button type="button" className="btn-sm" onClick={() => onOrder('back')}>
            맨 뒤로
          </button>
        </div>
        <div className="grid-2 mt-8">
          <button type="button" className="btn-sm" onClick={onDuplicate}>
            복제
          </button>
          <button type="button" className="btn-sm danger-outline" onClick={onDelete}>
            삭제
          </button>
        </div>
      </section>
    </aside>
  );
});
