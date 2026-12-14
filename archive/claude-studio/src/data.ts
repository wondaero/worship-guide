import {
  ADVENT_INSIDE, ADVENT_OUTSIDE, FIELD_INSIDE, FIELD_OUTSIDE,
  SKIN_CANDLE_HEAD, SKIN_DOTROW, SKIN_LEAFCARD, SKIN_RIBBON, SKIN_STARCARD,
} from './art';
import type { Bulletin, Church, Design, El, Project, QrEl, SlotEl, TextEl, Theme } from './types';

let n = 0;
export const uid = () => `${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* 견본 데이터 — 저장소가 공개이므로 실제 이름·전화·계좌는 넣지 않는다 */

export const SAMPLE_CHURCH: Church = {
  name: '샘플교회',
  nameSub: 'SAMPLE CHURCH',
  yearTitle: '2026 하나님의 부르심',
  yearLead: '공의를 심고 인애를 거두라',
  staff: [
    { id: uid(), a: '담임목사', b: '홍OO', c: '010-0000-0000' },
    { id: uid(), a: '교육전도사', b: '김OO', c: '010-0000-0000' },
  ],
  address: '서울특별시 OO구 OO로 00',
  web: 'www.example.org',
  times: [
    { id: uid(), a: '주일 1부 예배', b: '09:00', c: '본당' },
    { id: uid(), a: '주일 2부 예배', b: '11:00', c: '본당' },
    { id: uid(), a: '주일 오후 예배', b: '14:00', c: '본당' },
    { id: uid(), a: '주일학교', b: '11:00', c: '2층 교육관' },
    { id: uid(), a: '청소년부', b: '11:00', c: '3층 청소년실' },
    { id: uid(), a: '수요 예배', b: '19:30', c: '본당' },
    { id: uid(), a: '금요 기도회', b: '20:30', c: '본당' },
    { id: uid(), a: '새벽 기도', b: '05:30', c: '본당' },
  ],
  vision: {
    heading: '우리 교회는',
    intro: '하나님의 부르심에 응답하여, 말씀 위에 서고 서로 사랑하며 이웃을 섬기는 공동체가 되기를 꿈꿉니다.',
    goals: [
      { id: uid(), a: '예배', b: '신령과 진정으로 드리는 예배를 회복합니다' },
      { id: uid(), a: '말씀', b: '말씀을 삶으로 살아내는 제자가 됩니다' },
      { id: uid(), a: '교제', b: '서로의 짐을 지는 가족이 됩니다' },
      { id: uid(), a: '선교', b: '다음 세대와 열방에 복음을 전합니다' },
    ],
  },
  links: [{ id: 'yt', a: '유튜브', b: 'https://www.youtube.com/' }],
  viewerUrl: '',
};

export const SAMPLE_BULLETIN: Bulletin = {
  id: uid(),
  date: '2026-12-13',
  issue: '제50호',
  season: '대림절 셋째 주일',
  verse: { text: '흑암에 행하던 백성이\n큰 빛을 보고', ref: '이사야 9:2' },
  sermon: { series: '대림절 묵상 3', title: '광야에서 외치는 소리', scripture: '요한복음 1:19–28', preacher: '담임목사' },
  services: [
    {
      id: uid(),
      name: '주일 낮 예배',
      rows: [
        { id: uid(), label: '예배로 부름', value: '인도자' },
        { id: uid(), label: '찬양', value: '다 같이', note: '찬송 104장' },
        { id: uid(), label: '대표 기도', value: '김OO 집사' },
        { id: uid(), label: '성경 봉독', value: '인도자' },
        { id: uid(), label: '설교', value: '담임목사' },
        { id: uid(), label: '봉헌', value: '다 같이' },
        { id: uid(), label: '축도', value: '담임목사' },
      ],
    },
    {
      id: uid(),
      name: '주일 오후 예배',
      rows: [
        { id: uid(), label: '찬양', value: '다 같이' },
        { id: uid(), label: '말씀', value: '교육전도사' },
        { id: uid(), label: '축도', value: '담임목사' },
      ],
    },
  ],
  news: [
    { id: uid(), title: '성탄 축하 예배', body: '12월 25일(금) 오전 11시 본당에서 성탄 축하 예배를 드립니다. 온 가족이 함께해 주세요.' },
    { id: uid(), title: '성탄 찬양 연습', body: '오늘 오후 2시 본당에서 연합 찬양대 연습이 있습니다.' },
    { id: uid(), title: '이웃 사랑 나눔', body: '겨울 이불과 내복을 12월 20일까지 사무실로 보내 주세요.' },
    { id: uid(), title: '송구영신 예배', body: '12월 31일(목) 밤 11시. 새해 말씀 카드를 나눕니다.' },
    { id: uid(), title: '새가족 환영', body: '처음 오신 분들은 예배 후 1층 새가족실로 오시면 따뜻한 차를 대접합니다.' },
  ],
  serve: [
    { id: uid(), a: '예배 안내', b: '최OO' },
    { id: uid(), a: '대표 기도', b: '이OO 권사' },
    { id: uid(), a: '봉헌 위원', b: '정OO 집사' },
    { id: uid(), a: '꽃꽂이', b: '박OO 집사' },
  ],
  cleaning: [
    { id: uid(), a: '본당', b: '1목장' },
    { id: uid(), a: '2층 교육관', b: '2목장' },
    { id: uid(), a: '3층 청소년실', b: '청소년부' },
    { id: uid(), a: '식당·주방', b: '여전도회' },
  ],
  essay: {
    title: '기다림은 비어 있음이 아니라',
    body:
      '대림절의 기다림은 아무것도 하지 않고 시간을 보내는 일이 아닙니다. 오실 분을 향해 마음의 방향을 바꾸는 일입니다.\n\n' +
      '세례 요한은 광야에서 외쳤습니다. 그는 자신이 빛이 아니라 빛을 증언하러 온 사람이라고 고백했습니다. 우리의 기다림도 그렇습니다. 내가 주인공이 되려는 마음을 내려놓을 때, 비로소 오시는 분이 보이기 시작합니다.\n\n' +
      '이번 한 주, 하루에 한 번 조용히 멈추어 "주님, 어디에 계십니까?" 하고 물어보십시오. 기다림은 비어 있음이 아니라, 그분으로 채워질 자리를 내어 드리는 일입니다. (샘플 글)',
  },
};

/* ---------------- 디자인 견본 ---------------- */

const slot = (o: Partial<SlotEl> & Pick<SlotEl, 'block' | 'x' | 'y' | 'w' | 'h'>): SlotEl => ({
  id: uid(), type: 'slot', title: '', head: 'pill', font: 'sans', size: 8.4, color: '@ink', accent: '@accent', fit: true, ...o,
});
const text = (o: Partial<TextEl> & Pick<TextEl, 'text' | 'x' | 'y' | 'w' | 'h'>): TextEl => ({
  id: uid(), type: 'text', font: 'sans', size: 9, color: '@ink', weight: 400, align: 'center', valign: 'middle', lh: 1.35, ls: 0, fit: true, ...o,
});
const qr = (o: Partial<QrEl> & Pick<QrEl, 'x' | 'y' | 'w' | 'h'>): QrEl => ({
  id: uid(), type: 'qr', link: 'viewer', label: '모바일 주보', color: '@ink', ...o,
});

function fieldDesign(): Design {
  const ribbon = { id: uid(), name: '리본 제목', src: SKIN_RIBBON, slice: [6, 30, 6, 30] as [number, number, number, number], edge: 3.4, pad: 1.3, repeat: 'stretch' as const, ink: '#ffffff' };
  const leaf = { id: uid(), name: '잎사귀 카드', src: SKIN_LEAFCARD, slice: [26, 26, 26, 26] as [number, number, number, number], edge: 3.6, pad: 0.6, repeat: 'stretch' as const };
  const dot = { id: uid(), name: '점선 줄', src: SKIN_DOTROW, slice: [4, 4, 8, 18] as [number, number, number, number], edge: 1.6, pad: 0.4, repeat: 'stretch' as const };
  const theme: Theme = { paper: '#faf7f0', ink: '#2f3323', accent: '#76834f', accent2: '#a7773a', soft: '#efeadb', head: 'serif', body: 'sans', hand: 'pen' };
  const outside: El[] = [
    slot({ name: '예배 안내', block: 'times', x: 8, y: 10, w: 81, h: 72, title: '예배 안내  WORSHIP', headSkin: ribbon.id }),
    slot({ name: '다음 주 섬김', block: 'serve', x: 8, y: 86, w: 81, h: 52, title: '다음 주 섬김  SERVE', headSkin: ribbon.id, itemSkin: leaf.id, cols: 2 }),
    slot({ name: '청소 안내', block: 'cleaning', x: 8, y: 142, w: 81, h: 60, title: '청소 안내  CLEANING', headSkin: ribbon.id, itemSkin: dot.id }),
    slot({ name: '교회 소식', block: 'news', x: 105, y: 10, w: 84, h: 144, title: '교회 소식  NEWS', headSkin: ribbon.id }),
    slot({ name: '교회 정보', block: 'church', x: 105, y: 160, w: 50, h: 42, title: '', head: 'none', size: 7.4 }),
    qr({ x: 158, y: 163, w: 14.5, h: 19, link: 'viewer', label: '모바일 주보' }),
    qr({ x: 175, y: 163, w: 14.5, h: 19, link: 'yt', label: '유튜브' }),
    text({ name: '호수', text: '{{호수}}', x: 205, y: 8, w: 22, h: 5.6, size: 7, color: '#ffffff', bg: '@accent', radius: 3, weight: 700, fit: false }),
    text({ name: '날짜', text: '{{날짜}}', x: 261, y: 8, w: 28, h: 5.6, size: 7, color: '#ffffff', bg: '@accent', radius: 3, weight: 700, fit: false }),
    text({ name: '영문 머리', text: 'SUNDAY BULLETIN', x: 207, y: 22, w: 80, h: 5, size: 6.6, ls: 0.32, color: '@accent', weight: 700 }),
    text({ name: '올해 주제', text: '{{올해 주제}}', x: 203, y: 27, w: 88, h: 12, size: 21, font: 'pen', color: '@ink' }),
    text({ name: '주제 문구', text: '{{주제 문구}}', x: 207, y: 39, w: 80, h: 5, size: 7.4, color: '@accent2' }),
    text({ name: '절기', text: '{{절기}}', x: 222, y: 55, w: 50, h: 6, size: 8.4, color: '@accent', weight: 700, ls: 0.1 }),
    text({ name: '표지 말씀', text: '{{표지 말씀}}', x: 203, y: 63, w: 88, h: 40, size: 25, font: 'brush', color: '#5f6c3d', lh: 1.15 }),
    text({ name: '말씀 장절', text: '{{말씀 장절}}', x: 222, y: 103, w: 50, h: 5, size: 7.6, color: '@ink' }),
    text({ name: '교회 이름', text: '{{교회 이름}}', x: 207, y: 187, w: 80, h: 9, size: 15, font: 'serif', weight: 900, color: '#ffffff', ls: 0.3 }),
    text({ name: '교회 영문', text: '{{교회 영문}}', x: 207, y: 196, w: 80, h: 5, size: 6, color: '#e8ecd8', ls: 0.35 }),
  ];
  const inside: El[] = [
    slot({ name: '교회 비전', block: 'vision', x: 9, y: 14, w: 82, h: 188, title: '교회 비전  VISION', headSkin: ribbon.id, itemSkin: leaf.id }),
    slot({ name: '예배 순서', block: 'order', x: 108, y: 14, w: 84, h: 188, title: '예배 순서  ORDER', headSkin: ribbon.id, itemSkin: dot.id }),
    slot({ name: '말씀 에세이', block: 'essay', x: 208, y: 14, w: 80, h: 188, title: '말씀 에세이  ESSAY', headSkin: ribbon.id, font: 'batang', size: 8.6 }),
  ];
  return {
    id: 'field', name: '들녘 · 연중', note: '올리브 들판과 해. 리본 제목·잎사귀 카드·점선 줄 스킨 사용',
    theme, skins: [ribbon, leaf, dot],
    sides: { outside: { bg: FIELD_OUTSIDE, bgColor: '@paper', els: outside }, inside: { bg: FIELD_INSIDE, bgColor: '@paper', els: inside } },
    folds: [97, 197],
  };
}

function adventDesign(): Design {
  const head = { id: uid(), name: '촛불 제목', src: SKIN_CANDLE_HEAD, slice: [8, 30, 8, 34] as [number, number, number, number], edge: 3.2, pad: 1.1, repeat: 'stretch' as const, ink: '#ffffff' };
  const card = { id: uid(), name: '별 카드', src: SKIN_STARCARD, slice: [22, 22, 22, 22] as [number, number, number, number], edge: 3.2, pad: 0.6, repeat: 'stretch' as const };
  const theme: Theme = { paper: '#f8f4f1', ink: '#2b2535', accent: '#5b3f7f', accent2: '#b48a3c', soft: '#efe8f3', head: 'myeongjo', body: 'sans', hand: 'pen' };
  const outside: El[] = [
    slot({ name: '예배 안내', block: 'times', x: 8, y: 12, w: 81, h: 70, title: '예배 안내', headSkin: head.id }),
    slot({ name: '다음 주 섬김', block: 'serve', x: 8, y: 86, w: 81, h: 52, title: '다음 주 섬김', headSkin: head.id, itemSkin: card.id, cols: 2 }),
    slot({ name: '청소 안내', block: 'cleaning', x: 8, y: 142, w: 81, h: 60, title: '청소 안내', headSkin: head.id }),
    slot({ name: '교회 소식', block: 'news', x: 105, y: 12, w: 84, h: 142, title: '교회 소식', headSkin: head.id }),
    slot({ name: '교회 정보', block: 'church', x: 105, y: 160, w: 50, h: 42, title: '', head: 'none', size: 7.4 }),
    qr({ x: 158, y: 163, w: 14.5, h: 19, link: 'viewer', label: '모바일 주보' }),
    qr({ x: 175, y: 163, w: 14.5, h: 19, link: 'yt', label: '유튜브' }),
    text({ name: '날짜·호수', text: '{{날짜}}  ·  {{호수}}', x: 207, y: 20, w: 80, h: 5, size: 7, color: '#d9c8ee', ls: 0.12 }),
    text({ name: '절기', text: '{{절기}}', x: 207, y: 27, w: 80, h: 9, size: 15, font: 'myeongjo', weight: 700, color: '#ffffff', ls: 0.08 }),
    text({ name: '표지 말씀', text: '{{표지 말씀}}', x: 205, y: 42, w: 84, h: 40, size: 23, font: 'brush', color: '#ffe7a3', lh: 1.15 }),
    text({ name: '말씀 장절', text: '{{말씀 장절}}', x: 222, y: 82, w: 50, h: 5, size: 7.4, color: '#d9c8ee' }),
    text({ name: '교회 이름', text: '{{교회 이름}}', x: 207, y: 176, w: 80, h: 9, size: 15, font: 'myeongjo', weight: 900, color: '#ffffff', ls: 0.3 }),
    text({ name: '올해 주제', text: '{{올해 주제}}', x: 207, y: 186, w: 80, h: 6, size: 8, color: '#d9c8ee' }),
    text({ name: '교회 영문', text: '{{교회 영문}}', x: 207, y: 194, w: 80, h: 5, size: 6, color: '#b9a8d4', ls: 0.35 }),
  ];
  const inside: El[] = [
    slot({ name: '교회 비전', block: 'vision', x: 9, y: 14, w: 82, h: 188, title: '교회 비전', headSkin: head.id, itemSkin: card.id }),
    slot({ name: '예배 순서', block: 'order', x: 108, y: 14, w: 84, h: 188, title: '예배 순서', headSkin: head.id }),
    slot({ name: '말씀 에세이', block: 'essay', x: 208, y: 14, w: 80, h: 188, title: '말씀 에세이', headSkin: head.id, font: 'myeongjo', size: 8.6 }),
  ];
  return {
    id: 'advent', name: '대림절 · 촛불', note: '셋째 주일(장미색 초)까지 켜진 대림환. 촛불 제목·별 카드 스킨 사용',
    theme, skins: [head, card],
    sides: { outside: { bg: ADVENT_OUTSIDE, bgColor: '@paper', els: outside }, inside: { bg: ADVENT_INSIDE, bgColor: '@paper', els: inside } },
    folds: [97, 197],
  };
}

function blankDesign(): Design {
  const theme: Theme = { paper: '#ffffff', ink: '#222222', accent: '#3b5b8c', accent2: '#c0763a', soft: '#eef2f8', head: 'sans', body: 'sans', hand: 'pen' };
  const d = fieldDesign();
  const strip = (els: El[]) =>
    els.map((e) => (e.type === 'slot' ? { ...e, headSkin: undefined, itemSkin: undefined } : e.type === 'text' && e.color === '#ffffff' && !e.bg ? { ...e, color: '@ink' } : e));
  return {
    ...d, id: 'blank', name: '빈 종이', note: '배경 없이 시작. 미리캔버스 이미지를 배경으로 넣어 보세요', theme, skins: [],
    sides: {
      outside: { bg: '', bgColor: '@paper', els: strip(d.sides.outside.els).map((e) => ({ ...e, id: uid() })) },
      inside: { bg: '', bgColor: '@paper', els: strip(d.sides.inside.els).map((e) => ({ ...e, id: uid() })) },
    },
  };
}

export const TEMPLATES: { make: () => Design; id: string }[] = [
  { id: 'field', make: fieldDesign },
  { id: 'advent', make: adventDesign },
  { id: 'blank', make: blankDesign },
];

export function sampleProject(): Project {
  const designs = TEMPLATES.map((t) => t.make());
  return {
    version: 1,
    church: SAMPLE_CHURCH,
    bulletins: [SAMPLE_BULLETIN],
    current: SAMPLE_BULLETIN.id,
    designs,
    design: 'advent',
    print: { offsetX: 0, offsetY: 0, safe: 0 },
  };
}
