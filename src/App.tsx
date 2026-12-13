import { useEffect, useState } from 'react';
import { Viewer } from './components/Viewer';
import { AdminHome } from './components/Admin';
import { Editor } from './components/Editor';
import { PrintPage } from './components/PrintPage';
import { SettingsPage } from './components/SettingsPage';
import { PrintTest } from './components/PrintTest';
import { DesignEditor, DesignList } from './components/DesignEditor';

/**
 * 해시 라우팅 (정적 호스팅에서 그대로 동작)
 *   (없음)          최신 발행 주보 — QR 고정 주소
 *   #b-2026-12-13   날짜별 주보
 *   #admin          관리자 목록
 *   #edit-<id>      편집
 *   #print-<id>     인쇄
 *   #settings       설정
 */
function useHash() {
  const read = () => decodeURIComponent(location.hash.slice(1));
  const [h, setH] = useState(read);
  useEffect(() => {
    const f = () => setH(read());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h;
}

export default function App() {
  const h = useHash();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [h]);
  if (h === 'admin') return <AdminHome />;
  if (h === 'settings') return <SettingsPage />;
  if (h === 'print-test') return <PrintTest />;
  if (h === 'design') return <DesignList />;
  if (h.startsWith('design-')) return <DesignEditor id={h.slice(7)} />;
  if (h.startsWith('edit-')) return <Editor id={h.slice(5)} />;
  if (h.startsWith('print-')) return <PrintPage id={h.slice(6)} />;
  if (h.startsWith('b-')) return <Viewer date={h.slice(2)} />;
  return <Viewer />;
}
