export interface CoverArtwork {
  id: string;
  name: string;
  season: string;
  src: string;
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;

/** 인쇄 시 300dpi에서도 깨지지 않는 초경량(~1KB) 교회 표지 전용 벡터 아트웍 4종 */
export const COVER_ARTWORKS: CoverArtwork[] = [
  {
    id: 'art-dawn',
    name: '새벽 호수와 빛',
    season: '일반 · 묵상',
    src: svgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
        <defs>
          <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e5efe9"/>
            <stop offset="52%" stop-color="#fbf3df"/>
            <stop offset="100%" stop-color="#f2d2a9"/>
          </linearGradient>
          <linearGradient id="w1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f7dfb3"/>
            <stop offset="100%" stop-color="#5d8b84"/>
          </linearGradient>
        </defs>
        <rect width="360" height="460" fill="url(#g1)"/>
        <circle cx="180" cy="210" r="56" fill="#fff9e6" opacity="0.92"/>
        <path d="M0 245 Q90 212 175 248 T360 232 V310 H0 Z" fill="#b8c9bc" opacity="0.72"/>
        <path d="M0 272 Q120 235 230 276 T360 264 V320 H0 Z" fill="#81a39b" opacity="0.82"/>
        <rect y="295" width="360" height="165" fill="url(#w1)"/>
        <ellipse cx="180" cy="316" rx="64" ry="5" fill="#fff7db" opacity="0.65"/>
        <ellipse cx="180" cy="332" rx="44" ry="3.5" fill="#fff7db" opacity="0.5"/>
        <ellipse cx="180" cy="348" rx="28" ry="2.5" fill="#fff7db" opacity="0.38"/>
        <path d="M0 370 Q110 342 220 378 T360 366 V460 H0 Z" fill="#2c5354" opacity="0.85"/>
        <g stroke="#3d5c55" stroke-width="3.2" stroke-linecap="round">
          <line x1="180" y1="74" x2="180" y2="128"/>
          <line x1="162" y1="92" x2="198" y2="92"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'art-advent',
    name: '성탄 밤하늘 별빛',
    season: '대림 · 성탄',
    src: svgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
        <defs>
          <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#19332c"/>
            <stop offset="65%" stop-color="#284f42"/>
            <stop offset="100%" stop-color="#3c6654"/>
          </linearGradient>
          <radialGradient id="s2" cx="50%" cy="32%" r="36%">
            <stop offset="0%" stop-color="#fff4cc" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#fff4cc" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="360" height="460" fill="url(#g2)"/>
        <rect width="360" height="460" fill="url(#s2)"/>
        <path d="M180 86 L186 138 L234 146 L186 154 L180 206 L174 154 L126 146 L174 138 Z" fill="#f7df9c"/>
        <circle cx="92" cy="94" r="2.2" fill="#f7df9c" opacity="0.7"/>
        <circle cx="274" cy="112" r="2.6" fill="#f7df9c" opacity="0.65"/>
        <circle cx="116" cy="212" r="1.8" fill="#f7df9c" opacity="0.5"/>
        <circle cx="258" cy="224" r="2" fill="#f7df9c" opacity="0.55"/>
        <path d="M0 348 Q95 304 195 336 T360 320 V460 H0 Z" fill="#18332a"/>
        <path d="M0 392 Q130 356 260 394 T360 382 V460 H0 Z" fill="#10251e"/>
      </svg>
    `),
  },
  {
    id: 'art-spring',
    name: '부활 아침 봄 언덕',
    season: '부활 · 봄',
    src: svgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
        <defs>
          <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f7f9f5"/>
            <stop offset="58%" stop-color="#f9efe6"/>
            <stop offset="100%" stop-color="#e5efe7"/>
          </linearGradient>
        </defs>
        <rect width="360" height="460" fill="url(#g3)"/>
        <circle cx="180" cy="196" r="70" fill="#fffdf6" opacity="0.88"/>
        <path d="M0 326 Q110 272 220 318 T360 300 V460 H0 Z" fill="#a7c4b1" opacity="0.72"/>
        <path d="M0 368 Q150 324 270 366 T360 352 V460 H0 Z" fill="#6d9981" opacity="0.82"/>
        <g stroke="#3c6e57" stroke-width="3.6" stroke-linecap="round">
          <line x1="180" y1="210" x2="180" y2="302"/>
          <line x1="152" y1="238" x2="208" y2="238"/>
        </g>
        <g fill="#d99b8c" opacity="0.75">
          <circle cx="74" cy="364" r="5"/>
          <circle cx="96" cy="378" r="4"/>
          <circle cx="272" cy="382" r="5"/>
          <circle cx="294" cy="368" r="3.5"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'art-harvest',
    name: '추수감사 황금 들녘',
    season: '감사 · 가을',
    src: svgUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 460">
        <defs>
          <linearGradient id="g4" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f9f3e7"/>
            <stop offset="60%" stop-color="#f3dfc0"/>
            <stop offset="100%" stop-color="#dfba80"/>
          </linearGradient>
        </defs>
        <rect width="360" height="460" fill="url(#g4)"/>
        <circle cx="238" cy="148" r="46" fill="#fff6df" opacity="0.85"/>
        <path d="M0 302 Q100 264 210 298 T360 280 V460 H0 Z" fill="#cfa265" opacity="0.72"/>
        <path d="M0 356 Q140 318 260 358 T360 342 V460 H0 Z" fill="#a8763e" opacity="0.85"/>
        <path d="M0 404 Q120 382 240 408 T360 396 V460 H0 Z" fill="#7d5329" opacity="0.9"/>
        <g stroke="#fff5df" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.78">
          <path d="M88 426 Q94 374 114 334"/>
          <path d="M114 432 Q122 384 142 346"/>
          <path d="M250 432 Q242 382 222 344"/>
        </g>
      </svg>
    `),
  },
];
