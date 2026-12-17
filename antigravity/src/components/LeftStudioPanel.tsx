import { memo, useEffect, useRef, useState } from 'react';
import { COVER_ARTWORKS } from '../artwork';
import { CHURCH_ICONS, ChurchIcon, UiIcon } from '../icons';
import { isRenderableImage } from '../idb';
import { ensureFontLoaded, ensureFontsForList } from '../perf';
import { createEl, r1, readAndResizeImage, uid } from '../store';
import { uploadDataUrlToCloudStorage } from '../supabase';
import { TEMPLATES } from '../templates';
import {
  DATA_KIND_LABELS,
  fontCss,
  type DataKind,
  type FitStatus,
  type StudioDoc,
  type StudioEl,
  type StudioPage,
  type UploadedAsset,
} from '../types';

export type LeftTab = 'templates' | 'elements' | 'text' | 'data' | 'uploads' | 'layers';

interface LeftStudioPanelProps {
  tab: LeftTab;
  onTabChange: (t: LeftTab) => void;
  doc: StudioDoc;
  page: StudioPage;
  selectedIds: string[];
  fitMap: Record<string, FitStatus>;
  onApplyTemplate: (templateId: string) => void;
  onSwapPalette: (templateId: string) => void;
  onSaveCustomTemplate: (name: string, season: string) => void;
  onApplyCustomTemplate: (id: string) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onAddElement: (el: StudioEl) => void;
  onUploadAsset: (asset: UploadedAsset) => void;
  onRemoveAsset: (id: string) => void;
  onSetPageBgImage: (src: string) => void;
  onSelect: (ids: string[]) => void;
  onPatchElement: (id: string, patch: Partial<StudioEl>) => void;
  onReorderLayer: (id: string, dir: 'up' | 'down') => void;
  onOpenContentDrawer: () => void;
}

const SEASON_TAGS = ['일반주일', '대림·성탄', '사순·부활', '감사절', '여름·선교', '특별행사'] as const;

const RAIL_ITEMS: Array<{ id: LeftTab; label: string; icon: () => JSX.Element }> = [
  { id: 'templates', label: '템플릿', icon: UiIcon.Template },
  { id: 'elements', label: '요소', icon: UiIcon.Shapes },
  { id: 'text', label: '텍스트', icon: UiIcon.Text },
  { id: 'data', label: '주보내용', icon: UiIcon.Database },
  { id: 'uploads', label: '사진', icon: UiIcon.Upload },
  { id: 'layers', label: '레이어', icon: UiIcon.Layers },
];

const EL_TYPE_BADGE: Record<StudioEl['type'], string> = {
  text: 'T',
  rect: '□',
  ellipse: '○',
  line: '—',
  icon: '✦',
  image: '▣',
  qr: '⊞',
  data: '◈',
  table: '▦',
  group: '◫',
};

export const LeftStudioPanel = memo(function LeftStudioPanel({
  tab,
  onTabChange,
  doc,
  page,
  selectedIds,
  fitMap,
  onApplyTemplate,
  onSwapPalette,
  onSaveCustomTemplate,
  onApplyCustomTemplate,
  onDeleteCustomTemplate,
  onAddElement,
  onUploadAsset,
  onRemoveAsset,
  onSetPageBgImage,
  onSelect,
  onPatchElement,
  onReorderLayer,
  onOpenContentDrawer,
}: LeftStudioPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadErr, setUploadErr] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplSeason, setTplSeason] = useState<string>('일반주일');

  const primary = doc.palette[0] || '#6f7548';
  const secondary = doc.palette[1] || '#a87d6f';
  const soft = doc.palette[2] || '#f0ebe0';
  const ink = doc.palette[3] || '#2b2a28';
  const customTemplates = doc.customTemplates ?? [];

  useEffect(() => {
    if (tab === 'text') {
      ensureFontsForList(['Noto Serif KR', 'Pretendard', 'Song Myung', 'Jua']);
    }
  }, [tab]);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadErr('');
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const res = await readAndResizeImage(file, 1600);
        const finalSrc = await uploadDataUrlToCloudStorage(res.src, 'photo');
        const asset: UploadedAsset = {
          id: uid(),
          name: file.name.replace(/\.[^.]+$/, ''),
          src: finalSrc,
          w: res.w,
          h: res.h,
        };
        onUploadAsset(asset);
      } catch {
        setUploadErr('일부 이미지를 불러오지 못했습니다.');
      }
    }
  };

  const placeAsset = (asset: UploadedAsset) => {
    const w = 68;
    const h = r1(Math.max(12, Math.min(120, (w * asset.h) / Math.max(1, asset.w))));
    onAddElement(
      createEl('image', {
        name: asset.name || '이미지',
        src: asset.src,
        w,
        h,
        imageFit: 'contain',
      }),
    );
  };

  const submitSaveTemplate = () => {
    const clean = tplName.trim();
    if (!clean) return;
    onSaveCustomTemplate(clean, tplSeason);
    setTplName('');
    setSavingTpl(false);
  };

  return (
    <aside className="left-studio">
      {/* Far-left Icon Rail */}
      <nav className="icon-rail" aria-label="도구 메뉴">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`rail-btn${active ? ' active' : ''}`}
              onClick={() => onTabChange(item.id)}
            >
              <Icon />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Drawer Content */}
      <div className="left-drawer">
        {tab === 'templates' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>시즌 템플릿</h2>
              <p>디자인만 교체되며 입력한 교회·설교 글자는 그대로 유지됩니다.</p>
            </div>

            {/* Save Current Design as Reusable Season Template */}
            <div className="save-tpl-box">
              {!savingTpl ? (
                <button
                  type="button"
                  className="btn-accent-full"
                  style={{ marginBottom: 0 }}
                  onClick={() => setSavingTpl(true)}
                >
                  + 내 시즌 템플릿으로 저장
                </button>
              ) : (
                <div className="save-tpl-form">
                  <input
                    type="text"
                    placeholder="예: 2026 성탄절 우리교회"
                    value={tplName}
                    autoFocus
                    onChange={(e) => setTplName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitSaveTemplate();
                      if (e.key === 'Escape') setSavingTpl(false);
                    }}
                  />
                  <div className="season-pills">
                    {SEASON_TAGS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={tplSeason === s ? 'active' : ''}
                        onClick={() => setTplSeason(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="grid-2">
                    <button type="button" className="btn-sm primary-sm" onClick={submitSaveTemplate}>
                      저장
                    </button>
                    <button type="button" className="btn-sm" onClick={() => setSavingTpl(false)}>
                      취소
                    </button>
                  </div>
                </div>
              )}
            </div>

            {customTemplates.length > 0 && (
              <div className="drawer-sec">
                <h3>내 저장 시즌 템플릿 ({customTemplates.length})</h3>
                <div className="saved-tpl-list">
                  {customTemplates.map((ct) => (
                    <div key={ct.id} className={`saved-tpl-item${doc.templateId === ct.id ? ' active' : ''}`}>
                      <button
                        type="button"
                        className="saved-tpl-pick"
                        onClick={() => onApplyCustomTemplate(ct.id)}
                      >
                        <div className="saved-tpl-top">
                          <strong>{ct.name}</strong>
                          <span className="tpl-tag">{ct.season}</span>
                        </div>
                        <div className="tpl-swatches">
                          {ct.palette.slice(0, 5).map((c, idx) => (
                            <i key={idx} style={{ background: c }} />
                          ))}
                        </div>
                      </button>
                      <button
                        type="button"
                        className="saved-tpl-del"
                        title="템플릿 삭제"
                        onClick={() => onDeleteCustomTemplate(ct.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="drawer-sec">
              <h3>배치 유지 · 시즌 색감만 바꾸기</h3>
              <div className="palette-swap-grid">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={`pal-${tpl.id}`}
                    type="button"
                    className={`palette-swap-chip${doc.templateId === tpl.id ? ' active' : ''}`}
                    title={`${tpl.name} 색감만 적용 (현재 도형·사진 배치 유지)`}
                    onClick={() => onSwapPalette(tpl.id)}
                  >
                    <span className="pal-dots">
                      <i style={{ background: tpl.palette[2] }} />
                      <i style={{ background: tpl.palette[3] }} />
                    </span>
                    <span>{tpl.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="drawer-sec">
              <h3>기본 제공 템플릿 ({TEMPLATES.length})</h3>
            <div className="tpl-list">
              {TEMPLATES.map((tpl) => {
                const active = doc.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`tpl-card${active ? ' active' : ''}`}
                    onClick={() => onApplyTemplate(tpl.id)}
                  >
                    <div className="tpl-preview" style={{ background: tpl.previewBg }}>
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
                    </div>
                    <div className="tpl-info">
                      <div className="tpl-title-row">
                        <strong>{tpl.name}</strong>
                        <span className="tpl-tag">{tpl.tag}</span>
                      </div>
                      <p>{tpl.description}</p>
                      <div className="tpl-swatches">
                        {tpl.palette.map((c, idx) => (
                          <i key={idx} style={{ background: c }} />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            </div>
          </div>
        )}

        {tab === 'elements' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>도형 · 교회 장식</h2>
              <p>클릭하면 현재 캔버스 중앙에 추가됩니다.</p>
            </div>

            <div className="drawer-sec">
              <h3>기본 도형</h3>
              <div className="shape-grid">
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() => onAddElement(createEl('rect', { name: '사각형', fill: soft, radius: 0 }))}
                >
                  <div className="shape-prev rect" style={{ background: primary }} />
                  <span>사각형</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() =>
                    onAddElement(createEl('rect', { name: '둥근 카드', fill: soft, radius: 4, stroke: primary, strokeWidth: 0.3 }))
                  }
                >
                  <div className="shape-prev rounded" style={{ background: soft, borderColor: primary }} />
                  <span>둥근 카드</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() => onAddElement(createEl('ellipse', { name: '원형', fill: secondary, opacity: 0.25 }))}
                >
                  <div className="shape-prev circle" style={{ background: secondary }} />
                  <span>원형</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() => onAddElement(createEl('line', { name: '구분선', stroke: primary, strokeWidth: 0.45 }))}
                >
                  <div className="shape-prev line" style={{ borderColor: primary }} />
                  <span>구분선</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() =>
                    onAddElement(
                      createEl('text', {
                        name: '알약 배지',
                        w: 44,
                        h: 7.5,
                        text: '배지 제목',
                        fill: primary,
                        color: '#ffffff',
                        fontSize: 8.5,
                        fontWeight: 700,
                        radius: 20,
                        align: 'center',
                        valign: 'middle',
                      }),
                    )
                  }
                >
                  <div className="shape-prev pill" style={{ background: primary }} />
                  <span>알약 배지</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() =>
                    onAddElement(
                      createEl('qr', {
                        name: 'QR 코드',
                        qrUrl: doc.data.publicUrl,
                        qrLabel: '모바일 주보',
                        color: ink,
                        accentColor: primary,
                      }),
                    )
                  }
                >
                  <div className="shape-prev qr">QR</div>
                  <span>QR 코드</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() => {
                    ensureFontLoaded('Pretendard');
                    onAddElement(
                      createEl('table', {
                        name: '표 (3×4)',
                        w: 84,
                        h: 34,
                        color: ink,
                        accentColor: primary,
                        accent2Color: secondary,
                        softColor: soft,
                      }),
                    );
                  }}
                >
                  <div className="shape-prev table-prev" style={{ borderColor: primary }}>
                    <i style={{ background: primary }} />
                    <span />
                    <span />
                  </div>
                  <span>표 (3×4)</span>
                </button>
                <button
                  type="button"
                  className="shape-tile"
                  onClick={() => {
                    ensureFontLoaded('Pretendard');
                    onAddElement(
                      createEl('table', {
                        name: '2톤 일정표',
                        w: 84,
                        h: 32,
                        color: ink,
                        accentColor: primary,
                        accent2Color: secondary,
                        softColor: soft,
                        tableData: {
                          rows: [
                            ['시간', '내용'],
                            ['10:00', '개회 예배'],
                            ['11:30', '소그룹 나눔'],
                            ['13:00', '점심 교제'],
                          ],
                          headerRow: true,
                          headerTwoTone: true,
                          striped: true,
                          colWidths: [34, 66],
                          colAligns: ['center', 'left'],
                        },
                      }),
                    );
                  }}
                >
                  <div className="shape-prev table-prev two-tone" style={{ borderColor: primary }}>
                    <i style={{ background: primary }} />
                    <em style={{ background: secondary }} />
                    <span />
                    <span />
                  </div>
                  <span>2톤 표</span>
                </button>
              </div>
            </div>

            <div className="drawer-sec">
              <h3>표지 벡터 아트웍 (인쇄 선명 · 1KB)</h3>
              <div className="artwork-grid">
                {COVER_ARTWORKS.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    className="artwork-card"
                    onClick={() =>
                      onAddElement(
                        createEl('image', {
                          name: `아트웍: ${art.name}`,
                          src: art.src,
                          w: 84,
                          h: 108,
                          radius: 3,
                          imageFit: 'cover',
                        }),
                      )
                    }
                  >
                    <img src={art.src} alt={art.name} />
                    <div>
                      <strong>{art.name}</strong>
                      <span>{art.season}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="drawer-sec">
              <h3>교회 벡터 아이콘 (색상 변경 가능)</h3>
              <div className="icon-grid">
                {CHURCH_ICONS.map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    className="icon-tile"
                    title={ic.name}
                    onClick={() =>
                      onAddElement(
                        createEl('icon', {
                          name: ic.name,
                          iconId: ic.id,
                          color: primary,
                          w: ic.id === 'divider-ornament' ? 68 : 22,
                          h: ic.id === 'divider-ornament' ? 8 : 22,
                        }),
                      )
                    }
                  >
                    <div className="icon-tile-svg">
                      <ChurchIcon id={ic.id} color={primary} />
                    </div>
                    <span>{ic.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'text' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>텍스트 스타일</h2>
              <p>추가 후 캔버스에서 더블클릭하면 바로 내용을 고칠 수 있습니다.</p>
            </div>
            <div className="text-presets">
              <button
                type="button"
                className="text-preset-card"
                onClick={() =>
                  onAddElement(
                    createEl('text', {
                      name: '큰 제목',
                      w: 80,
                      h: 15,
                      text: '2026 주일예배 주보',
                      font: 'Noto Serif KR',
                      fontSize: 18,
                      fontWeight: 700,
                      color: ink,
                      align: 'center',
                      valign: 'middle',
                    }),
                  )
                }
              >
                <strong style={{ fontSize: 19, fontFamily: "'Noto Serif KR', serif" }}>큰 제목 추가</strong>
                <span>표지 · 메인 타이틀</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() =>
                  onAddElement(
                    createEl('text', {
                      name: '섹션 제목 띠',
                      w: 84,
                      h: 7.5,
                      text: '섹션 제목  SECTION',
                      font: 'Noto Sans KR',
                      fontSize: 9.2,
                      fontWeight: 700,
                      color: '#ffffff',
                      fill: primary,
                      radius: 20,
                      padX: 4,
                      valign: 'middle',
                    }),
                  )
                }
              >
                <div className="preset-pill" style={{ background: primary }}>
                  섹션 제목 띠 추가
                </div>
                <span>주보 칸 상단 알약형 헤더</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() =>
                  onAddElement(
                    createEl('text', {
                      name: '붓글씨 말씀',
                      w: 82,
                      h: 28,
                      text: '여호와는 나의 목자시니\n내게 부족함이 없으리로다',
                      font: 'Nanum Brush Script',
                      fontSize: 24,
                      color: primary,
                      align: 'center',
                      valign: 'middle',
                      lineHeight: 1.25,
                    }),
                  )
                }
              >
                <strong style={{ fontSize: 23, fontFamily: "'Nanum Brush Script', cursive", color: primary }}>
                  붓글씨 성경 말씀
                </strong>
                <span>표지 · 절기 캘리그라피</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() =>
                  onAddElement(
                    createEl('text', {
                      name: '손글씨 표어',
                      w: 80,
                      h: 11,
                      text: '신령과 진정으로 예배할지니라 (요 4:24)',
                      font: 'Nanum Pen Script',
                      fontSize: 15,
                      color: secondary,
                      align: 'center',
                      valign: 'middle',
                    }),
                  )
                }
              >
                <strong style={{ fontSize: 20, fontFamily: "'Nanum Pen Script', cursive", color: secondary }}>
                  손글씨 표어 추가
                </strong>
                <span>예배 순서 상단 표어 · 비전</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() =>
                  onAddElement(
                    createEl('text', {
                      name: '본문 텍스트',
                      w: 80,
                      h: 24,
                      text: '본문 내용을 입력해 주세요. 여러 줄로 자유롭게 작성할 수 있습니다.',
                      font: 'Pretendard',
                      fontSize: 8.5,
                      color: ink,
                      lineHeight: 1.65,
                    }),
                  )
                }
              >
                <span style={{ fontSize: 13, color: ink, fontFamily: fontCss('Pretendard') }}>본문 단락 텍스트 추가</span>
                <span>프리텐다드 · 공지 · 안내문</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() => {
                  ensureFontLoaded('Song Myung');
                  onAddElement(
                    createEl('text', {
                      name: '성경 말씀 인용구',
                      w: 82,
                      h: 22,
                      text: '“너희는 먼저 그의 나라와 그의 의를 구하라”\n— 마태복음 6:33',
                      font: 'Song Myung',
                      fontSize: 12.5,
                      color: ink,
                      align: 'center',
                      valign: 'middle',
                      lineHeight: 1.5,
                    }),
                  );
                }}
              >
                <strong style={{ fontSize: 15, fontFamily: fontCss('Song Myung'), color: ink }}>
                  “성경 말씀 인용구”
                </strong>
                <span>송명 · 묵직한 명조 표지/묵상</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() => {
                  ensureFontLoaded('Jua');
                  onAddElement(
                    createEl('text', {
                      name: '절기·행사 큰 제목',
                      w: 84,
                      h: 16,
                      text: '2026 여름 수련회',
                      font: 'Jua',
                      fontSize: 21,
                      color: primary,
                      align: 'center',
                      valign: 'middle',
                    }),
                  );
                }}
              >
                <strong style={{ fontSize: 18, fontFamily: fontCss('Jua'), color: primary }}>
                  절기 · 수련회 타이틀
                </strong>
                <span>배민 주아 · 행사 · 다음세대</span>
              </button>

              <button
                type="button"
                className="text-preset-card"
                onClick={() => {
                  ensureFontLoaded('Pretendard');
                  onAddElement(
                    createEl('text', {
                      name: '강조 안내 박스',
                      w: 84,
                      h: 18,
                      text: '안내 사항\n시간 · 장소 · 문의 내용을 적어주세요.',
                      font: 'Pretendard',
                      fontSize: 8.5,
                      fontWeight: 500,
                      color: ink,
                      fill: soft,
                      stroke: primary,
                      strokeWidth: 0.35,
                      radius: 2.5,
                      padX: 3.5,
                      padY: 2.5,
                      lineHeight: 1.55,
                    }),
                  );
                }}
              >
                <span
                  style={{
                    display: 'block',
                    padding: '4px 8px',
                    borderRadius: 6,
                    background: soft,
                    border: `1px solid ${primary}`,
                    fontSize: 12,
                    color: ink,
                    fontFamily: fontCss('Pretendard'),
                  }}
                >
                  강조 안내 박스 추가
                </span>
                <span>배경색·테두리 포함 공지 카드</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'data' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>연동형 주보 데이터</h2>
              <p>배치해 두면 매주 “주보 내용 입력”만 수정해도 디자인이 자동으로 갱신됩니다.</p>
            </div>
            <button type="button" className="btn-accent-full" onClick={onOpenContentDrawer}>
              <UiIcon.EditDoc />
              이번 주 주보 내용 수정하기
            </button>
            <div className="data-card-list">
              {(Object.keys(DATA_KIND_LABELS) as DataKind[]).map((kind) => {
                const meta = DATA_KIND_LABELS[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    className="data-widget-card"
                    onClick={() =>
                      onAddElement(
                        createEl('data', {
                          name: meta.label,
                          dataKind: kind,
                          w: 84,
                          h: kind === 'cover-meta' ? 8 : kind === 'sermon-card' ? 30 : 72,
                          color: ink,
                          accentColor: primary,
                          accent2Color: secondary,
                          softColor: soft,
                          autoFit: true,
                        }),
                      )
                    }
                  >
                    <div className="dw-top">
                      <strong>{meta.label}</strong>
                      <span className="dw-badge">자동연동</span>
                    </div>
                    <p>{meta.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'uploads' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>사진 · 로고 업로드</h2>
              <p>교회 로고, 붓글씨 투명 PNG, 표지 사진을 올려 바로 배치하세요.</p>
            </div>
            <div
              className={`upload-drop${dragOver ? ' over' : ''}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <UiIcon.Upload />
              <strong>이미지 클릭 또는 끌어다 놓기</strong>
              <span>PNG, JPG, WebP (자동 최적화)</span>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                hidden
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            {uploadErr && <p className="drawer-warn">{uploadErr}</p>}

            {doc.uploads.length === 0 ? (
              <p className="drawer-empty">아직 업로드한 이미지가 없습니다.</p>
            ) : (
              <div className="upload-grid">
                {doc.uploads.map((asset) => (
                  <div key={asset.id} className="upload-item">
                    <button type="button" className="upload-thumb" onClick={() => placeAsset(asset)} title="캔버스에 추가">
                      {isRenderableImage(asset.src) ? <img src={asset.src} alt={asset.name} /> : <span>로딩 중…</span>}
                    </button>
                    <div className="upload-actions">
                      <button type="button" onClick={() => placeAsset(asset)}>
                        배치
                      </button>
                      <button type="button" onClick={() => onSetPageBgImage(asset.src)}>
                        배경
                      </button>
                      <button type="button" className="del" onClick={() => onRemoveAsset(asset.id)} title="삭제">
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'layers' && (
          <div className="drawer-body">
            <div className="drawer-head">
              <h2>레이어 ({page.elements.length})</h2>
              <p>위쪽 레이어가 화면 앞쪽에 표시됩니다.</p>
            </div>
            <ul className="layer-list">
              {[...page.elements].reverse().map((el) => {
                const active = selectedIds.includes(el.id);
                const fit = fitMap[el.id];
                const over = !!fit?.over;
                const shrunk = !over && !!fit && fit.scale < 0.99;
                return (
                  <li key={el.id} className={`layer-row${active ? ' active' : ''}${el.hidden ? ' is-hidden' : ''}`}>
                    <button
                      type="button"
                      className="layer-pick"
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onSelect(
                            active ? selectedIds.filter((id) => id !== el.id) : [...selectedIds, el.id],
                          );
                        } else {
                          onSelect([el.id]);
                        }
                      }}
                    >
                      <span className="layer-kind">{EL_TYPE_BADGE[el.type]}</span>
                      <span className="layer-name">
                        {el.name || el.text.slice(0, 14) || el.type}
                      </span>
                      {over && <span className="layer-over-dot" title="칸 넘침" />}
                      {shrunk && (
                        <span
                          className="layer-shrunk-dot"
                          title={`자동 축소 ${Math.round(fit.scale * 100)}%`}
                        />
                      )}
                    </button>
                    <div className="layer-btns">
                      <button
                        type="button"
                        title="위로"
                        onClick={() => onReorderLayer(el.id, 'up')}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        title="아래로"
                        onClick={() => onReorderLayer(el.id, 'down')}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        title={el.hidden ? '보이기' : '숨기기'}
                        onClick={() => onPatchElement(el.id, { hidden: !el.hidden })}
                      >
                        <UiIcon.Eye off={el.hidden} />
                      </button>
                      <button
                        type="button"
                        title={el.locked ? '잠금 해제' : '잠금'}
                        onClick={() => onPatchElement(el.id, { locked: !el.locked })}
                      >
                        <UiIcon.Lock locked={el.locked} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
});
