/* 견본 배경·스킨 그림.
 * 실제로는 미리캔버스 등에서 만든 이미지를 넣는 자리다. 여기 그림은 그 흐름을 보여 주는 견본이며
 * 글자가 들어갈 자리는 비워 두었다. (단위: mm, 297×210 = A4 가로)
 */

const svg = (w: number, h: number, body: string, vb = `0 0 ${w} ${h}`) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${body}</svg>`,
  )}`;

const grain = (id: string, op = 0.05) => `
  <filter id="${id}" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/>
    <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.2  0 0 0 ${op} 0"/>
  </filter>`;

/** 올리브 가지 (원점 기준, 오른쪽으로 뻗음) */
const sprig = (color: string, scale = 1, flip = false) => {
  const leaves = [
    [6, -2.2, -28], [11, 2.2, 32], [16, -2.4, -24], [21, 2.3, 30], [26, -2, -20], [30.5, 1.8, 26],
  ]
    .map(
      ([x, y, r]) =>
        `<ellipse cx="${x}" cy="${y}" rx="3.1" ry="1.05" transform="rotate(${r} ${x} ${y})" fill="${color}"/>`,
    )
    .join('');
  return `<g transform="scale(${flip ? -scale : scale} ${scale})"><path d="M0 0 Q 17 -1.5 34 0.5" stroke="${color}" stroke-width="0.45" fill="none"/>${leaves}<circle cx="34.5" cy="0.6" r="1.1" fill="${color}"/></g>`;
};

/* ---------------- 견본 1: 들녘 (연중) ---------------- */

export const FIELD_OUTSIDE = svg(
  297,
  210,
  `<defs>${grain('g1')}
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef0e6"/><stop offset="0.55" stop-color="#f6efdf"/><stop offset="1" stop-color="#f3e3c4"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff6dc"/><stop offset="0.55" stop-color="#f6dca2"/><stop offset="1" stop-color="#f6dca2" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c39a"/><stop offset="1" stop-color="#a3ae80"/></linearGradient>
    <linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d9a66"/><stop offset="1" stop-color="#76834f"/></linearGradient>
    <linearGradient id="h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f6c3d"/><stop offset="1" stop-color="#47522c"/></linearGradient>
  </defs>
  <rect width="297" height="210" fill="#faf7f0"/>
  <rect width="297" height="210" filter="url(#g1)"/>
  <!-- 접는면·뒷표지: 옅은 수채 얼룩과 잎 -->
  <ellipse cx="8" cy="206" rx="40" ry="18" fill="#a3ae80" opacity="0.13"/>
  <ellipse cx="190" cy="4" rx="30" ry="10" fill="#c9a66b" opacity="0.10"/>
  <g transform="translate(180 202) rotate(-160)" opacity="0.5">${sprig('#8d9a66', 0.55)}</g>
  <!-- 앞표지 -->
  <rect x="197" width="100" height="210" fill="url(#sky)"/>
  <circle cx="262" cy="150" r="26" fill="url(#sun)"/>
  <circle cx="262" cy="150" r="9.5" fill="#fbe7b5"/>
  <path d="M197 158 C 218 146 236 150 252 156 C 268 162 283 150 297 146 L297 210 L197 210 Z" fill="url(#h1)"/>
  <path d="M197 172 C 214 163 230 166 246 172 C 264 179 280 168 297 163 L297 210 L197 210 Z" fill="url(#h2)"/>
  <path d="M197 186 C 216 178 236 182 254 188 C 272 194 286 186 297 182 L297 210 L197 210 Z" fill="url(#h3)"/>
  <path d="M231 142 q2 -1.6 4 0 q2 -1.6 4 0" stroke="#6b5b3e" stroke-width="0.4" fill="none"/>
  <path d="M241 136 q1.6 -1.3 3.2 0 q1.6 -1.3 3.2 0" stroke="#6b5b3e" stroke-width="0.35" fill="none"/>
  <g transform="translate(240 16)">${sprig('#7d8a55', 0.5, true)}</g>
  <g transform="translate(254 16)">${sprig('#7d8a55', 0.5)}</g>
  <rect x="197" width="100" height="210" filter="url(#g1)"/>`,
);

export const FIELD_INSIDE = svg(
  297,
  210,
  `<defs>${grain('g2')}</defs>
  <rect width="297" height="210" fill="#faf7f0"/>
  <rect width="297" height="210" filter="url(#g2)"/>
  <ellipse cx="292" cy="205" rx="44" ry="20" fill="#a3ae80" opacity="0.12"/>
  <ellipse cx="4" cy="4" rx="30" ry="12" fill="#c9a66b" opacity="0.10"/>
  <g transform="translate(286 196) rotate(200)" opacity="0.35">${sprig('#76834f', 1.1)}</g>
  <g transform="translate(50 8.5)" opacity="0.8">${sprig('#8d9a66', 0.22, true)}${sprig('#8d9a66', 0.22)}</g>
  <g transform="translate(150 8.5)" opacity="0.8">${sprig('#8d9a66', 0.22, true)}${sprig('#8d9a66', 0.22)}</g>
  <g transform="translate(248.5 8.5)" opacity="0.8">${sprig('#8d9a66', 0.22, true)}${sprig('#8d9a66', 0.22)}</g>`,
);

/** 리본 제목: 양 끝(V자 홈)은 그대로, 가운데만 늘어난다 */
export const SKIN_RIBBON = svg(
  240,
  48,
  `<path d="M2 6 H238 L226 24 L238 42 H2 L14 24 Z" fill="#76834f"/>
   <path d="M2 6 H238 L226 24 L238 42 H2 L14 24 Z" fill="none" stroke="#5f6c3d" stroke-width="1.5"/>
   <path d="M18 10.5 H222" stroke="#e6e0c8" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>
   <path d="M18 37.5 H222" stroke="#e6e0c8" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>`,
);

/** 잎사귀 카드: 모서리 장식은 그대로, 칸 크기에 맞춰 늘어난다 */
export const SKIN_LEAFCARD = svg(
  160,
  110,
  `<rect x="3" y="3" width="154" height="104" rx="14" fill="#f1ede0" stroke="#b9b089" stroke-width="2"/>
   <rect x="9" y="9" width="142" height="92" rx="10" fill="none" stroke="#d7cfb0" stroke-width="1" stroke-dasharray="2 3"/>
   <g transform="translate(7 13) rotate(-35)">${sprig('#8d9a66', 0.42)}</g>
   <circle cx="146" cy="99" r="2.4" fill="#c9a66b"/>`,
);

/** 점선 줄: 줄마다 아래 점선과 왼쪽 작은 잎 */
export const SKIN_DOTROW = svg(
  200,
  40,
  `<path d="M4 36 H196" stroke="#b9b089" stroke-width="1.6" stroke-dasharray="1.5 4" stroke-linecap="round"/>
   <ellipse cx="8" cy="20" rx="5" ry="2.2" transform="rotate(-30 8 20)" fill="#8d9a66"/>`,
);

/* ---------------- 견본 2: 대림절 촛불 ---------------- */

const candle = (x: number, color: string, lit: boolean, h = 30) => `
  <rect x="${x - 3.2}" y="${150 - h}" width="6.4" height="${h}" rx="0.8" fill="${color}"/>
  <rect x="${x - 3.2}" y="${150 - h}" width="2" height="${h}" fill="#fff" opacity="0.18"/>
  <path d="M${x} ${150 - h} v-2" stroke="#2a2418" stroke-width="0.5"/>
  ${
    lit
      ? `<circle cx="${x}" cy="${146 - h}" r="9" fill="url(#glow)"/>
         <path d="M${x} ${139.5 - h} C ${x + 2.4} ${143 - h} ${x + 2} ${146.5 - h} ${x} ${147 - h} C ${x - 2} ${146.5 - h} ${x - 2.4} ${143 - h} ${x} ${139.5 - h} Z" fill="#ffd36b"/>
         <path d="M${x} ${142.5 - h} C ${x + 1} ${144 - h} ${x + 0.9} ${146 - h} ${x} ${146.3 - h} C ${x - 0.9} ${146 - h} ${x - 1} ${144 - h} ${x} ${142.5 - h} Z" fill="#fff4d6"/>`
      : ''
  }`;

const stars = Array.from({ length: 46 }, (_, i) => {
  const x = 199 + ((i * 37.7) % 96);
  const y = 4 + ((i * 53.3) % 96);
  const r = 0.18 + ((i * 7) % 5) * 0.09;
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${(0.35 + ((i * 13) % 6) * 0.1).toFixed(2)}"/>`;
}).join('');

export const ADVENT_OUTSIDE = svg(
  297,
  210,
  `<defs>${grain('g3', 0.06)}
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b2140"/><stop offset="0.6" stop-color="#2d2b55"/><stop offset="1" stop-color="#43305a"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffe7a3" stop-opacity="0.9"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffdf9a" stop-opacity="0.35"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="297" height="210" fill="#f8f4f1"/>
  <rect width="297" height="210" filter="url(#g3)"/>
  <rect x="0" y="0" width="197" height="3" fill="#6c4f8f"/>
  <ellipse cx="0" cy="210" rx="46" ry="22" fill="#8a6aa8" opacity="0.10"/>
  <rect x="197" width="100" height="210" fill="url(#night)"/>
  ${stars}
  <path d="M247 10 l1.2 3.6 3.8 0 -3 2.3 1.1 3.6 -3.1 -2.2 -3.1 2.2 1.1 -3.6 -3 -2.3 3.8 0 Z" fill="#ffe3a0"/>
  <ellipse cx="247" cy="128" rx="44" ry="30" fill="url(#halo)"/>
  ${candle(229, '#7a5aa6', true, 30)}${candle(241, '#7a5aa6', true, 34)}${candle(253, '#e59ab8', true, 34)}${candle(265, '#7a5aa6', false, 30)}
  <ellipse cx="247" cy="153" rx="36" ry="7" fill="#2e5a3c"/>
  ${Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    const x = 247 + Math.cos(a) * 34;
    const y = 153 + Math.sin(a) * 6.2;
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="4.2" ry="1.5" transform="rotate(${((a * 180) / Math.PI + 90) % 180 - 30} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${i % 2 ? '#3f7a50' : '#2b6040'}"/>`;
  }).join('')}
  ${[0, 4, 9, 13, 18].map((i) => { const a = (i / 22) * Math.PI * 2; return `<circle cx="${(247 + Math.cos(a) * 33).toFixed(1)}" cy="${(154 + Math.sin(a) * 6).toFixed(1)}" r="1.1" fill="#c63d4b"/>`; }).join('')}
  <rect x="197" width="100" height="210" filter="url(#g3)"/>`,
);

export const ADVENT_INSIDE = svg(
  297,
  210,
  `<defs>${grain('g4', 0.06)}</defs>
  <rect width="297" height="210" fill="#f8f4f1"/>
  <rect width="297" height="210" filter="url(#g4)"/>
  <rect x="0" y="0" width="297" height="3" fill="#6c4f8f"/>
  <ellipse cx="297" cy="210" rx="50" ry="24" fill="#8a6aa8" opacity="0.10"/>
  <path d="M283 196 l1.6 4.8 5 0 -4 3 1.5 4.8 -4.1 -2.9 -4.1 2.9 1.5 -4.8 -4 -3 5 0 Z" fill="#d9b25f" opacity="0.5"/>`,
);

export const SKIN_CANDLE_HEAD = svg(
  240,
  44,
  `<rect x="2" y="4" width="236" height="36" rx="18" fill="#5b3f7f"/>
   <rect x="2" y="4" width="236" height="36" rx="18" fill="none" stroke="#d9b25f" stroke-width="1.2" opacity="0.8"/>
   <path d="M22 14 C 25 18 24.5 22 22 23 C 19.5 22 19 18 22 14 Z" fill="#ffd36b"/>
   <rect x="20" y="24" width="4" height="9" rx="1" fill="#e9dcf3"/>`,
);

export const SKIN_STARCARD = svg(
  150,
  100,
  `<rect x="2" y="2" width="146" height="96" rx="10" fill="#efe8f3" stroke="#b9a3cf" stroke-width="1.6"/>
   <path d="M14 8 l1.3 3.9 4.1 0 -3.3 2.5 1.2 3.9 -3.3 -2.4 -3.3 2.4 1.2 -3.9 -3.3 -2.5 4.1 0 Z" fill="#d9b25f"/>`,
);

/** 견본 사진 대신 쓰는 작은 무늬 (이미지 넣기 시험용) */
export const SAMPLE_PHOTO = svg(
  400,
  260,
  `<defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d4b4"/><stop offset="1" stop-color="#7d8a55"/></linearGradient></defs>
   <rect width="400" height="260" fill="url(#p)"/><circle cx="300" cy="80" r="40" fill="#f6e2b0"/>
   <path d="M0 200 C 120 150 220 220 400 170 L400 260 L0 260 Z" fill="#47522c"/>`,
);
