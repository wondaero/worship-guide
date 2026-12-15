import { lazy, Suspense } from 'react';
import { PublicViewerPage } from './pages/PublicViewerPage';
import { useAppRoute } from './router';

const AdminStudioApp = lazy(() => import('./App'));

/**
 * Lightweight top-level route switcher so church members opening / or /view/YYYYMMDD
 * never download the heavy canvas/design/editor bundle.
 */
export function RootShell() {
  const [route, navigate] = useAppRoute();

  if (route.page === 'viewer') {
    return <PublicViewerPage slug={route.slug} onNavigate={navigate} />;
  }

  return (
    <Suspense
      fallback={
        <div className="login-shell">
          <div className="pv-loading">주보 스튜디오를 불러오는 중입니다…</div>
        </div>
      }
    >
      <AdminStudioApp />
    </Suspense>
  );
}
