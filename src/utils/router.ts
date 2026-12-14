import { useState, useEffect, useCallback } from 'react';

export type WorkspaceTab = 'overview' | 'subjects' | 'students' | 'mark-entry' | 'results';

export type AppRoute =
  | { page: 'login' }
  | { page: 'register' }
  | { page: 'admin-setup' }
  | { page: 'admin' }
  | { page: 'dashboard' }
  | {
      page: 'workspace';
      projectId: string;
      tab: WorkspaceTab;
      resultView?: 'complete' | 'marksheet';
      studentId?: string;
    };

const VALID_TABS: readonly WorkspaceTab[] = [
  'overview',
  'subjects',
  'students',
  'mark-entry',
  'results'
];

export function parsePathname(pathname: string): AppRoute | null {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';

  if (cleanPath === '/login') {
    return { page: 'login' };
  }
  if (cleanPath === '/register') {
    return { page: 'register' };
  }
  if (cleanPath === '/admin-setup') {
    return { page: 'admin-setup' };
  }
  if (cleanPath === '/admin') {
    return { page: 'admin' };
  }
  if (cleanPath === '/projects') {
    return { page: 'dashboard' };
  }

  const parts = cleanPath.split('/').filter(Boolean);
  // /projects/:projectId[/tab[/...]]
  if (parts[0] === 'projects' && parts[1]) {
    const projectId = decodeURIComponent(parts[1]);

    if (parts.length === 2) {
      return { page: 'workspace', projectId, tab: 'overview' };
    }

    const tabPart = parts[2] as WorkspaceTab;
    if (VALID_TABS.includes(tabPart)) {
      if (tabPart === 'results') {
        if (parts[3] === 'complete' && parts.length === 4) {
          return {
            page: 'workspace',
            projectId,
            tab: 'results',
            resultView: 'complete'
          };
        }
        if (parts[3] === 'marksheet' && parts[4] && parts.length === 5) {
          return {
            page: 'workspace',
            projectId,
            tab: 'results',
            resultView: 'marksheet',
            studentId: decodeURIComponent(parts[4])
          };
        }
      }

      if (parts.length === 3) {
        return { page: 'workspace', projectId, tab: tabPart };
      }
    }

    // Any invalid sub-path under /projects/:projectId defaults to overview
    return { page: 'workspace', projectId, tab: 'overview' };
  }

  return null;
}

export function buildRoutePath(route: AppRoute): string {
  switch (route.page) {
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'admin-setup':
      return '/admin-setup';
    case 'admin':
      return '/admin';
    case 'dashboard':
      return '/projects';
    case 'workspace': {
      const encodedId = encodeURIComponent(route.projectId);
      const base = `/projects/${encodedId}/${route.tab}`;
      if (route.tab === 'results') {
        if (route.resultView === 'complete') {
          return `${base}/complete`;
        }
        if (route.resultView === 'marksheet' && route.studentId) {
          return `${base}/marksheet/${encodeURIComponent(route.studentId)}`;
        }
      }
      return base;
    }
  }
}

export function navigateTo(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function usePathname(): [string, (path: string, replace?: boolean) => void] {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    navigateTo(path, replace);
  }, []);

  return [pathname, navigate];
}
