import type { Bulletin, Db } from './types';
import { PRESET_THEMES } from './theme';

let n = 0;
const i = () => `s${++n}`;

const worship = (rows: [string, string, string, boolean?][]) =>
  rows.map(([label, detail, person, standing]) => ({ id: i(), label, detail, person, standing: !!standing }));

const advent3: Bulletin = {
  id: 'b-sample-1',
  date: '2026-12-13',
  title: '대림절 셋째 주일',
  status: 'published',
  themeId: 'advent',
  coverVerse: '흑암에 행하던 백성이 큰 빛을 보고 사망의 그늘진 땅에 거주하던 자에게 빛이 비치도다',
  coverVerseRef: '이사야 9:2',
  worship: worship([
    ['예배의 부름', '시편 96:1-3', '인도자', true],
    ['찬송', '104장 곧 오소서 임마누엘', '다같이', true],
    ['신앙고백', '사도신경', '다같이', true],
    ['대림절 촛불 점화', '세 번째 초', '김OO 가정'],
    ['기도', '', '박OO 장로'],
    ['성경봉독', '이사야 9:1-7', '인도자'],
    ['찬양', '평화의 왕', '시온 찬양대'],
    ['설교', '어둠 속에 비친 큰 빛', '담임목사'],
    ['찬송', '122장 참 반가운 성도여', '다같이', true],
    ['봉헌', '', '다같이'],
    ['교회 소식', '', '인도자'],
    ['축도', '', '담임목사', true],
  ]),
  sermon: {
    title: '어둠 속에 비친 큰 빛',
    scripture: '이사야 9:1-7',
    preacher: '담임목사',
    text: '흑암에 행하던 백성이 큰 빛을 보고 사망의 그늘진 땅에 거주하던 자에게 빛이 비치도다 … 이는 한 아기가 우리에게 났고 한 아들을 우리에게 주신 바 되었는데 그의 어깨에는 정사를 메었고 그의 이름은 기묘자라, 모사라, 전능하신 하나님이라, 영존하시는 아버지라, 평강의 왕이라 할 것임이라',
    summary:
      '1. 빛은 어둠이 가장 깊은 곳에 먼저 비칩니다.\n2. 그 빛은 한 아기로 오셨습니다.\n3. 평강의 왕을 기다리는 사람은 오늘 평강을 삽니다.',
  },
  news: [
    { id: i(), title: '성탄 감사예배', body: '12월 25일(금) 오전 11시, 온 가족이 함께 드립니다. 예배 후 점심 식사가 있습니다.' },
    { id: i(), title: '송구영신예배', body: '12월 31일(목) 밤 11시. 새해 말씀 카드를 나눕니다.' },
    { id: i(), title: '성탄 선물 나눔', body: '지역 아동센터에 보낼 선물을 12월 20일까지 로비에 놓아 주세요.' },
    { id: i(), title: '새가족 환영', body: '오늘 처음 오신 분들을 환영합니다. 예배 후 새가족실로 안내해 드립니다.' },
  ],
  prayer: '나라와 민족을 위해\n병중에 있는 성도들의 회복을 위해\n성탄을 준비하는 다음 세대를 위해',
  servants: [
    { id: i(), role: '대표기도', thisWeek: '박OO 장로', nextWeek: '이OO 권사' },
    { id: i(), role: '성경봉독', thisWeek: '최OO 집사', nextWeek: '정OO 집사' },
    { id: i(), role: '안내', thisWeek: '2교구', nextWeek: '3교구' },
    { id: i(), role: '헌금위원', thisWeek: '한OO, 윤OO', nextWeek: '강OO, 조OO' },
    { id: i(), role: '식사', thisWeek: '여전도회', nextWeek: '남선교회' },
  ],
  updatedAt: Date.now(),
};

export function seed(): Db {
  return {
    version: 1,
    settings: {
      churchName: '우리교회',
      churchNameEn: 'Our Church',
      motto: '빛 가운데 함께 걷는 교회',
      mottoVerse: '요한일서 1:7',
      pastor: '홍OO 목사',
      address: '서울시 OO구 OO로 00',
      phone: '02-000-0000',
      worshipTimes: '주일 1부 오전 9시\n주일 2부 오전 11시\n수요예배 저녁 7시 30분\n새벽기도 오전 5시 30분',
      publicUrl: '',
      print: { outer: [97, 100, 100], offsetX: 0, offsetY: 0, guides: true },
    },
    themes: structuredClone(PRESET_THEMES),
    bulletins: [advent3],
  };
}
