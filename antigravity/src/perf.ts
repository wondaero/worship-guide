import QRCode from 'qrcode';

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

/* ---------- 2. On-Demand Korean Google Font Loader ---------- */
const FONT_QUERY: Record<string, string> = {
  'Noto Sans KR': 'Noto+Sans+KR:wght@400;500;700;900',
  'Nanum Gothic': 'Nanum+Gothic:wght@400;700;800',
  'Gowun Dodum': 'Gowun+Dodum',
  'Nanum Myeongjo': 'Nanum+Myeongjo:wght@400;700;800',
  'Noto Serif KR': 'Noto+Serif+KR:wght@400;600;700',
  'Gowun Batang': 'Gowun+Batang:wght@400;700',
  'Nanum Brush Script': 'Nanum+Brush+Script',
  'Nanum Pen Script': 'Nanum+Pen+Script',
  'Gaegu': 'Gaegu:wght@400;700',
  'Do Hyeon': 'Do+Hyeon',
};

// Preloaded in index.html for instant first paint
const loadedFonts = new Set<string>(['Noto Sans KR', 'Nanum Gothic', 'Nanum Brush Script', 'Nanum Pen Script']);

export function ensureFontLoaded(fontName: string): void {
  if (!fontName || loadedFonts.has(fontName)) return;
  const q = FONT_QUERY[fontName];
  if (!q) return;
  loadedFonts.add(fontName);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${q}&display=swap`;
  document.head.appendChild(link);
}

export function ensureFontsForList(fonts: Iterable<string>): void {
  const missing: string[] = [];
  for (const f of fonts) {
    if (f && !loadedFonts.has(f) && FONT_QUERY[f]) {
      loadedFonts.add(f);
      missing.push(`family=${FONT_QUERY[f]}`);
    }
  }
  if (!missing.length) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${missing.join('&')}&display=swap`;
  document.head.appendChild(link);
}

/* ---------- 3. Binary-Search AutoFit Cache (O(log N) layout reads, cached by signature) ---------- */
const fitSizeCache = new Map<string, { size: number; over: boolean }>();

export function computeAutoFit(
  box: HTMLElement,
  inner: HTMLElement,
  baseSize: number,
  autoFit: boolean,
  cacheKey: string,
): boolean {
  const cached = fitSizeCache.get(cacheKey);
  if (cached) {
    inner.style.fontSize = `${cached.size}pt`;
    return cached.over;
  }

  inner.style.fontSize = `${baseSize}pt`;
  const overflows = () =>
    box.scrollHeight > box.clientHeight + 1.5 || box.scrollWidth > box.clientWidth + 1.5;

  if (!overflows()) {
    storeFitCache(cacheKey, baseSize, false);
    return false;
  }

  if (!autoFit) {
    storeFitCache(cacheKey, baseSize, true);
    return true;
  }

  // Binary search in [5pt, baseSize] -> at most 6 layout measurements instead of 60!
  let lo = 5;
  let hi = baseSize;
  let best = 5;
  for (let iter = 0; iter < 6; iter++) {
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
  storeFitCache(cacheKey, best, stillOver);
  return stillOver;
}

function storeFitCache(key: string, size: number, over: boolean) {
  if (fitSizeCache.size > 400) fitSizeCache.clear();
  fitSizeCache.set(key, { size, over });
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
