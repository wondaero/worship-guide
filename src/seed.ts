/** 샘플 데이터. 저장소가 공개이므로 실제 이름·전화·계좌는 넣지 않는다. */
import type { Bulletin, Db, OrderRow } from './types';
import { PRESET_THEMES } from './theme';

let n = 0;
const i = () => `s${++n}`;
const row = (label: string, person: string, note = ''): OrderRow => ({ id: i(), kind: 'row', label, person, note });
const sermonRow = (): OrderRow => ({ id: i(), kind: 'sermon', label: '', person: '', note: '' });

const sample: Bulletin = {
  id: 'b-sample-1',
  date: '2026-12-13',
  issue: '',
  status: 'published',
  themeId: 'basic',
  sermon: { series: '믿음의 성격 2', title: '하나님과의 관계 재구성', scripture: '요 21:17-19', preacher: '' },
  services: [
    {
      id: i(),
      name: '주일 낮 예배',
      rows: [
        row('예배시작기도', '김OO 집사', '(1부: 이OO 집사)'),
        row('찬양과 경배', '다 같 이'),
        row('헌금', '박OO 집사'),
        row('인사와 광고', '다 같 이'),
        row('설교 본문', '다 같 이'),
        row('설교', '담임목사'),
        sermonRow(),
        row('찬양과 경배', '다 같 이'),
        row('성령의 사역', '성령의 인도'),
        row('식사와 교제', '다 같 이'),
      ],
    },
    {
      id: i(),
      name: '주일 오후 예배',
      rows: [row('찬양과 경배', '다 같 이'), row('설교 본문', '다 같 이')],
    },
  ],
  news: [
    { id: i(), kind: 'text', title: '교회 비전프로젝트', body: '"우리 교회가 다음 세대까지 이어지기를" (샘플 문구)', numbered: false },
    { id: i(), kind: 'accounts', title: '통장 안내', body: '', numbered: false },
    {
      id: i(),
      kind: 'text',
      title: '교회 사역 안내',
      numbered: true,
      body: [
        '아픈 지체들의 회복을 위해서 기도해 주시기 바랍니다.',
        '선교지와 다음 세대 사역에 관심과 기도 부탁드립니다.',
        '교회학교 섬길 교사를 모집합니다. 교육부서에 문의해 주세요.',
        '청소년부 단기선교가 있습니다.',
        '- 후원: 000-0000-0000 (샘플)',
        '다음 주일 오후에 각 기관 총회가 있습니다.',
        '성탄 축제 예배 및 모임이 성탄절 오전 10시에 있습니다.',
      ].join('\n'),
    },
  ],
  serveNext: [
    { id: i(), a: '예배 안내', b: '최OO' },
    { id: i(), a: '기도', b: '예배 인도자' },
    { id: i(), a: '봉헌', b: '정OO' },
    { id: i(), a: '청소 관리', b: '목장별' },
  ],
  cleaning: [
    { id: i(), a: '본당', b: '1목장' },
    { id: i(), a: '2층 홀', b: '2목장' },
    { id: i(), a: '2층 화장실', b: '2목장' },
    { id: i(), a: '3층 화장실', b: '교역자' },
  ],
  message: {
    title: '',
    body: [
      '하나님께서 우리를 부르신 것은 공의를 심고 인애를 거두는 삶을 살게 하기 위함입니다. 그 삶을 살기 위해 가장 먼저 필요한 것은 믿음입니다.',
      '믿음은 하나님에 관한 지식에 동의하는 것이 아니라, 인격이신 하나님을 신뢰하는 것입니다. 믿음은 하나님과의 관계를 새롭게 하고, 그 관계 위에서 자랍니다.',
      '베드로는 주님을 세 번 부인했지만, 주님은 그를 찾아오셔서 세 번 물으셨습니다. "네가 나를 사랑하느냐." 무너진 관계는 주님의 질문으로 다시 세워졌습니다.',
      '이번 한 주, 우리의 믿음이 정보가 아니라 관계가 되도록 주님의 물음 앞에 정직하게 서기를 바랍니다. (샘플 글)',
    ].join('\n'),
  },
  updatedAt: Date.now(),
};

export function seed(): Db {
  return {
    version: 2,
    settings: {
      churchName: '샘플교회',
      denomination: '기독교한국OO회',
      staff: [
        { id: i(), role: '담임목사', name: '홍OO', phone: '010-0000-0000' },
        { id: i(), role: '교육전도사', name: '김OO', phone: '010-0000-0000' },
      ],
      address: '서울특별시 OO구 OO로 00',
      website: 'www.example.org',
      fax: '(FAX) 000-0000',
      links: [
        { id: i(), label: '유튜브', url: 'https://www.youtube.com/' },
        { id: i(), label: '모바일 주보', url: '' },
      ],
      publicUrl: '',
      yearTitle: '2026 하나님의 부르심',
      yearLead: '공의를 심고 인애를 거두라. 마침내',
      coverVerse: '여호와께서 오사 공의를 비처럼 너희에게 내리시리라',
      coverVerseRef: '호 10:12',
      coverImage: '',
      orderMotto: '신령과 진정으로 예배할지니라 (요 4:24)',
      vision: {
        heading: '샘플교회는',
        intro:
          '어느 시대에나 변함없이 우리 주변에서 일하시는 하나님의 행하심을 보고, 하나님의 일에 동참하기를 열망합니다. 예수 그리스도의 삶이 우리를 통해 살아지기를 갈망하며, 이 비전을 이루기 위해 다음의 목표들을 가지고 있습니다.',
        goals: [
          '우리 교회는 무엇보다도\n하나님과의 친밀한 관계를 추구합니다.',
          '우리 교회는 마음을 다하여\n신령과 진정으로 예배하기를 소원합니다.',
          '우리 교회는 말씀을 통해\n예수님의 성품을 닮아가기를 추구합니다.',
          '우리 교회는 서로 사랑하며\n함께 세워지는 공동체를 추구합니다.',
          '우리 교회는 다음 세대를 위한\n하나님의 일에 쓰임받기를 추구합니다.',
          '우리 교회는 세계 선교를 위한\n하나님의 일에 쓰임받기를 추구합니다.',
        ].join('\n\n'),
      },
      worshipTimes: [
        { id: i(), name: '1부 예배', time: '08:45', place: '지하본당' },
        { id: i(), name: '2부 예배', time: '11:00', place: '지하본당' },
        { id: i(), name: '3부 예배', time: '19:00', place: '지하본당' },
        { id: i(), name: '유치부 예배', time: '11:45', place: '2층 유치부실' },
        { id: i(), name: '주일학교 예배', time: '11:00', place: '2층 주일학교실' },
        { id: i(), name: '중고등부 예배', time: '11:00', place: '3층 중고등부실' },
        { id: i(), name: '청년부 모임', time: '14:00', place: '3층 청년부실' },
        { id: i(), name: '수요 예배', time: '19:30', place: '지하본당' },
        { id: i(), name: '금요 기도회', time: '19:30', place: '지하본당' },
        { id: i(), name: '새벽 기도', time: '06:00', place: '지하본당' },
        { id: i(), name: '목장 모임', time: '', place: '정해진 시간 & 정해진 장소' },
      ],
      accounts: [
        { id: i(), purpose: '다음세대', bank: '우리', number: '0000-000-000000', holder: '샘플교회' },
        { id: i(), purpose: '건축헌금', bank: '국민', number: '000000-00-000000', holder: '샘플교회' },
        { id: i(), purpose: '선교헌금', bank: '국민', number: '000000-00-000000', holder: '샘플교회' },
        { id: i(), purpose: '구제헌금', bank: '신한', number: '000-000-000000', holder: '샘플교회' },
      ],
      headings: {
        worship: { ko: '예배 안내', en: 'WORSHIP' },
        notice: { ko: '다음주 섬김안내', en: 'NOTICE' },
        service: { ko: '청소 안내', en: 'SERVICE' },
        announce: { ko: '교회소식', en: 'ANNOUNCEMENT' },
        vision: { ko: '교회비전', en: 'VISION' },
        order: { ko: '예배 순서', en: 'WORSHIP' },
        message: { ko: '말씀 에세이', en: 'MESSAGE' },
      },
      print: { outer: [97, 100, 100], offsetX: 0, offsetY: 0, guides: true, safe: 0 },
    },
    themes: structuredClone(PRESET_THEMES),
    bulletins: [sample],
  };
}
