import { useCallback, useEffect, useState } from 'react';

export type AppRoute =
  | { page: 'viewer'; slug?: string }
  | { page: 'login' }
  | { page: 'admin' }
  | { page: 'data' }
  | { page: 'design' }
  | { page: 'print'; slug?: string };

/**
 * GitHub Pages 서브경로(/worship-guide/antigravity/)로 배포된 경우 해시 라우팅(#/view/20250701)을 사용하고,
 * Vercel 또는 로컬 루트(/)에서는 깔끔한 History API 경로(/view/20250701)를 사용한다.
 */
export function usesHashRouting(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host.endsWith('github.io');
}

function normalizePath(raw: string): string {
  const cleaned = raw.replace(/^#/, '').split('?')[0].replace(/\/+$/, '');
  return cleaned || '/';
}

export function parseRoute(rawPath?: string): AppRoute {
  const hashMode = usesHashRouting();
  const path = normalizePath(
    rawPath ?? (hashMode ? window.location.hash || '/' : window.location.pathname || '/'),
  );

  // /view or /view/20250701
  if (path === '/view') return { page: 'viewer' };
  if (path.startsWith('/view/')) {
    const slug = decodeURIComponent(path.slice('/view/'.length)).trim();
    return { page: 'viewer', slug: slug || undefined };
  }

  // /admin/*
  if (path === '/admin/login') return { page: 'login' };
  if (path === '/admin/data') return { page: 'data' };
  if (path === '/admin/design') return { page: 'design' };
  if (path === '/admin/print') return { page: 'print' };
  if (path.startsWith('/admin/print/')) {
    const slug = decodeURIComponent(path.slice('/admin/print/'.length)).trim();
    return { page: 'print', slug: slug || undefined };
  }
  if (path === '/admin') return { page: 'admin' };

  // Default root opens public church member viewer (/view)
  return { page: 'viewer' };
}

export function buildPath(route: AppRoute): string {
  switch (route.page) {
    case 'viewer':
      return route.slug ? `/view/${encodeURIComponent(route.slug)}` : '/view';
    case 'login':
      return '/admin/login';
    case 'data':
      return '/admin/data';
    case 'design':
      return '/admin/design';
    case 'print':
      return route.slug ? `/admin/print/${encodeURIComponent(route.slug)}` : '/admin/print';
    case 'admin':
    default:
      return '/admin';
  }
}

/** 공유하기용 절대 URL 생성 (Vercel: https://domain/view/20250701) */
export function buildShareUrl(slug: string): string {
  if (typeof window === 'undefined') return `/view/${slug}`;
  const path = `/view/${encodeURIComponent(slug)}`;
  if (usesHashRouting()) {
    const base = window.location.href.split('#')[0];
    return `${base}#${path}`;
  }
  return `${window.location.origin}${path}`;
}

export function navigateTo(route: AppRoute, replace = false) {
  const path = buildPath(route);
  if (usesHashRouting()) {
    const targetHash = `#${path}`;
    if (replace) {
      window.location.replace(`${window.location.href.split('#')[0]}${targetHash}`);
    } else {
      window.location.hash = targetHash;
    }
    window.dispatchEvent(new Event('app-route-change'));
    return;
  }
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
  window.dispatchEvent(new Event('app-route-change'));
}

export function useAppRoute(): [AppRoute, (next: AppRoute, replace?: boolean) => void] {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute());

  useEffect(() => {
    const sync = () => setRoute(parseRoute());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    window.addEventListener('app-route-change', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('app-route-change', sync);
    };
  }, []);

  const go = useCallback((next: AppRoute, replace = false) => {
    navigateTo(next, replace);
  }, []);

  return [route, go];
}
