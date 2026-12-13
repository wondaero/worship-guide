import { AdminBar } from './Admin';

const D = Array.from({ length: 16 }, (_, i) => i); // 0~15mm

/** 가장자리에서 d mm 떨어진 선들. 인쇄물에서 처음 보이는 숫자 = 프린터 여백 */
function Ruler({ edge }: { edge: 'top' | 'bottom' | 'left' | 'right' }) {
  const horiz = edge === 'top' || edge === 'bottom';
  return (
    <div className={`ruler r-${edge}`}>
      {D.map((d) => (
        // 계단식: 선 길이를 3mm씩 늘려 숫자가 겹치지 않게
        <div key={d} className={`tick${d % 5 === 0 ? ' major' : ''}`} style={horiz ? { [edge]: `${d}mm`, width: `${8 + d * 3}mm` } : { [edge]: `${d}mm`, height: `${8 + d * 3}mm` }}>
          <span>{d}</span>
        </div>
      ))}
    </div>
  );
}

function Cross() {
  const t = Array.from({ length: 21 }, (_, i) => i - 10); // -10~+10mm
  return (
    <div className="cross">
      <div className="cx" />
      <div className="cy" />
      {t.map((v) => (
        <div key={`x${v}`} className={`ct-x${v % 5 === 0 ? ' major' : ''}`} style={{ left: `calc(50% + ${v}mm)` }} />
      ))}
      {t.map((v) => (
        <div key={`y${v}`} className={`ct-y${v % 5 === 0 ? ' major' : ''}`} style={{ top: `calc(50% + ${v}mm)` }} />
      ))}
    </div>
  );
}

function TestSheet({ side }: { side: string }) {
  return (
    <div className="sheet test">
      {(['top', 'bottom', 'left', 'right'] as const).map((e) => (
        <Ruler key={e} edge={e} />
      ))}
      <Cross />
      <div className="test-note">
        <b>{side}</b>
        <p>네 가장자리 눈금에서 처음으로 온전히 찍힌 숫자가 그쪽 여백(mm)입니다.</p>
        <p>양면 인쇄 후 빛에 비춰 가운데 십자가 얼마나 어긋났는지 보세요. 눈금 한 칸 = 1mm.</p>
      </div>
    </div>
  );
}

export function PrintTest() {
  return (
    <div className="printpage">
      <AdminBar />
      <div className="ptools no-print">
        <div>
          <h1>프린터 여백 측정</h1>
          <p className="hint">
            주보와 같은 설정(A4 · 가로 · 배율 100% · 여백 없음 · 양면 짧은 쪽 넘기기)으로 이 두 장을 인쇄하세요. 결과를 인쇄 화면의 "프린터 여백", "뒷면 좌우/상하"에 넣으면 됩니다.
          </p>
        </div>
        <button className="primary" onClick={() => window.print()}>
          인쇄
        </button>
      </div>
      <div className="print-area">
        <div className="sheets">
          <TestSheet side="앞면" />
          <TestSheet side="뒷면" />
        </div>
      </div>
    </div>
  );
}
