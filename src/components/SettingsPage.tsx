import { useState } from 'react';
import { useDb, update, resetDb } from '../store';
import type { Settings } from '../types';
import { AdminBar } from './Admin';
import { Area, Field, Text } from './fields';

export function SettingsPage() {
  const db = useDb();
  const s = db.settings;
  const set = (patch: Partial<Settings>) => update((d) => Object.assign(d.settings, patch));
  const [armed, setArmed] = useState(false);
  const sum = s.print.outer.reduce((a, c) => a + c, 0);
  const setW = (i: number, v: number) =>
    update((d) => {
      d.settings.print.outer[i] = v;
    });

  return (
    <div className="admin">
      <AdminBar />
      <div className="settings">
        <section className="card">
          <h2>교회 정보</h2>
          <div className="form">
            <Field label="교회 이름">
              <Text value={s.churchName} onChange={(v) => set({ churchName: v })} />
            </Field>
            <Field label="영문 이름">
              <Text value={s.churchNameEn} onChange={(v) => set({ churchNameEn: v })} />
            </Field>
            <Field label="올해 표어">
              <Text value={s.motto} onChange={(v) => set({ motto: v })} />
            </Field>
            <Field label="표어 말씀">
              <Text value={s.mottoVerse} onChange={(v) => set({ mottoVerse: v })} />
            </Field>
            <Field label="담임목사">
              <Text value={s.pastor} onChange={(v) => set({ pastor: v })} />
            </Field>
            <Field label="전화">
              <Text value={s.phone} onChange={(v) => set({ phone: v })} />
            </Field>
            <Field label="주소" wide>
              <Text value={s.address} onChange={(v) => set({ address: v })} />
            </Field>
            <Field label="예배 시간 (한 줄에 하나)" wide>
              <Area rows={4} value={s.worshipTimes} onChange={(v) => set({ worshipTimes: v })} />
            </Field>
            <Field label="교인용 주소 (QR에 들어감, 비우면 현재 주소)" wide>
              <Text value={s.publicUrl} onChange={(v) => set({ publicUrl: v })} placeholder="https://..." />
            </Field>
          </div>
        </section>

        <section className="card">
          <h2>3단 접지 칸 폭</h2>
          <p className="hint">
            바깥면 기준 왼쪽부터 입력합니다. 접혀 들어가는 칸(교회 소식 면)은 보통 1~3mm 좁게 잡습니다. 안쪽면은 자동으로 거꾸로 배치됩니다.
          </p>
          <div className="form">
            {['접혀 들어가는 칸', '뒷표지', '앞표지'].map((l, i) => (
              <Field key={l} label={`${l} (mm)`}>
                <input type="number" step={0.5} value={s.print.outer[i]} onChange={(e) => setW(i, +e.target.value || 0)} />
              </Field>
            ))}
          </div>
          <p className={sum === 297 ? 'hint' : 'warn'}>합계 {sum}mm {sum === 297 ? '(A4 가로 폭과 일치)' : '— A4 가로 폭 297mm와 맞지 않습니다'}</p>
        </section>

        <section className="card">
          <h2>데이터</h2>
          <p className="hint">
            지금 버전(MVP)은 데이터를 이 브라우저에만 저장합니다. 다른 기기의 교인에게 보이려면 다음 단계에서 서버 저장(Supabase)을 연결해야 합니다.
          </p>
          <button className={armed ? 'danger' : ''} onClick={() => (armed ? (resetDb(), setArmed(false)) : setArmed(true))} onBlur={() => setArmed(false)}>
            {armed ? '한 번 더 누르면 모든 데이터가 샘플로 돌아갑니다' : '샘플 데이터로 초기화'}
          </button>
        </section>
      </div>
    </div>
  );
}
