import QRCode from 'qrcode';
import type { FitStatus } from './types';

/* ---------- 1. Instant QR Code Cache (generate once per URL+color, 0ms thereafter) ---------- */
const qrCache = new Map<string, string>();
const qrPending = new Map<string, Promise<string>>();

export function getCachedQr(url: string, dark = '#1f2329'): string | undefined {
  return qrCache.get(`${url}|${dark}`);
}

export function loadQrDataUrl(url: string, dark = '#1f2329'): Promise<string> {
  const key = `${url}|${dark}`;
  const hit = qrCache.get(key);
  if (hit) return Promise.resolve(hit);
  const inflight = qrPending.get(key);
  if (inflight) return inflight;

  // Fixed high-res 320px bitmap: crisp for both 4K screen & 300dpi A4 print, zero regen on resize!
  const p = QRCode.toDataURL(url, {
    margin: 1,
    width: 320,
    color: { dark, light: '#ffffff' },
    errorCorrectionLevel: 'M',
  })
    .then((dataUrl) => {
      if (qrCache.size > 80) {
        const oldest = qrCache.keys().next().value;
        if (oldest) qrCache.delete(oldest);
      }
      qrCache.set(key, dataUrl);
      qrPending.delete(key);
      return dataUrl;
    })
    .catch(() => {
      qrPending.delete(key);
      return '';
    });

  qrPending.set(key, p);
  return p;
}

/* ---------- 2. On-Demand Korean Webfont Loader (Google Fonts + Pretendard CDN) ---------- */
const CUSTOM_FONT_STYLESHEETS: Record<string, string> = {
  Pretendard:
    'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
};

const FONT_QUERY: Record<string, string> = {
  // 고딕
  'Noto Sans KR': 'Noto+Sans+KR:wght@400;500;700;900',
  'Nanum Gothic': 'Nanum+Gothic:wght@400;700;800',
  'IBM Plex Sans KR': 'IBM+Plex+Sans+KR:wght@400;500;700',
  'Gowun Dodum': 'Gowun+Dodum',
  'Sunflower': 'Sunflower:wght@300;500;700',
  // 명조
  'Nanum Myeongjo': 'Nanum+Myeongjo:wght@400;700;800',
  'Noto Serif KR': 'Noto+Serif+KR:wght@400;600;700',
  'Gowun Batang': 'Gowun+Batang:wght@400;700',
  'Song Myung': 'Song+Myung',
  'Hahmlet': 'Hahmlet:wght@400;600;700',
  // 캘리 · 손글씨
  'Nanum Brush Script': 'Nanum+Brush+Script',
  'Nanum Pen Script': 'Nanum+Pen+Script',
  'Yeon Sung': 'Yeon+Sung',
  'Dokdo': 'Dokdo',
  'Gaegu': 'Gaegu:wght@400;700',
  'Gamja Flower': 'Gamja+Flower',
  'Dongle': 'Dongle:wght@400;700',
  // 제목 · 포스터
  'Do Hyeon': 'Do+Hyeon',
  'Jua': 'Jua',
  'Black Han Sans': 'Black+Han+Sans',
  'Bagel Fat One': 'Bagel+Fat+One',
  'Gasoek One': 'Gasoek+One',
  'Gugi': 'Gugi',
};

// Preloaded in index.html for instant first paint
const loadedFonts = new Set<string>(['Noto Sans KR', 'Nanum Gothic', 'Nanum Brush Script', 'Nanum Pen Script']);

function injectStylesheet(href: string): void {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export function ensureFontLoaded(fontName: string): void {
  if (!fontName || loadedFonts.has(fontName)) return;
  const customHref = CUSTOM_FONT_STYLESHEETS[fontName];
  if (customHref) {
    loadedFonts.add(fontName);
    injectStylesheet(customHref);
    return;
  }
  const q = FONT_QUERY[fontName];
  if (!q) return;
  loadedFonts.add(fontName);
  injectStylesheet(`https://fonts.googleapis.com/css2?family=${q}&display=swap`);
}

export function ensureFontsForList(fonts: Iterable<string>): void {
  const missingGoogle: string[] = [];
  for (const f of fonts) {
    if (!f || loadedFonts.has(f)) continue;
    const customHref = CUSTOM_FONT_STYLESHEETS[f];
    if (customHref) {
      loadedFonts.add(f);
      injectStylesheet(customHref);
      continue;
    }
    if (FONT_QUERY[f]) {
      loadedFonts.add(f);
      missingGoogle.push(`family=${FONT_QUERY[f]}`);
    }
  }
  if (!missingGoogle.length) return;
  injectStylesheet(`https://fonts.googleapis.com/css2?${missingGoogle.join('&')}&display=swap`);
}

/* ---------- 3. Binary-Search AutoFit Cache (O(log N) layout reads, 66% floor, { over, scale }) ---------- */
const fitSizeCache = new Map<string, { size: number; over: boolean; scale: number }>();

export function computeAutoFit(
  box: HTMLElement,
  inner: HTMLElement,
  baseSize: number,
  autoFit: boolean,
  minScale = 0.66,
  cacheKey?: string,
): FitStatus {
  if (cacheKey) {
    const cached = fitSizeCache.get(cacheKey);
    if (cached) {
      inner.style.fontSize = `${cached.size}pt`;
      return { over: cached.over, scale: cached.scale };
    }
  }

  inner.style.fontSize = `${baseSize}pt`;
  const overflows = () =>
    box.scrollHeight > box.clientHeight + 1.5 || box.scrollWidth > box.clientWidth + 1.5;

  if (!overflows()) {
    if (cacheKey) storeFitCache(cacheKey, baseSize, false, 1);
    return { over: false, scale: 1 };
  }

  if (!autoFit) {
    if (cacheKey) storeFitCache(cacheKey, baseSize, true, 1);
    return { over: true, scale: 1 };
  }

  const clampedMinScale = Math.max(0.4, Math.min(0.98, minScale));
  const minSize = Math.max(4, Math.round(baseSize * clampedMinScale * 10) / 10);

  // First test the 66% floor: if even minSize overflows, stop immediately at minSize and flag over=true!
  inner.style.fontSize = `${minSize}pt`;
  if (overflows()) {
    const floorScale = Math.round((minSize / baseSize) * 100) / 100;
    if (cacheKey) storeFitCache(cacheKey, minSize, true, floorScale);
    return { over: true, scale: floorScale };
  }

  // Binary search in [minSize, baseSize] -> at most 7 layout measurements
  let lo = minSize;
  let hi = baseSize;
  let best = minSize;
  for (let iter = 0; iter < 7; iter++) {
    const mid = Math.round(((lo + hi) / 2) * 10) / 10;
    inner.style.fontSize = `${mid}pt`;
    if (overflows()) {
      hi = mid;
    } else {
      best = mid;
      lo = mid;
    }
  }
  inner.style.fontSize = `${best}pt`;
  const stillOver = overflows();
  const scale = Math.min(1, Math.round((best / baseSize) * 100) / 100);
  if (cacheKey) storeFitCache(cacheKey, best, stillOver, scale);
  return { over: stillOver, scale };
}

function storeFitCache(key: string, size: number, over: boolean, scale: number) {
  if (fitSizeCache.size > 400) fitSizeCache.clear();
  fitSizeCache.set(key, { size, over, scale });
}

export function clearFitCache() {
  fitSizeCache.clear();
}

/* ---------- 4. Lightweight Frame-Time / Latency Telemetry ---------- */
export interface PerfSnapshot {
  fps: number;
  lastFrameMs: number;
  interactionMs: number;
}

type PerfListener = (snap: PerfSnapshot) => void;
const perfListeners = new Set<PerfListener>();
let lastInteractionMs = 0;

export function recordInteractionCost(ms: number) {
  lastInteractionMs = Math.round(ms * 100) / 100;
}

export function subscribePerf(listener: PerfListener): () => void {
  perfListeners.add(listener);
  let rafId = 0;
  let frames = 0;
  let lastTick = performance.now();
  let lastReport = lastTick;
  let maxFrame = 0;

  const loop = (now: number) => {
    const dt = now - lastTick;
    lastTick = now;
    if (dt < 250) {
      frames++;
      if (dt > maxFrame) maxFrame = dt;
    }
    if (now - lastReport >= 500) {
      const fps = Math.min(240, Math.round((frames * 1000) / (now - lastReport)));
      const snap: PerfSnapshot = {
        fps,
        lastFrameMs: Math.round(maxFrame * 10) / 10,
        interactionMs: lastInteractionMs,
      };
      for (const fn of perfListeners) fn(snap);
      frames = 0;
      maxFrame = 0;
      lastReport = now;
    }
    rafId = requestAnimationFrame(loop);
  };

  if (perfListeners.size === 1) {
    rafId = requestAnimationFrame(loop);
  }
  return () => {
    perfListeners.delete(listener);
    if (rafId) cancelAnimationFrame(rafId);
  };
}
