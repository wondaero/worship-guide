import { createEl, formatKoreanDate } from '../store';
import type { StudioDoc } from '../types';
import { DataBlockView } from './DataRenderer';

export function MobilePreviewModal({ doc, onClose }: { doc: StudioDoc; onClose: () => void }) {
  const { data } = doc;
  const primary = doc.palette[0] || '#6f7548';
  const secondary = doc.palette[1] || '#a87d6f';
  const soft = doc.palette[2] || '#f0ebe0';
  const ink = doc.palette[3] || '#2b2a28';

  const makeBlock = (dataKind: Parameters<typeof DataBlockView>[0]['el']['dataKind']) =>
    createEl('data', {
      dataKind,
      color: ink,
      accentColor: primary,
      accent2Color: secondary,
      softColor: soft,
      fontSize: 10.5,
      lineHeight: 1.65,
    });

  return (
    <div className="modal-backdrop center" onPointerDown={onClose}>
      <div className="phone-modal" onPointerDown={(e) => e.stopPropagation()}>
        <div className="phone-modal-bar">
          <span>교인용 모바일 주보 미리보기</span>
          <button type="button" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="phone-bezel">
          <div className="phone-notch" />
          <div className="phone-screen" style={{ background: doc.pages[0]?.bg || '#ffffff', color: ink }}>
            <header className="mob-cover" style={{ borderBottomColor: soft }}>
              <div className="mob-meta">
                <span style={{ background: primary }}>{data.issue}</span>
                <span>{formatKoreanDate(data.date)}</span>
              </div>
              <small>{data.denomination}</small>
              <h3>{data.churchName}</h3>
              <p className="mob-year" style={{ color: primary }}>
                {data.yearTitle}
              </p>
              <p className="mob-verse">{data.coverVerse}</p>
              <span className="mob-ref">{data.coverVerseRef}</span>
            </header>

            <section className="mob-sec">
              <div className="mob-pill" style={{ background: secondary }}>
                예배 순서 · WORSHIP ORDER
              </div>
              <DataBlockView el={makeBlock('services')} data={data} />
            </section>

            {data.message.body.trim() && (
              <section className="mob-sec">
                <div className="mob-pill" style={{ background: primary }}>
                  말씀 에세이 · MESSAGE
                </div>
                <DataBlockView el={makeBlock('essay')} data={data} />
              </section>
            )}

            <section className="mob-sec">
              <div className="mob-pill" style={{ background: primary }}>
                교회소식 · ANNOUNCEMENT
              </div>
              <DataBlockView el={makeBlock('news')} data={data} />
            </section>

            <section className="mob-sec">
              <div className="mob-pill" style={{ background: secondary }}>
                헌금 계좌 안내
              </div>
              <DataBlockView el={makeBlock('accounts')} data={data} />
            </section>

            <section className="mob-sec">
              <div className="mob-pill" style={{ background: secondary }}>
                다음주 섬김 · 예배 시간표
              </div>
              <DataBlockView el={makeBlock('serve-next')} data={data} />
              <div style={{ height: 12 }} />
              <DataBlockView el={makeBlock('worship-times')} data={data} />
            </section>

            <section className="mob-sec">
              <div className="mob-pill" style={{ background: primary }}>
                교회비전 · VISION
              </div>
              <DataBlockView el={makeBlock('vision')} data={data} />
            </section>

            <footer className="mob-foot" style={{ background: soft }}>
              <DataBlockView el={makeBlock('church-info')} data={data} />
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
