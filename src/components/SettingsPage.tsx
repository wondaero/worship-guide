import { useState } from 'react';
import { useDb, update, resetDb, uid } from '../store';
import type { HeadingKey, Settings } from '../types';
import { AdminBar } from './Admin';
import { Area, Field, ListEditor, Text, readImage } from './fields';

const HEADING_LABELS: Record<HeadingKey, string> = {
  worship: '예배 안내',
  notice: '다음주 섬김안내',
  service: '청소 안내',
  announce: '교회소식',
  vision: '교회비전',
  order: '예배 순서',
  message: '말씀 에세이',
};

export function SettingsPage() {
  const db = useDb();
  const s = db.settings;
  const set = (fn: (s: Settings) => void) => update((d) => fn(d.settings));
  const [armed, setArmed] = useState(false);
  const sum = s.print.outer.reduce((a, c) => a + c, 0);

  return (
    <div className="admin">
      <AdminBar />
      <div className="settings">
        <p className="hint">여기는 가끔 바뀌는 내용입니다. 바꾸면 모든 주보에 반영됩니다.</p>

        <section className="card">
          <h2>앞표지</h2>
          <div className="form">
            <Field label="올해 주제">
              <Text value={s.yearTitle} onChange={(v) => set((x) => (x.yearTitle = v))} />
            </Field>
            <Field label="주제 앞 문구">
              <Text value={s.yearLead} onChange={(v) => set((x) => (x.yearLead = v))} />
            </Field>
            <Field label="표지 말씀 (이미지가 없을 때 글자로 표시)" wide>
              <Area value={s.coverVerse} onChange={(v) => set((x) => (x.coverVerse = v))} />
            </Field>
            <Field label="장절">
              <Text value={s.coverVerseRef} onChange={(v) => set((x) => (x.coverVerseRef = v))} />
            </Field>
            <Field label="붓글씨 이미지 (투명 배경 PNG 권장)">
              <div className="imgrow">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const url = await readImage(f, 1400, f.type === 'image/png' ? 'image/png' : 'image/jpeg');
                      set((x) => (x.coverImage = url));
                    }
                    e.target.value = '';
                  }}
                />
                {s.coverImage && <button onClick={() => set((x) => (x.coverImage = ''))}>이미지 빼기</button>}
              </div>
            </Field>
          </div>
        </section>

        <section className="card">
          <h2>교회 정보</h2>
          <div className="form">
            <Field label="교회 이름">
              <Text value={s.churchName} onChange={(v) => set((x) => (x.churchName = v))} />
            </Field>
            <Field label="교단">
              <Text value={s.denomination} onChange={(v) => set((x) => (x.denomination = v))} />
            </Field>
            <Field label="주소" wide>
              <Text value={s.address} onChange={(v) => set((x) => (x.address = v))} />
            </Field>
            <Field label="홈페이지">
              <Text value={s.website} onChange={(v) => set((x) => (x.website = v))} />
            </Field>
            <Field label="팩스">
              <Text value={s.fax} onChange={(v) => set((x) => (x.fax = v))} />
            </Field>
          </div>
          <h3 className="sub-h">교역자</h3>
          <ListEditor
            items={s.staff}
            onChange={(v) => set((x) => (x.staff = v))}
            make={() => ({ id: uid(), role: '', name: '', phone: '' })}
            addLabel="교역자 추가"
            render={(p, sp) => (
              <>
                <input aria-label="직분" placeholder="직분" value={p.role} onChange={(e) => sp({ role: e.target.value })} />
                <input aria-label="이름" placeholder="이름" value={p.name} onChange={(e) => sp({ name: e.target.value })} />
                <input aria-label="전화" placeholder="전화" value={p.phone} onChange={(e) => sp({ phone: e.target.value })} />
              </>
            )}
          />
          <h3 className="sub-h">표지 QR</h3>
          <p className="hint">주소를 비우면 모바일 주보 주소가 들어갑니다. 교인 화면에서는 버튼으로 보입니다.</p>
          <ListEditor
            items={s.links}
            onChange={(v) => set((x) => (x.links = v))}
            make={() => ({ id: uid(), label: '', url: '' })}
            addLabel="QR 추가"
            render={(l, sp) => (
              <>
                <input aria-label="이름" placeholder="이름 (예: 유튜브)" value={l.label} onChange={(e) => sp({ label: e.target.value })} />
                <input aria-label="주소" placeholder="https://… (비우면 모바일 주보)" value={l.url} onChange={(e) => sp({ url: e.target.value })} />
              </>
            )}
          />
          <div className="form">
            <Field label="모바일 주보 주소 (비우면 현재 주소)" wide>
              <Text value={s.publicUrl} onChange={(v) => set((x) => (x.publicUrl = v))} placeholder="https://..." />
            </Field>
          </div>
        </section>

        <section className="card">
          <h2>교회비전</h2>
          <div className="form">
            <Field label="머리말">
              <Text value={s.vision.heading} onChange={(v) => set((x) => (x.vision.heading = v))} />
            </Field>
            <Field label="소개 문단" wide>
              <Area rows={4} value={s.vision.intro} onChange={(v) => set((x) => (x.vision.intro = v))} />
            </Field>
            <Field label="목표 (빈 줄로 구분 · 둘째 줄부터 손글씨)" wide>
              <Area rows={12} value={s.vision.goals} onChange={(v) => set((x) => (x.vision.goals = v))} />
            </Field>
          </div>
        </section>

        <section className="card">
          <h2>예배 안내 시간표</h2>
          <ListEditor
            items={s.worshipTimes}
            onChange={(v) => set((x) => (x.worshipTimes = v))}
            make={() => ({ id: uid(), name: '', time: '', place: '' })}
            addLabel="예배 추가"
            render={(w, sp) => (
              <>
                <input aria-label="이름" placeholder="이름" value={w.name} onChange={(e) => sp({ name: e.target.value })} />
                <input aria-label="시간" placeholder="시간" value={w.time} onChange={(e) => sp({ time: e.target.value })} />
                <input aria-label="장소" placeholder="장소" value={w.place} onChange={(e) => sp({ place: e.target.value })} />
              </>
            )}
          />
          <div className="form">
            <Field label="예배 순서 표어" wide>
              <Text value={s.orderMotto} onChange={(v) => set((x) => (x.orderMotto = v))} />
            </Field>
          </div>
        </section>

        <section className="card">
          <h2>통장 안내</h2>
          <ListEditor
            items={s.accounts}
            onChange={(v) => set((x) => (x.accounts = v))}
            make={() => ({ id: uid(), purpose: '', bank: '', number: '', holder: '' })}
            addLabel="통장 추가"
            render={(a, sp) => (
              <>
                <input aria-label="용도" placeholder="용도" value={a.purpose} onChange={(e) => sp({ purpose: e.target.value })} />
                <input aria-label="은행" placeholder="은행" value={a.bank} onChange={(e) => sp({ bank: e.target.value })} />
                <input aria-label="계좌번호" placeholder="계좌번호" value={a.number} onChange={(e) => sp({ number: e.target.value })} />
                <input aria-label="예금주" placeholder="예금주" value={a.holder} onChange={(e) => sp({ holder: e.target.value })} />
              </>
            )}
          />
        </section>

        <section className="card">
          <h2>영역 제목</h2>
          <div className="form">
            {(Object.keys(HEADING_LABELS) as HeadingKey[]).map((k) => (
              <Field key={k} label={HEADING_LABELS[k]}>
                <div className="pair">
                  <input aria-label="한글" value={s.headings[k].ko} onChange={(e) => set((x) => (x.headings[k].ko = e.target.value))} />
                  <input aria-label="영문" value={s.headings[k].en} onChange={(e) => set((x) => (x.headings[k].en = e.target.value))} />
                </div>
              </Field>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>3단 접지 칸 폭</h2>
          <p className="hint">바깥면 기준 왼쪽부터입니다. 접혀 들어가는 칸(예배 안내 면)은 보통 1~3mm 좁게 잡습니다. 안쪽면은 자동으로 거꾸로 배치됩니다.</p>
          <div className="form">
            {['접혀 들어가는 칸', '뒷표지', '앞표지'].map((l, i) => (
              <Field key={l} label={`${l} (mm)`}>
                <input type="number" step={0.5} value={s.print.outer[i]} onChange={(e) => set((x) => (x.print.outer[i] = +e.target.value || 0))} />
              </Field>
            ))}
          </div>
          <p className={sum === 297 ? 'hint' : 'warn'}>
            합계 {sum}mm {sum === 297 ? '(A4 가로 폭과 일치)' : '— A4 가로 폭 297mm와 맞지 않습니다'}
          </p>
        </section>

        <section className="card">
          <h2>데이터</h2>
          <p className="hint">지금 버전(MVP)은 데이터를 이 브라우저에만 저장합니다. 다른 기기의 교인에게 보이려면 서버 저장(Supabase)을 연결해야 합니다.</p>
          <button className={armed ? 'danger' : ''} onClick={() => (armed ? (resetDb(), setArmed(false)) : setArmed(true))} onBlur={() => setArmed(false)}>
            {armed ? '한 번 더 누르면 모든 데이터가 샘플로 돌아갑니다' : '샘플 데이터로 초기화'}
          </button>
        </section>
      </div>
    </div>
  );
}
