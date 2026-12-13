import { Sheet, foldsOf } from './render';
import { currentBulletin, currentDesign, fmtDateLong, update, useProject } from './store';

export function Print() {
  const p = useProject();
  const b = currentBulletin(p);
  const d = currentDesign(p);
  const pr = p.print;
  const setPr = (patch: Partial<typeof pr>, key: string) => update((pp) => ({ ...pp, print: { ...pp.print, ...patch } }), `print:${key}`);
  return (
    <div className="print">
      <div className="print-bar no-print">
        <div>
          <h2>{fmtDateLong(b.date)} 인쇄</h2>
          <p className="hint">
            프린터 설정: 용지 A4 · 가로 · 배율 100%(실제 크기) · 여백 없음 · 배경 그래픽 켜기 · 양면은 "짧은 쪽으로 넘기기"
          </p>
        </div>
        <div className="print-ctl">
          <label className="f">
            <span>뒷면 좌우 보정 (mm)</span>
            <input type="number" step={0.5} value={pr.offsetX} onChange={(e) => setPr({ offsetX: +e.target.value }, 'x')} />
          </label>
          <label className="f">
            <span>뒷면 상하 보정 (mm)</span>
            <input type="number" step={0.5} value={pr.offsetY} onChange={(e) => setPr({ offsetY: +e.target.value }, 'y')} />
          </label>
          <label className="f">
            <span>프린터 여백 표시 (mm)</span>
            <input type="number" step={0.5} min={0} value={pr.safe} onChange={(e) => setPr({ safe: Math.max(0, +e.target.value) }, 's')} />
          </label>
          <button className="primary big" onClick={() => window.print()}>인쇄 / PDF</button>
        </div>
      </div>
      <div className="print-pages">
        {(['outside', 'inside'] as const).map((sd) => (
          <div key={sd} className="page">
            <span className="lbl no-print">{sd === 'outside' ? '1쪽 · 바깥면' : '2쪽 · 안쪽면 (뒷면)'}</span>
            <div className="page-paper">
              <Sheet
                design={d}
                side={sd}
                b={b}
                c={p.church}
                style={sd === 'inside' && (pr.offsetX || pr.offsetY) ? { transform: `translate(${pr.offsetX}mm, ${pr.offsetY}mm)` } : undefined}
              >
                {foldsOf(d, sd).map((f) => <div key={f} className="g-fold screen-only" style={{ left: `${f}mm` }} />)}
                {pr.safe > 0 && <div className="g-safe screen-only" style={{ inset: `${pr.safe}mm` }} />}
              </Sheet>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
