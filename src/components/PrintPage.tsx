import { useState } from 'react';
import { useDb, update, viewerBaseUrl, formatDate } from '../store';
import { AdminBar } from './Admin';
import { Sheets } from './Sheets';

export function PrintPage({ id }: { id: string }) {
  const db = useDb();
  const b = db.bulletins.find((x) => x.id === id);
  const [blocked, setBlocked] = useState(false);
  if (!b) return <p className="pad">주보를 찾을 수 없습니다. <a href="#admin">목록으로</a></p>;
  const theme = db.themes.find((t) => t.id === b.themeId) ?? db.themes[0];
  const p = db.settings.print;
  const setP = (patch: Partial<typeof p>) => update((d) => Object.assign(d.settings.print, patch));

  const doPrint = () => {
    try {
      window.print();
    } catch {
      setBlocked(true);
    }
  };

  return (
    <div className="printpage">
      <AdminBar>
        <a href={`#edit-${b.id}`}>편집</a>
      </AdminBar>
      <div className="ptools no-print">
        <div>
          <h1>{formatDate(b.date)} 인쇄</h1>
          <p className="hint">
            프린터 설정: 용지 A4 · 방향 가로 · 배율 100%(실제 크기) · 여백 없음 · 배경 그래픽 켜기 · 양면 인쇄는 "짧은 쪽으로 넘기기"
          </p>
          <p className="hint">
            프린터 여백과 앞뒷면 어긋남은 <a href="#print-test">측정 페이지</a>를 한 번 인쇄하면 알 수 있습니다.
          </p>
          {blocked && <p className="warn">이 화면에서는 인쇄 창을 열 수 없습니다. 브라우저 메뉴에서 인쇄(Ctrl+P)를 눌러 주세요.</p>}
        </div>
        <div className="ptools-r">
          <label className="mini">
            뒷면 좌우(mm)
            <input type="number" step={0.5} value={p.offsetX} onChange={(e) => setP({ offsetX: +e.target.value || 0 })} />
          </label>
          <label className="mini">
            뒷면 상하(mm)
            <input type="number" step={0.5} value={p.offsetY} onChange={(e) => setP({ offsetY: +e.target.value || 0 })} />
          </label>
          <label className="mini">
            프린터 여백(mm)
            <input type="number" step={0.5} min={0} value={p.safe ?? 0} onChange={(e) => setP({ safe: +e.target.value || 0 })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={p.guides} onChange={(e) => setP({ guides: e.target.checked })} />
            접는 선 표시(화면만)
          </label>
          <button className="primary" onClick={doPrint}>
            인쇄
          </button>
        </div>
      </div>
      <div className="print-area">
        <Sheets b={b} theme={theme} settings={db.settings} qrUrl={viewerBaseUrl(db)} />
      </div>
    </div>
  );
}
