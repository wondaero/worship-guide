import { memo, useState } from 'react';
import { formatKoreanDate, sortBulletinsDesc, uid } from '../store';
import type {
  BulletinData,
  FitStatus,
  OrderRow,
  RotationGroup,
  ServiceBlock,
  StudioEl,
  StudioPage,
  WeeklyBulletin,
} from '../types';

export type WeeklyTab = 'basic' | 'order' | 'news' | 'serve' | 'essay' | 'pins' | 'church';

const TABS: [WeeklyTab, string][] = [
  ['basic', '설교·표지'],
  ['order', '예배순서'],
  ['news', '교회소식'],
  ['serve', '로테이션·섬김'],
  ['essay', '말씀에세이'],
  ['pins', '★ 자유문구'],
  ['church', '교회정보'],
];

interface WeeklyQuickEditorProps {
  data: BulletinData;
  page: StudioPage;
  pageIdx: number;
  foldWidths: [number, number, number];
  fitMap: Record<string, FitStatus>;
  activeTab: WeeklyTab;
  onTabChange: (t: WeeklyTab) => void;
  onChangeData: (next: BulletinData) => void;
  onCommitTextEl: (id: string, text: string) => void;
  onTogglePinEl: (id: string) => void;
  onHighlightEl: (id: string) => void;
  rotations: RotationGroup[];
  activeVars: Record<string, string>;
  onOverrideVar: (title: string, val: string) => void;
  onOpenDataPage: () => void;
  bulletins: WeeklyBulletin[];
  activeBulletinId: string;
  onSelectBulletin: (id: string) => void;
  onCreateNextWeek: () => void;
  onDeleteBulletin: (id: string) => void;
  onSwitchToDesign: () => void;
}

export const WeeklyQuickEditor = memo(function WeeklyQuickEditor({
  data,
  page,
  pageIdx,
  foldWidths,
  fitMap,
  activeTab,
  onTabChange,
  onChangeData,
  onCommitTextEl,
  onTogglePinEl,
  onHighlightEl,
  rotations,
  activeVars,
  onOverrideVar,
  onOpenDataPage,
  bulletins,
  activeBulletinId,
  onSelectBulletin,
  onCreateNextWeek,
  onDeleteBulletin,
  onSwitchToDesign,
}: WeeklyQuickEditorProps) {
  const [pinsOnly, setPinsOnly] = useState(false);

  const patch = (fn: (draft: BulletinData) => void) => {
    const next = structuredClone(data);
    fn(next);
    onChangeData(next);
  };

  const sortedBulletins = sortBulletinsDesc(bulletins);

  // Sort free-form canvas texts left->right by fold column, then top->bottom
  const textEls = page.elements.filter((e): e is StudioEl => e.type === 'text' && !e.hidden);
  const pinnedCount = textEls.filter((e) => e.pinned).length;
  const colBreak1 = pageIdx === 0 ? foldWidths[0] : foldWidths[2];
  const colBreak2 = colBreak1 + foldWidths[1];
  const colOf = (el: StudioEl) => (el.x + el.w / 2 < colBreak1 ? 0 : el.x + el.w / 2 < colBreak2 ? 1 : 2);
  const colNames = pageIdx === 0 ? ['접는 면 (왼쪽)', '뒷표지 (가운데)', '앞표지 (오른쪽)'] : ['교회비전 (왼쪽)', '예배순서 (가운데)', '말씀 (오른쪽)'];
  const sortedTexts = [...textEls]
    .filter((e) => !pinsOnly || e.pinned)
    .sort((a, b) => colOf(a) - colOf(b) || a.y - b.y);

  return (
    <aside className="weekly-panel">
      {/* Weekly Issue Switcher & Next-Week Creator */}
      <div className="wk-top">
        <div className="wk-top-row">
          <div className="wk-badge-lock">디자인 잠금 · 주보 {bulletins.length}주 보관 중</div>
          <button type="button" className="wk-design-link" onClick={onSwitchToDesign}>
            시즌 디자인 수정 →
          </button>
        </div>

        <div className="wk-issue-bar">
          <select
            className="wk-issue-select"
            value={activeBulletinId}
            onChange={(e) => onSelectBulletin(e.target.value)}
            aria-label="주차별 주보 선택"
          >
            {sortedBulletins.map((b) => (
              <option key={b.id} value={b.id}>
                {formatKoreanDate(b.date)} ({b.issue}) · {b.sermon.title.slice(0, 14)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="wk-next-btn"
            onClick={onCreateNextWeek}
            title="가장 최근 주보를 복사해 날짜 +7일, 호수 +1, 에세이를 비운 다음 주 주보를 만듭니다"
          >
            + 다음 주
          </button>
          {bulletins.length > 1 && (
            <button
              type="button"
              className="btn-icon"
              title="현재 주차 삭제"
              onClick={() => onDeleteBulletin(activeBulletinId)}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Fast Tabs */}
      <nav className="wk-tabs">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={activeTab === id ? 'active' : ''}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Form Content */}
      <div className="wk-body">
        {activeTab === 'basic' && (
          <div className="cd-form">
            <div className="cd-grid-2">
              <label className="cd-field">
                <span>주일 날짜</span>
                <input
                  type="date"
                  value={data.date}
                  onChange={(e) => e.target.value && patch((d) => (d.date = e.target.value))}
                />
              </label>
              <label className="cd-field">
                <span>호수</span>
                <input
                  type="text"
                  value={data.issue}
                  onChange={(e) => patch((d) => (d.issue = e.target.value))}
                />
              </label>
            </div>

            <div className="wk-sec-title">이번 주 설교</div>
            <label className="cd-field">
              <span>설교 제목</span>
              <input
                type="text"
                value={data.sermon.title}
                onChange={(e) => patch((d) => (d.sermon.title = e.target.value))}
              />
            </label>
            <div className="cd-grid-2">
              <label className="cd-field">
                <span>성경 본문</span>
                <input
                  type="text"
                  value={data.sermon.scripture}
                  onChange={(e) => patch((d) => (d.sermon.scripture = e.target.value))}
                />
              </label>
              <label className="cd-field">
                <span>설교자</span>
                <input
                  type="text"
                  value={data.sermon.preacher}
                  onChange={(e) => patch((d) => (d.sermon.preacher = e.target.value))}
                />
              </label>
            </div>
            <label className="cd-field">
              <span>설교 시리즈</span>
              <input
                type="text"
                value={data.sermon.series}
                onChange={(e) => patch((d) => (d.sermon.series = e.target.value))}
              />
            </label>

            <div className="wk-sec-title">앞표지 · 표어 문구</div>
            <label className="cd-field">
              <span>올해 주제</span>
              <input
                type="text"
                value={data.yearTitle}
                onChange={(e) => patch((d) => (d.yearTitle = e.target.value))}
              />
            </label>
            <label className="cd-field">
              <span>표어 부제</span>
              <input
                type="text"
                value={data.yearLead}
                onChange={(e) => patch((d) => (d.yearLead = e.target.value))}
              />
            </label>
            <label className="cd-field">
              <span>표지 말씀 (줄바꿈 가능)</span>
              <textarea
                rows={2}
                value={data.coverVerse}
                onChange={(e) => patch((d) => (d.coverVerse = e.target.value))}
              />
            </label>
            <div className="cd-grid-2">
              <label className="cd-field">
                <span>말씀 장절</span>
                <input
                  type="text"
                  value={data.coverVerseRef}
                  onChange={(e) => patch((d) => (d.coverVerseRef = e.target.value))}
                />
              </label>
              <label className="cd-field">
                <span>예배 표어</span>
                <input
                  type="text"
                  value={data.orderMotto}
                  onChange={(e) => patch((d) => (d.orderMotto = e.target.value))}
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'order' && (
          <div className="cd-stack">
            {data.services.map((sv: ServiceBlock, sIdx: number) => (
              <div key={sv.id} className="cd-card">
                <div className="cd-card-head">
                  <input
                    value={sv.name}
                    onChange={(e) => patch((d) => (d.services[sIdx].name = e.target.value))}
                  />
                  <button
                    type="button"
                    className="btn-sm ghost"
                    onClick={() => patch((d) => d.services.splice(sIdx, 1))}
                  >
                    삭제
                  </button>
                </div>
                <div className="cd-rows">
                  {sv.rows.map((r: OrderRow, rIdx: number) => (
                    <div key={r.id} className="cd-row-item">
                      {r.kind === 'sermon' ? (
                        <div className="cd-sermon-pill">설교 블록 (설교·표지 탭 자동 연동)</div>
                      ) : (
                        <>
                          <input
                            placeholder="순서"
                            value={r.label}
                            onChange={(e) => patch((d) => (d.services[sIdx].rows[rIdx].label = e.target.value))}
                          />
                          <input
                            placeholder="담당"
                            value={r.person}
                            onChange={(e) => patch((d) => (d.services[sIdx].rows[rIdx].person = e.target.value))}
                          />
                          <input
                            placeholder="비고"
                            value={r.note}
                            onChange={(e) => patch((d) => (d.services[sIdx].rows[rIdx].note = e.target.value))}
                          />
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => patch((d) => d.services[sIdx].rows.splice(rIdx, 1))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div className="inline-row mt-8">
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() =>
                      patch((d) =>
                        d.services[sIdx].rows.push({ id: uid(), kind: 'row', label: '', person: '', note: '' }),
                      )
                    }
                  >
                    + 순서 추가
                  </button>
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() =>
                      patch((d) =>
                        d.services[sIdx].rows.push({ id: uid(), kind: 'sermon', label: '', person: '', note: '' }),
                      )
                    }
                  >
                    + 설교 블록
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn-dashed"
              onClick={() => patch((d) => d.services.push({ id: uid(), name: '새 예배', rows: [] }))}
            >
              + 예배 추가
            </button>
          </div>
        )}

        {activeTab === 'news' && (
          <div className="cd-stack">
            <p className="cd-hint">한 줄이 한 항목입니다. &apos;-&apos;로 시작하면 윗 항목의 하위 설명으로 붙습니다.</p>
            {data.news.map((n, idx) => (
              <div key={n.id} className="cd-card">
                <div className="cd-card-head">
                  <input
                    placeholder="제목"
                    value={n.title}
                    onChange={(e) => patch((d) => (d.news[idx].title = e.target.value))}
                  />
                  <label className="check-row compact">
                    <input
                      type="checkbox"
                      checked={n.numbered}
                      onChange={(e) => patch((d) => (d.news[idx].numbered = e.target.checked))}
                    />
                    <span>번호</span>
                  </label>
                  <button type="button" className="btn-icon" onClick={() => patch((d) => d.news.splice(idx, 1))}>
                    ×
                  </button>
                </div>
                <textarea
                  rows={Math.max(3, n.body.split('\n').length + 1)}
                  value={n.body}
                  onChange={(e) => patch((d) => (d.news[idx].body = e.target.value))}
                />
              </div>
            ))}
            <button
              type="button"
              className="btn-dashed"
              onClick={() => patch((d) => d.news.push({ id: uid(), title: '새 소식', body: '', numbered: true }))}
            >
              + 교회소식 묶음 추가
            </button>
          </div>
        )}

        {activeTab === 'serve' && (
          <div className="cd-stack">
            <div className="cd-card rot-quick-card">
              <div className="rot-quick-head">
                <h3>이번 주 로테이션 ({`{{변수}}`} 대타 변경)</h3>
                <button type="button" className="wk-design-link" onClick={onOpenDataPage}>
                  명단·Auto 관리 →
                </button>
              </div>
              <p className="cd-hint">
                여기서 바꾸면 <strong>이번 주 주보만</strong> 수정되며, 다음 주 자동 순번은 유지됩니다.
              </p>
              <div className="rot-quick-list">
                {rotations.map((r) => {
                  const currentVal = activeVars[r.title] ?? r.members[r.activeIndex] ?? '';
                  const inList = r.members.includes(currentVal);
                  return (
                    <div key={r.id} className="rot-quick-row">
                      <div className="rot-quick-label">
                        <strong>{r.title}</strong>
                        <span className={`rot-mini-pill${r.auto ? ' on' : ''}`}>
                          {r.auto ? 'Auto' : '고정'}
                        </span>
                      </div>
                      <div className="rot-quick-inputs">
                        {r.members.length > 0 && (
                          <select
                            value={inList ? currentVal : '__custom__'}
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') {
                                onOverrideVar(r.title, e.target.value);
                              }
                            }}
                            aria-label={`${r.title} 명단 선택`}
                          >
                            {!inList && <option value="__custom__">직접 입력</option>}
                            {r.members.map((m, i) => (
                              <option key={`${r.id}-o-${i}`} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          value={currentVal}
                          placeholder="직접 입력"
                          onChange={(e) => onOverrideVar(r.title, e.target.value)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="cd-card">
              <h3>다음주 섬김안내</h3>
              <div className="cd-rows">
                {data.serveNext.map((p, idx) => (
                  <div key={p.id} className="cd-row-item">
                    <input
                      placeholder="역할"
                      value={p.a}
                      onChange={(e) => patch((d) => (d.serveNext[idx].a = e.target.value))}
                    />
                    <input
                      placeholder="담당"
                      value={p.b}
                      onChange={(e) => patch((d) => (d.serveNext[idx].b = e.target.value))}
                    />
                    <button type="button" className="btn-icon" onClick={() => patch((d) => d.serveNext.splice(idx, 1))}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-sm mt-8"
                onClick={() => patch((d) => d.serveNext.push({ id: uid(), a: '', b: '' }))}
              >
                + 역할 추가
              </button>
            </div>

            <div className="cd-card">
              <h3>청소 안내</h3>
              <div className="cd-rows">
                {data.cleaning.map((c, idx) => (
                  <div key={c.id} className="cd-row-item">
                    <input
                      placeholder="구역"
                      value={c.a}
                      onChange={(e) => patch((d) => (d.cleaning[idx].a = e.target.value))}
                    />
                    <input
                      placeholder="담당"
                      value={c.b}
                      onChange={(e) => patch((d) => (d.cleaning[idx].b = e.target.value))}
                    />
                    <button type="button" className="btn-icon" onClick={() => patch((d) => d.cleaning.splice(idx, 1))}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-sm mt-8"
                onClick={() => patch((d) => d.cleaning.push({ id: uid(), a: '', b: '' }))}
              >
                + 구역 추가
              </button>
            </div>
          </div>
        )}

        {activeTab === 'essay' && (
          <div className="cd-form">
            <label className="cd-field">
              <span>말씀 에세이 제목</span>
              <input
                type="text"
                value={data.message.title}
                onChange={(e) => patch((d) => (d.message.title = e.target.value))}
              />
            </label>
            <label className="cd-field">
              <span>본문 ({data.message.body.length}자)</span>
              <textarea
                rows={16}
                value={data.message.body}
                onChange={(e) => patch((d) => (d.message.body = e.target.value))}
              />
            </label>
          </div>
        )}

        {activeTab === 'pins' && (
          <div className="cd-stack">
            <p className="cd-hint">
              현재 면(<strong>{page.name}</strong>)에 놓인 모든 텍스트 상자입니다. 매주 바꾸는 문구에 ★를 눌러 모아 보세요.
            </p>
            <button
              type="button"
              className={`btn-sm full${pinsOnly ? ' primary-sm' : ''}`}
              disabled={!pinsOnly && pinnedCount === 0}
              onClick={() => setPinsOnly((v) => !v)}
            >
              {pinsOnly ? '전체 문구 보기' : `★ 매주 수정 문구만 보기 (${pinnedCount})`}
            </button>
            {sortedTexts.length === 0 ? (
              <p className="drawer-empty">표시할 텍스트 상자가 없습니다.</p>
            ) : (
              sortedTexts.map((el, idx) => {
                const col = colOf(el);
                const prevCol = idx > 0 ? colOf(sortedTexts[idx - 1]) : -1;
                const val = el.dataField ? data[el.dataField] : el.text;
                const fit = fitMap[el.id];
                const isOver = !!fit?.over;
                const isShrunk = !isOver && !!fit && fit.scale < 0.99;
                return (
                  <div key={el.id}>
                    {col !== prevCol && <div className="wk-sec-title">{colNames[col]}</div>}
                    <div className={`pin-entry${isOver ? ' is-over' : isShrunk ? ' is-shrunk' : ''}`}>
                      <div className="pin-entry-head">
                        <span>
                          {el.name}
                          {isOver && <em className="over-tag">칸 넘침</em>}
                          {isShrunk && <em className="shrunk-tag">자동 축소 {Math.round(fit.scale * 100)}%</em>}
                        </span>
                        <button
                          type="button"
                          className={`pin-btn${el.pinned ? ' active' : ''}`}
                          onClick={() => onTogglePinEl(el.id)}
                        >
                          {el.pinned ? '★ 매주 수정' : '☆ 매주 수정'}
                        </button>
                      </div>
                      <textarea
                        rows={Math.min(5, Math.max(1, val.split('\n').length))}
                        value={val}
                        onFocus={() => onHighlightEl(el.id)}
                        onChange={(e) => onCommitTextEl(el.id, e.target.value)}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'church' && (
          <div className="cd-stack">
            <div className="cd-card">
              <h3>교회 기본 정보</h3>
              <div className="cd-grid-2">
                <label className="cd-field">
                  <span>교회명</span>
                  <input value={data.churchName} onChange={(e) => patch((d) => (d.churchName = e.target.value))} />
                </label>
                <label className="cd-field">
                  <span>교단</span>
                  <input value={data.denomination} onChange={(e) => patch((d) => (d.denomination = e.target.value))} />
                </label>
              </div>
              <label className="cd-field mt-8">
                <span>주소</span>
                <input value={data.address} onChange={(e) => patch((d) => (d.address = e.target.value))} />
              </label>
              <div className="cd-grid-2 mt-8">
                <label className="cd-field">
                  <span>홈페이지</span>
                  <input value={data.website} onChange={(e) => patch((d) => (d.website = e.target.value))} />
                </label>
                <label className="cd-field">
                  <span>모바일 주보 QR</span>
                  <input value={data.publicUrl} onChange={(e) => patch((d) => (d.publicUrl = e.target.value))} />
                </label>
              </div>
            </div>

            <div className="cd-card">
              <h3>예배 시간표</h3>
              <div className="cd-rows">
                {data.worshipTimes.map((w, idx) => (
                  <div key={w.id} className="cd-row-item">
                    <input
                      placeholder="예배명"
                      value={w.name}
                      onChange={(e) => patch((d) => (d.worshipTimes[idx].name = e.target.value))}
                    />
                    <input
                      placeholder="시간"
                      value={w.time}
                      onChange={(e) => patch((d) => (d.worshipTimes[idx].time = e.target.value))}
                    />
                    <input
                      placeholder="장소"
                      value={w.place}
                      onChange={(e) => patch((d) => (d.worshipTimes[idx].place = e.target.value))}
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => patch((d) => d.worshipTimes.splice(idx, 1))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-sm mt-8"
                onClick={() => patch((d) => d.worshipTimes.push({ id: uid(), name: '', time: '', place: '' }))}
              >
                + 시간 추가
              </button>
            </div>

            <div className="cd-card">
              <h3>헌금 계좌 안내</h3>
              <div className="cd-rows">
                {data.accounts.map((a, idx) => (
                  <div key={a.id} className="cd-row-item">
                    <input
                      placeholder="용도"
                      value={a.purpose}
                      onChange={(e) => patch((d) => (d.accounts[idx].purpose = e.target.value))}
                    />
                    <input
                      placeholder="은행"
                      value={a.bank}
                      onChange={(e) => patch((d) => (d.accounts[idx].bank = e.target.value))}
                    />
                    <input
                      placeholder="계좌번호"
                      value={a.number}
                      onChange={(e) => patch((d) => (d.accounts[idx].number = e.target.value))}
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => patch((d) => d.accounts.splice(idx, 1))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-sm mt-8"
                onClick={() =>
                  patch((d) => d.accounts.push({ id: uid(), purpose: '', bank: '', number: '', holder: data.churchName }))
                }
              >
                + 계좌 추가
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
