import type { Theme } from './types';

/** 인쇄용 이미지 줄이기: A4 가로 297mm 기준 2480px ≈ 212dpi. 투명 PNG는 PNG 유지 */
export async function readImage(file: File, maxW = 2480): Promise<string> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml') return src;
  const img = await loadImg(src);
  const k = Math.min(1, maxW / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, c.width, c.height);
  if (file.type === 'image/png' && hasAlpha(g, c.width, c.height)) return c.toDataURL('image/png');
  return c.toDataURL('image/jpeg', 0.86);
}

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

function hasAlpha(g: CanvasRenderingContext2D, w: number, h: number) {
  const d = g.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) return true;
  return false;
}

export const bytesOf = (dataUrl: string) => Math.round((dataUrl.length * 3) / 4);
export const fmtBytes = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1e3))}KB`);

/* ---------------- 색 ---------------- */

type RGB = [number, number, number];
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export const toRgb = (h: string): RGB => {
  const m = h.replace('#', '');
  const v = m.length === 3 ? m.split('').map((x) => x + x).join('') : m;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};
const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(toRgb(a)), lum(toRgb(b))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const sat = ([r, g, b]: RGB) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 이미지(또는 그 일부)에서 대표색 뽑기: 축소 → 양자화 → 빈도 + 간단한 k-평균 다듬기 */
export async function extractPalette(src: string, k = 6, region?: { x: number; y: number; w: number; h: number }): Promise<string[]> {
  const img = await loadImg(src);
  const W = 96, H = Math.max(1, Math.round((96 * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, W, H);
  const r = region ?? { x: 0, y: 0, w: 1, h: 1 };
  const d = g.getImageData(Math.floor(r.x * W), Math.floor(r.y * H), Math.max(1, Math.floor(r.w * W)), Math.max(1, Math.floor(r.h * H))).data;
  const bins = new Map<number, { n: number; s: RGB }>();
  const px: RGB[] = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const p: RGB = [d[i], d[i + 1], d[i + 2]];
    px.push(p);
    const key = ((p[0] >> 4) << 8) | ((p[1] >> 4) << 4) | (p[2] >> 4);
    const b = bins.get(key) ?? { n: 0, s: [0, 0, 0] as RGB };
    b.n++;
    b.s = [b.s[0] + p[0], b.s[1] + p[1], b.s[2] + p[2]];
    bins.set(key, b);
  }
  // 빈도 높은 순으로, 서로 충분히 다른 색만 시작점으로
  const seeds: RGB[] = [];
  for (const b of [...bins.values()].sort((x, y) => y.n - x.n)) {
    const c0: RGB = [b.s[0] / b.n, b.s[1] / b.n, b.s[2] / b.n];
    if (seeds.every((s) => dist(s, c0) > 48)) seeds.push(c0);
    if (seeds.length >= k) break;
  }
  // k-평균 4회
  let cs = seeds;
  for (let it = 0; it < 4; it++) {
    const acc = cs.map(() => ({ n: 0, s: [0, 0, 0] as RGB }));
    for (const p of px) {
      let bi = 0, bd = Infinity;
      cs.forEach((cc, i) => {
        const dd = dist(cc, p);
        if (dd < bd) (bd = dd), (bi = i);
      });
      const a = acc[bi];
      a.n++;
      a.s = [a.s[0] + p[0], a.s[1] + p[1], a.s[2] + p[2]];
    }
    cs = acc.map((a, i) => (a.n ? ([a.s[0] / a.n, a.s[1] / a.n, a.s[2] / a.n] as RGB) : cs[i]));
  }
  return cs.map(hex);
}

/** 대표색으로 테마 제안: 종이=가장 밝은 색, 글자=가장 어두운 색(대비 7 이상 보장), 강조=채도 높은 색 */
export function suggestTheme(colors: string[]): Pick<Theme, 'paper' | 'ink' | 'accent' | 'accent2' | 'soft'> {
  const rgb = colors.map(toRgb);
  const byL = [...rgb].sort((a, b) => lum(b) - lum(a));
  let paper = byL[0];
  if (lum(paper) < 0.75) paper = mix(paper, [255, 255, 255], 0.85);
  let ink = byL[byL.length - 1];
  for (let i = 0; i < 8 && contrast(hex(ink), hex(paper)) < 7; i++) ink = mix(ink, [0, 0, 0], 0.35);
  const mid = rgb
    .filter((c) => lum(c) < 0.6 && lum(c) > 0.03)
    .sort((a, b) => sat(b) - sat(a));
  let accent = mid[0] ?? mix(ink, paper, 0.3);
  for (let i = 0; i < 8 && contrast(hex(accent), '#ffffff') < 4.2; i++) accent = mix(accent, [0, 0, 0], 0.18);
  let accent2 = mid.find((c) => dist(c, accent) > 60) ?? mix(accent, [200, 140, 60], 0.5);
  for (let i = 0; i < 8 && contrast(hex(accent2), hex(paper)) < 3; i++) accent2 = mix(accent2, [0, 0, 0], 0.18);
  const soft = mix(accent, paper, 0.86);
  return { paper: hex(paper), ink: hex(ink), accent: hex(accent), accent2: hex(accent2), soft: hex(soft) };
}

/** 이미지의 한 점 색 (비율 좌표) */
export async function sampleAt(src: string, rx: number, ry: number): Promise<string> {
  const img = await loadImg(src);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 297;
  c.height = img.naturalHeight || 210;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  const x = Math.min(c.width - 2, Math.max(1, Math.round(rx * c.width)));
  const y = Math.min(c.height - 2, Math.max(1, Math.round(ry * c.height)));
  const d = g.getImageData(x - 1, y - 1, 3, 3).data;
  let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) (r += d[i]), (gg += d[i + 1]), (b += d[i + 2]);
  return hex([r / 9, gg / 9, b / 9]);
}
