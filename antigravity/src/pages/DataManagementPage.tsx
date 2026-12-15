import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { UiIcon } from '../icons';
import { uid } from '../store';
import type { ChurchInfoData, RotationGroup } from '../types';

interface DataManagementPageProps {
  rotations: RotationGroup[];
  church: ChurchInfoData;
  onChangeRotations: (next: RotationGroup[], renamed?: { oldTitle: string; newTitle: string }) => void;
  onSyncRotationToActiveBulletin: (title: string, value: string) => void;
  onSyncAllRotationsToActiveBulletin: () => void;
  onChangeChurch: (next: ChurchInfoData) => void;
  onNotify: (msg: string) => void;
}

type DataSubTab = 'rotations' | 'church';

/** 줄바꿈 전용 명단 파서 — 쉼표(,)를 그대로 유지해 "김OO, 이OO" 같은 2인 1조도 한 줄로 입력 가능 */
function parseMemberLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface AutoGrowTextareaProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  minHeight?: number;
  maxHeight?: number;
  onSubmitShortcut?: () => void;
  className?: string;
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  autoFocus,
  minHeight = 58,
  maxHeight = 240,
  onSubmitShortcut,
  className = 'rot-textarea',
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(minHeight, nextH)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [value, minHeight, maxHeight]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && onSubmitShortcut) {
      e.preventDefault();
      onSubmitShortcut();
    }
  };

  return (
    <textarea
      ref={ref}
      className={className}
      rows={2}
      value={value}
      autoFocus={autoFocus}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
    />
  );
}

export function DataManagementPage({
  rotations,
  church,
  onChangeRotations,
  onSyncRotationToActiveBulletin,
  onSyncAllRotationsToActiveBulletin,
  onChangeChurch,
  onNotify,
}: DataManagementPageProps) {
  const [subTab, setSubTab] = useState<DataSubTab>('rotations');
  const [newTitle, setNewTitle] = useState('');
  const [newMembersRaw, setNewMembersRaw] = useState('');
  const [newAuto, setNewAuto] = useState(true);
  const [editDrafts, setEditDrafts] = useState<Record<string, string>>({});
  const [editingGroupIds, setEditingGroupIds] = useState<Record<string, boolean>>({});
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleVal, setEditingTitleVal] = useState('');

  const addRotationGroup = () => {
    const title = newTitle.trim();
    if (!title) {
      onNotify('로테이션 타이틀(변수명)을 입력해 주세요.');
      return;
    }
    if (rotations.some((r) => r.title.trim() === title)) {
      onNotify(`"${title}" 변수가 이미 존재합니다. 다른 이름을 입력해 주세요.`);
      return;
    }
    const members = parseMemberLines(newMembersRaw);
    const created: RotationGroup = {
      id: `rot-${uid()}`,
      title,
      members,
      activeIndex: 0,
      auto: newAuto,
    };
    onChangeRotations([...rotations, created]);
    if (members[0]) {
      onSyncRotationToActiveBulletin(title, members[0]);
    }
    setNewTitle('');
    setNewMembersRaw('');
    onNotify(`"{{${title}}}" 로테이션 항목을 추가했습니다 (${members.length}명).`);
  };

  const commitRename = (group: RotationGroup) => {
    const nextTitle = editingTitleVal.trim();
    setEditingTitleId(null);
    if (!nextTitle || nextTitle === group.title) return;
    if (rotations.some((r) => r.id !== group.id && r.title.trim() === nextTitle)) {
      onNotify(`"${nextTitle}" 변수가 이미 존재합니다.`);
      return;
    }
    const nextList = rotations.map((r) => (r.id === group.id ? { ...r, title: nextTitle } : r));
    onChangeRotations(nextList, { oldTitle: group.title, newTitle: nextTitle });
    onNotify(`"{{${group.title}}}" → "{{${nextTitle}}}" 로 변경하고 디자인·현재 주보에도 반영했습니다.`);
  };

  const toggleAuto = (id: string) => {
    const next = rotations.map((r) => (r.id === id ? { ...r, auto: !r.auto } : r));
    onChangeRotations(next);
  };

  const selectActiveMember = (group: RotationGroup, idx: number) => {
    const next = rotations.map((r) => (r.id === group.id ? { ...r, activeIndex: idx } : r));
    onChangeRotations(next);
    const val = group.members[idx] ?? '';
    onSyncRotationToActiveBulletin(group.title, val);
    onNotify(`{{${group.title}}} 활성 담당자를 "${val}"(으)로 변경했습니다.`);
  };

  const stepActiveMember = (group: RotationGroup, delta: number) => {
    if (!group.members.length) return;
    const len = group.members.length;
    const nextIdx = (group.activeIndex + delta + len) % len;
    selectActiveMember(group, nextIdx);
  };

  const startEditGroup = (group: RotationGroup) => {
    setEditDrafts((prev) => ({ ...prev, [group.id]: group.members.join('\n') }));
    setEditingGroupIds((prev) => ({ ...prev, [group.id]: true }));
  };

  const cancelEditGroup = (groupId: string) => {
    setEditingGroupIds((prev) => ({ ...prev, [groupId]: false }));
    setEditDrafts((prev) => {
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
  };

  const saveEditedMembers = (group: RotationGroup) => {
    const raw = editDrafts[group.id] ?? group.members.join('\n');
    const nextMembers = parseMemberLines(raw);
    const prevSafeIdx = group.members.length > 0 ? Math.min(group.activeIndex, group.members.length - 1) : 0;
    const prevActiveName = group.members[prevSafeIdx] ?? '';

    let nextIdx = 0;
    if (nextMembers.length > 0) {
      const foundIdx = prevActiveName ? nextMembers.indexOf(prevActiveName) : -1;
      nextIdx = foundIdx >= 0 ? foundIdx : Math.min(prevSafeIdx, nextMembers.length - 1);
    }

    const nextList = rotations.map((r) =>
      r.id === group.id ? { ...r, members: nextMembers, activeIndex: nextIdx } : r,
    );
    onChangeRotations(nextList);
    const nextActiveName = nextMembers[nextIdx] ?? '';
    if (nextActiveName !== prevActiveName) {
      onSyncRotationToActiveBulletin(group.title, nextActiveName);
    }
    cancelEditGroup(group.id);
    onNotify(`"{{${group.title}}}" 명단을 저장했습니다 (${nextMembers.length}명).`);
  };

  const deleteGroup = (group: RotationGroup) => {
    if (!window.confirm(`"${group.title}" 로테이션 항목과 명단을 삭제할까요?`)) return;
    const next = rotations.filter((r) => r.id !== group.id);
    onChangeRotations(next);
    cancelEditGroup(group.id);
    onNotify(`"{{${group.title}}}" 로테이션 항목을 삭제했습니다.`);
  };

  const copyVarToken = (title: string) => {
    const token = `{{${title}}}`;
    void navigator.clipboard?.writeText(token);
    onNotify(`"${token}" 복사됨 — 디자인·주보 텍스트 어디에든 붙여넣으세요.`);
  };

  return (
    <div className="data-page">
      <div className="data-page-inner">
        <div className="dp-header">
          <div>
            <h2>데이터 · 로테이션 관리</h2>
            <p>
              타이틀과 명단을 등록하고 <strong>Auto</strong>를 켜두면 <code>+ 다음 주</code> 생성 시 자동으로 다음 순번이 배정됩니다.
              디자인·주보 어디에든 <code>{'{{타이틀}}'}</code>을 적으면 활성화된 담당자가 들어갑니다.
            </p>
          </div>
          <div className="dp-subtabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'rotations'}
              className={subTab === 'rotations' ? 'active' : ''}
              onClick={() => setSubTab('rotations')}
            >
              로테이션 명단 ({rotations.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'church'}
              className={subTab === 'church' ? 'active' : ''}
              onClick={() => setSubTab('church')}
            >
              교회 고정 정보
            </button>
          </div>
        </div>

        {subTab === 'rotations' && (
          <>
            {/* New Rotation Group Creator */}
            <section className="rot-create-card">
              <div className="rot-create-head">
                <strong>+ 새 로테이션 항목 만들기</strong>
                <button type="button" className="btn-sm" onClick={onSyncAllRotationsToActiveBulletin}>
                  현재 주보에 전체 활성값 반영
                </button>
              </div>
              <div className="rot-create-grid">
                <label className="cd-field">
                  <span>타이틀 (변수명)</span>
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="예: 기도, 헌금, 주차봉사, 방송실"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addRotationGroup();
                    }}
                  />
                </label>
                <label className="cd-field">
                  <span>명단 (줄바꿈으로 구분 · 쉼표 포함 가능)</span>
                  <AutoGrowTextarea
                    value={newMembersRaw}
                    onChange={setNewMembersRaw}
                    placeholder={'홍OO 집사\n김OO 권사\n이OO 집사, 박OO 집사'}
                    onSubmitShortcut={addRotationGroup}
                  />
                </label>
                <div className="rot-create-actions">
                  <button
                    type="button"
                    className={`rot-auto-toggle${newAuto ? ' on' : ''}`}
                    onClick={() => setNewAuto((v) => !v)}
                    title="Auto ON: 다음 주 생성 시 다음 순번으로 자동 이동 / OFF: 현재 사람 고정"
                  >
                    Auto {newAuto ? 'ON' : 'OFF'}
                  </button>
                  <button type="button" className="btn-sm primary-sm" onClick={addRotationGroup}>
                    항목 추가
                  </button>
                </div>
              </div>
            </section>

            {/* Rotation Group Cards */}
            {rotations.length === 0 ? (
              <div className="dp-empty">등록된 로테이션 항목이 없습니다. 위에서 새 항목을 추가해 주세요.</div>
            ) : (
              <div className="rot-grid">
                {rotations.map((g) => {
                  const safeIdx = g.members.length > 0 ? Math.min(g.activeIndex, g.members.length - 1) : 0;
                  const currentVal = g.members[safeIdx] ?? '—';
                  const nextIdx = g.members.length > 0 ? (g.auto ? (safeIdx + 1) % g.members.length : safeIdx) : 0;
                  const nextVal = g.members[nextIdx] ?? '—';
                  const isEditing = Boolean(editingGroupIds[g.id]);
                  const showEditor = isEditing || g.members.length === 0;
                  const draftVal = editDrafts[g.id] ?? g.members.join('\n');
                  const draftCount = parseMemberLines(draftVal).length;

                  return (
                    <article key={g.id} className="rot-card">
                      <div className="rot-card-head">
                        <div className="rot-title-wrap">
                          {editingTitleId === g.id ? (
                            <input
                              className="rot-title-input"
                              value={editingTitleVal}
                              autoFocus
                              onChange={(e) => setEditingTitleVal(e.target.value)}
                              onBlur={() => commitRename(g)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(g);
                                if (e.key === 'Escape') setEditingTitleId(null);
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className="rot-title-btn"
                              title="클릭하여 변수명(타이틀) 수정"
                              onClick={() => {
                                setEditingTitleId(g.id);
                                setEditingTitleVal(g.title);
                              }}
                            >
                              {g.title}
                            </button>
                          )}
                          <button
                            type="button"
                            className="rot-var-chip"
                            onClick={() => copyVarToken(g.title)}
                            title="클릭하여 변수 복사"
                          >
                            {`{{${g.title}}}`}
                          </button>
                        </div>

                        <div className="rot-head-controls">
                          <button
                            type="button"
                            className={`rot-auto-toggle${g.auto ? ' on' : ''}`}
                            onClick={() => toggleAuto(g.id)}
                            title={
                              g.auto
                                ? 'Auto ON: 다음 주 주보 생성 시 다음 사람으로 자동 이동'
                                : 'Auto OFF: 다음 주에도 현재 선택된 사람 고정'
                            }
                          >
                            Auto {g.auto ? 'ON' : 'OFF'}
                          </button>
                          <button
                            type="button"
                            className={`rot-edit-toggle${isEditing ? ' active' : ''}`}
                            onClick={() => (isEditing ? cancelEditGroup(g.id) : startEditGroup(g))}
                            aria-pressed={isEditing}
                          >
                            {isEditing ? '닫기' : '편집'}
                          </button>
                        </div>
                      </div>

                      <div className="rot-status-bar">
                        <div>
                          <span className="rot-status-lbl">현재 활성</span>
                          <strong className="rot-current-val">{currentVal}</strong>
                        </div>
                        <div className="rot-next-preview">
                          <span>{g.auto ? '다음 주 자동 →' : '다음 주 고정 →'}</span>
                          <b>{nextVal}</b>
                        </div>
                        <div className="rot-step-btns">
                          <button type="button" className="btn-icon" onClick={() => stepActiveMember(g, -1)} title="이전 순번">
                            ◀
                          </button>
                          <button type="button" className="btn-icon" onClick={() => stepActiveMember(g, 1)} title="다음 순번">
                            ▶
                          </button>
                        </div>
                      </div>

                      {showEditor ? (
                        <div className="rot-edit-box">
                          <div className="rot-edit-hint-row">
                            <span>한 줄에 한 명(또는 한 조)씩 입력하세요 · 쉼표 유지</span>
                            <span className="rot-edit-count">{draftCount}명</span>
                          </div>
                          <AutoGrowTextarea
                            value={draftVal}
                            autoFocus={isEditing}
                            placeholder={'홍OO 집사\n김OO 권사\n이OO 집사, 박OO 집사'}
                            onChange={(val) => setEditDrafts((prev) => ({ ...prev, [g.id]: val }))}
                            onSubmitShortcut={() => saveEditedMembers(g)}
                          />
                          <div className="rot-edit-actions">
                            <button
                              type="button"
                              className="rot-delete-btn"
                              onClick={() => deleteGroup(g)}
                            >
                              항목 삭제
                            </button>
                            <div className="rot-edit-actions-right">
                              {g.members.length > 0 && (
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => cancelEditGroup(g.id)}
                                >
                                  취소
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-sm primary-sm"
                                onClick={() => saveEditedMembers(g)}
                              >
                                명단 저장
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rot-members">
                          {g.members.map((m, idx) => {
                            const isActive = idx === safeIdx;
                            return (
                              <div key={`${g.id}-${idx}`} className={`rot-member-chip${isActive ? ' active' : ''}`}>
                                <button
                                  type="button"
                                  className="rot-member-pick"
                                  onClick={() => selectActiveMember(g, idx)}
                                  title="클릭하여 현재 활성 담당자로 지정"
                                >
                                  <span className="rot-idx">{idx + 1}</span>
                                  <span>{m}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {subTab === 'church' && (
          <div className="dp-church-grid">
            <section className="cd-card">
              <h3>교회 기본 정보</h3>
              <div className="cd-form">
                <div className="cd-grid-2">
                  <label className="cd-field">
                    <span>교회명</span>
                    <input
                      value={church.churchName}
                      onChange={(e) => onChangeChurch({ ...church, churchName: e.target.value })}
                    />
                  </label>
                  <label className="cd-field">
                    <span>교단</span>
                    <input
                      value={church.denomination}
                      onChange={(e) => onChangeChurch({ ...church, denomination: e.target.value })}
                    />
                  </label>
                </div>
                <label className="cd-field">
                  <span>주소</span>
                  <input value={church.address} onChange={(e) => onChangeChurch({ ...church, address: e.target.value })} />
                </label>
                <div className="cd-grid-2">
                  <label className="cd-field">
                    <span>홈페이지</span>
                    <input value={church.website} onChange={(e) => onChangeChurch({ ...church, website: e.target.value })} />
                  </label>
                  <label className="cd-field">
                    <span>팩스 · 연락처</span>
                    <input value={church.fax} onChange={(e) => onChangeChurch({ ...church, fax: e.target.value })} />
                  </label>
                </div>
                <div className="cd-grid-2">
                  <label className="cd-field">
                    <span>올해 주제</span>
                    <input
                      value={church.yearTitle}
                      onChange={(e) => onChangeChurch({ ...church, yearTitle: e.target.value })}
                    />
                  </label>
                  <label className="cd-field">
                    <span>표어 부제</span>
                    <input value={church.yearLead} onChange={(e) => onChangeChurch({ ...church, yearLead: e.target.value })} />
                  </label>
                </div>
                <label className="cd-field">
                  <span>유튜브 채널 링크 (교인 뷰어 · 표지 QR 연동)</span>
                  <input
                    value={church.youtubeUrl}
                    placeholder="https://youtube.com/@..."
                    onChange={(e) => onChangeChurch({ ...church, youtubeUrl: e.target.value })}
                  />
                </label>
              </div>
            </section>

            <section className="cd-card">
              <h3>교역자 연락처</h3>
              <div className="cd-rows">
                {church.staff.map((st) => (
                  <div key={st.id} className="cd-row-item">
                    <input
                      value={st.role}
                      placeholder="직분"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          staff: church.staff.map((x) => (x.id === st.id ? { ...x, role: e.target.value } : x)),
                        })
                      }
                    />
                    <input
                      value={st.name}
                      placeholder="이름"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          staff: church.staff.map((x) => (x.id === st.id ? { ...x, name: e.target.value } : x)),
                        })
                      }
                    />
                    <input
                      value={st.phone}
                      placeholder="연락처"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          staff: church.staff.map((x) => (x.id === st.id ? { ...x, phone: e.target.value } : x)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => onChangeChurch({ ...church, staff: church.staff.filter((x) => x.id !== st.id) })}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-dashed"
                  onClick={() =>
                    onChangeChurch({
                      ...church,
                      staff: [...church.staff, { id: uid(), role: '전도사', name: '박OO', phone: '010-0000-0000' }],
                    })
                  }
                >
                  + 교역자 추가
                </button>
              </div>
            </section>

            <section className="cd-card">
              <h3>예배 시간 안내</h3>
              <p className="cd-hint">
                예배명은 엔터로 2줄 입력이 가능하며, <strong>장소 칸을 비우면</strong> 시간 문구가 2칸 병합되어 넓게 표시됩니다.
              </p>
              <div className="cd-rows">
                {church.worshipTimes.map((wt) => (
                  <div key={wt.id} className="cd-row-item">
                    <textarea
                      className="cd-mini-ta"
                      rows={wt.name.includes('\n') ? 2 : 1}
                      value={wt.name}
                      placeholder="예배명 (엔터 줄바꿈)"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          worshipTimes: church.worshipTimes.map((x) =>
                            x.id === wt.id ? { ...x, name: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <input
                      value={wt.time}
                      placeholder="시간 또는 안내 문구"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          worshipTimes: church.worshipTimes.map((x) =>
                            x.id === wt.id ? { ...x, time: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <input
                      value={wt.place}
                      placeholder="장소 (비우면 병합)"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          worshipTimes: church.worshipTimes.map((x) =>
                            x.id === wt.id ? { ...x, place: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() =>
                        onChangeChurch({
                          ...church,
                          worshipTimes: church.worshipTimes.filter((x) => x.id !== wt.id),
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-dashed"
                  onClick={() =>
                    onChangeChurch({
                      ...church,
                      worshipTimes: [...church.worshipTimes, { id: uid(), name: '새 예배', time: '11:00', place: '본당' }],
                    })
                  }
                >
                  + 예배 시간 추가
                </button>
              </div>
            </section>

            <section className="cd-card">
              <h3>헌금 계좌 안내</h3>
              <p className="cd-hint">
                교회소식 본문에 <code>{'{{통장안내}}'}</code>를 넣으면 아래 계좌 표가 주보에 자동 삽입됩니다.
              </p>
              <div className="cd-rows">
                {church.accounts.map((ac) => (
                  <div key={ac.id} className="cd-row-item">
                    <input
                      value={ac.purpose}
                      placeholder="구분"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          accounts: church.accounts.map((x) => (x.id === ac.id ? { ...x, purpose: e.target.value } : x)),
                        })
                      }
                    />
                    <input
                      value={ac.bank}
                      placeholder="은행"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          accounts: church.accounts.map((x) => (x.id === ac.id ? { ...x, bank: e.target.value } : x)),
                        })
                      }
                    />
                    <input
                      value={ac.number}
                      placeholder="계좌번호"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          accounts: church.accounts.map((x) => (x.id === ac.id ? { ...x, number: e.target.value } : x)),
                        })
                      }
                    />
                    <input
                      value={ac.holder}
                      placeholder="예금주"
                      onChange={(e) =>
                        onChangeChurch({
                          ...church,
                          accounts: church.accounts.map((x) => (x.id === ac.id ? { ...x, holder: e.target.value } : x)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() =>
                        onChangeChurch({
                          ...church,
                          accounts: church.accounts.filter((x) => x.id !== ac.id),
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-dashed"
                  onClick={() =>
                    onChangeChurch({
                      ...church,
                      accounts: [
                        ...church.accounts,
                        { id: uid(), purpose: '구제헌금', bank: '우리', number: '0000-000-000000', holder: church.churchName },
                      ],
                    })
                  }
                >
                  + 계좌 추가
                </button>
              </div>
            </section>

            <section className="cd-card dp-vision-card">
              <h3>교회 비전 · 목표 (안쪽 왼쪽)</h3>
              <p className="cd-hint">
                목표 문장에서 <strong>**핵심단어**</strong>처럼 별표 두 개로 감싸면 인쇄 주보에서 손글씨체로 강조됩니다.
              </p>
              <div className="cd-form">
                <label className="cd-field">
                  <span>상단 박스 제목</span>
                  <input
                    value={church.vision.heading}
                    onChange={(e) =>
                      onChangeChurch({ ...church, vision: { ...church.vision, heading: e.target.value } })
                    }
                  />
                </label>
                <label className="cd-field">
                  <span>비전 선언문</span>
                  <textarea
                    rows={3}
                    value={church.vision.intro}
                    onChange={(e) =>
                      onChangeChurch({ ...church, vision: { ...church.vision, intro: e.target.value } })
                    }
                  />
                </label>
                <div className="cd-rows">
                  {church.vision.goals.map((g, idx) => (
                    <div key={idx} className="cd-row-item">
                      <span className="rot-idx">{idx + 1}</span>
                      <input
                        value={g}
                        placeholder="예: 우리 교회는 **예배**하기를 소원합니다."
                        onChange={(e) =>
                          onChangeChurch({
                            ...church,
                            vision: {
                              ...church.vision,
                              goals: church.vision.goals.map((x, i) => (i === idx ? e.target.value : x)),
                            },
                          })
                        }
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() =>
                          onChangeChurch({
                            ...church,
                            vision: {
                              ...church.vision,
                              goals: church.vision.goals.filter((_, i) => i !== idx),
                            },
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn-dashed"
                    onClick={() =>
                      onChangeChurch({
                        ...church,
                        vision: {
                          ...church.vision,
                          goals: [...church.vision.goals, ''],
                        },
                      })
                    }
                  >
                    + 비전 목표 추가
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        <footer className="dp-tip">
          <UiIcon.EditDoc />
          <span>
            팁: 디자인 편집 페이지에서 텍스트 요소를 선택하면 등록한 로테이션 변수들이 <strong>원클릭 삽입 버튼</strong>으로 나타납니다.
          </span>
        </footer>
      </div>
    </div>
  );
}
