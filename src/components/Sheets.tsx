import type { Bulletin, Settings, Theme } from '../types';
import { Announce, Cover, Guide, Message, Order, Panel, Vision, themeVars } from './Blocks';
import { FreeSheet } from './free';

interface Props {
  b: Bulletin;
  theme: Theme;
  settings: Settings;
  qrUrl: string;
}

/**
 * A4 가로 3단 접지
 *   바깥면: [접는 면: 예배안내·섬김·청소] [뒷표지: 교회소식] [앞표지]
 *   안쪽면: [교회비전] [예배 순서] [말씀 에세이]  ← 바깥면 폭을 거꾸로
 */
export function Sheets({ b, theme, settings: s, qrUrl }: Props) {
  const p = s.print;
  const outer = p.outer;
  const inner = [...outer].reverse();
  const cls = `sheet${p.guides ? ' guides' : ''}`;
  const tv = themeVars(theme);
  const safe = p.guides && p.safe ? <div className="safe" style={{ inset: `${p.safe}mm` }} /> : null;

  if (theme.layout === 'free' && theme.free) {
    const ctx = { b, s, theme, qrBase: qrUrl };
    return (
      <div className="sheets">
        <div className={cls} style={tv}>
          <div className="free-layer">
            <FreeSheet els={theme.free.front} ctx={ctx} />
          </div>
          {safe}
        </div>
        <div className={cls} style={tv}>
          <div className="free-layer" style={{ transform: `translate(${p.offsetX}mm, ${p.offsetY}mm)` }}>
            <FreeSheet els={theme.free.back} ctx={ctx} />
          </div>
          {safe}
        </div>
      </div>
    );
  }

  return (
    <div className="sheets">
      <div className={cls} style={tv}>
        <div className="sheet-row">
          <Panel w={outer[0]} sec="guide" theme={theme}>
            <Guide b={b} s={s} />
          </Panel>
          <Panel w={outer[1]} sec="announce" theme={theme}>
            <Announce b={b} s={s} />
          </Panel>
          <Panel w={outer[2]} sec="cover" theme={theme}>
            <Cover b={b} s={s} qrBase={qrUrl} />
          </Panel>
        </div>
        {safe}
      </div>
      <div className={cls} style={tv}>
        <div className="sheet-row" style={{ transform: `translate(${p.offsetX}mm, ${p.offsetY}mm)` }}>
          <Panel w={inner[0]} sec="vision" theme={theme}>
            <Vision s={s} />
          </Panel>
          <Panel w={inner[1]} sec="order" theme={theme}>
            <Order b={b} s={s} />
          </Panel>
          <Panel w={inner[2]} sec="message" theme={theme}>
            <Message b={b} s={s} />
          </Panel>
        </div>
        {safe}
      </div>
    </div>
  );
}
