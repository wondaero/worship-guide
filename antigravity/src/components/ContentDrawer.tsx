import { useState } from 'react';
import { addDays, uid } from '../store';
import type { BulletinData, OrderRow, ServiceBlock } from '../types';

type ContentTab = 'basic' | 'order' | 'news' | 'serve' | 'essay' | 'church';

const TABS: [ContentTab, string][] = [
  ['basic', '기본·설교'],
  ['order', '예배 순서'],
  ['news', '교회소식'],
  ['serve', '섬김·청소'],
  ['essay', '말씀 에세이'],
  ['church', '교회정보·시간표'],
];

interface ContentDrawerProps {
  data: BulletinData;
  onChange: (next: BulletinData) => void;
  onClose: () => void;
}

export function ContentDrawer({ data, onChange, onClose }: ContentDrawerProps) {
  const [tab, setTab] = useState<ContentTab>('basic');

  const patch = (fn: (draft: BulletinData) => void) => {
    const next = structuredClone(data);
    fn(next);
    onChange(next);
  };

  const advanceNextWeek = () => {
    patch((d) => {
      d.date = addDays(d.date, 7);
      const m = d.issue.match(/^(\d{4})-(\d+)$/);
      if (m) {
        d.issue = `${m[1]}-${String(Number(m[2]) + 1).padStart(2, '0')}`;
      }
    });
  };

  return (
    <div className="modal-backdrop" onPointerDown={onClose}>
      <div className="content-drawer" onPointerDown={(e) => e.stopPropagation()}>
        <header className="cd-head">
          <div>
            <h2>이번 주 주보 내용 입력</h2>
            <p>여기서 수정하면 캔버스의 모든 연동 블록과 표지 정보가 실시간으로 바뀝니다.</p>
          </div>
          <div className="cd-head-actions">
            <button type="button" className="btn-sm" onClick={advanceNextWeek}>
              +7일 다음 주 날짜로
            </button>
            <button type="button" className="cd-close" onClick={onClose} aria-label="닫기">
              ×
            </button>
          </div>
        </header>

        <nav className="cd-tabs">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="cd-body">
          {tab === 'basic' && (
            <div className="cd-form">
              <div className="cd-grid-2">
                <label className="cd-field">
                  <span>주보 날짜</span>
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
              <div className="cd-grid-2">
                <label className="cd-field">
                  <span>설교 시리즈</span>
                  <input
                    type="text"
                    value={data.sermon.series}
                    onChange={(e) => patch((d) => (d.sermon.series = e.target.value))}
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
                <span>설교 제목</span>
                <input
                  type="text"
                  value={data.sermon.title}
                  onChange={(e) => patch((d) => (d.sermon.title = e.target.value))}
                />
              </label>
              <label className="cd-field">
                <span>성경 본문</span>
                <input
                  type="text"
                  value={data.sermon.scripture}
                  onChange={(e) => patch((d) => (d.sermon.scripture = e.target.value))}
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
          )}

          {tab === 'order' && (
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
                      예배 삭제
                    </button>
                  </div>
                  <div className="cd-rows">
                    {sv.rows.map((r: OrderRow, rIdx: number) => (
                      <div key={r.id} className="cd-row-item">
                        {r.kind === 'sermon' ? (
                          <div className="cd-sermon-pill">설교 블록 (기본·설교 탭 자동 연동)</div>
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
                          disabled={rIdx === 0}
                          onClick={() =>
                            patch((d) => {
                              const arr = d.services[sIdx].rows;
                              [arr[rIdx - 1], arr[rIdx]] = [arr[rIdx], arr[rIdx - 1]];
                            })
                          }
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          disabled={rIdx === sv.rows.length - 1}
                          onClick={() =>
                            patch((d) => {
                              const arr = d.services[sIdx].rows;
                              [arr[rIdx + 1], arr[rIdx]] = [arr[rIdx], arr[rIdx + 1]];
                            })
                          }
                        >
                          ↓
                        </button>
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
                + 예배 섹션 추가
              </button>
            </div>
          )}

          {tab === 'news' && (
            <div className="cd-stack">
              <p className="cd-hint">번호 목록을 켜면 한 줄이 한 항목이 되고, &apos;-&apos;로 시작하는 줄은 하위 설명으로 붙습니다.</p>
              {data.news.map((n, idx) => (
                <div key={n.id} className="cd-card">
                  <div className="cd-card-head">
                    <input
                      placeholder="소식 묶음 제목"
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
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => patch((d) => d.news.splice(idx, 1))}
                    >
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
                onClick={() =>
                  patch((d) => d.news.push({ id: uid(), title: '새 소식', body: '', numbered: true }))
                }
              >
                + 교회소식 묶음 추가
              </button>
            </div>
          )}

          {tab === 'serve' && (
            <div className="cd-stack">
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
                        placeholder="담당자"
                        value={p.b}
                        onChange={(e) => patch((d) => (d.serveNext[idx].b = e.target.value))}
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => patch((d) => d.serveNext.splice(idx, 1))}
                      >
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
                  + 섬김 역할 추가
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
                        placeholder="담당 목장/부서"
                        value={c.b}
                        onChange={(e) => patch((d) => (d.cleaning[idx].b = e.target.value))}
                      />
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => patch((d) => d.cleaning.splice(idx, 1))}
                      >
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
                  + 청소 구역 추가
                </button>
              </div>
            </div>
          )}

          {tab === 'essay' && (
            <div className="cd-form">
              <label className="cd-field">
                <span>에세이 제목</span>
                <input
                  type="text"
                  value={data.message.title}
                  onChange={(e) => patch((d) => (d.message.title = e.target.value))}
                />
              </label>
              <label className="cd-field">
                <span>본문 ({data.message.body.length}자 · 줄바꿈으로 문단 구분)</span>
                <textarea
                  rows={14}
                  value={data.message.body}
                  onChange={(e) => patch((d) => (d.message.body = e.target.value))}
                />
              </label>
            </div>
          )}

          {tab === 'church' && (
            <div className="cd-stack">
              <div className="cd-card">
                <h3>교회 기본 정보</h3>
                <div className="cd-grid-2">
                  <label className="cd-field">
                    <span>교회명</span>
                    <input
                      value={data.churchName}
                      onChange={(e) => patch((d) => (d.churchName = e.target.value))}
                    />
                  </label>
                  <label className="cd-field">
                    <span>교단</span>
                    <input
                      value={data.denomination}
                      onChange={(e) => patch((d) => (d.denomination = e.target.value))}
                    />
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
                    <span>모바일 주보 QR 주소</span>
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
                  onClick={() =>
                    patch((d) => d.worshipTimes.push({ id: uid(), name: '', time: '', place: '' }))
                  }
                >
                  + 예배 시간 추가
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
                      <input
                        placeholder="예금주"
                        value={a.holder}
                        onChange={(e) => patch((d) => (d.accounts[idx].holder = e.target.value))}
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
                    patch((d) => d.accounts.push({ id: uid(), purpose: '', bank: '', number: '', holder: '' }))
                  }
                >
                  + 계좌 추가
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
