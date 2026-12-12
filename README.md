# worship-guide

교회 주보를 만들고(관리자), 인쇄하고(A4 3단 접지), 휴대폰으로 보는(교인) 웹 앱.

## 실행

```bash
npm install
npm run dev
```

## 화면 (해시 주소)

| 주소 | 화면 |
|---|---|
| `/` | 교인용 – 가장 최근 발행 주보 (QR 고정 주소) |
| `#b-2026-12-13` | 교인용 – 날짜별 주보 |
| `#admin` | 관리자 – 주보 목록, QR |
| `#edit-<id>` | 관리자 – 편집, 영역별 디자인 |
| `#print-<id>` | 관리자 – A4 3단 접지 인쇄 |
| `#settings` | 관리자 – 교회 정보, 칸 폭 |

## 현재 상태 (MVP)

- 데이터는 브라우저 localStorage에 저장 (`src/store.ts`). 서버 저장(Supabase)으로 바꿀 때 이 파일만 교체.
- 관리자 로그인 없음.
- 인쇄 레이아웃은 임시 디자인. 실제 디자인을 받으면 `src/components/Sheets.tsx`, `src/styles.css`를 교체.
