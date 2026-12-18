import { useState, useEffect, useCallback, useMemo } from 'react';
import { AuthResponse, AuthUser, ImpersonationAdmin, Project, ProjectEntryMode } from './types';
import { api, setAuthToken, setUnauthorizedHandler } from './services/api';
import { AuthScreen } from './components/AuthScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { HomeDashboard } from './components/HomeDashboard';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { AppLogo } from './components/AppLogo';
import { Shield, ArrowLeft } from 'lucide-react';
import { buildRoutePath, parsePathname, usePathname, WorkspaceTab } from './utils/router';

const BASE_TITLE = 'পরীক্ষা নম্বর ও ফলাফল ব্যবস্থাপনা পদ্ধতি';

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: 'সারসংক্ষেপ',
  subjects: 'বিষয়সমূহ',
  students: 'শিক্ষার্থীবৃন্দ',
  'mark-entry': 'নম্বর এন্ট্রি',
  results: 'ফলাফল'
};

export default function App() {
  const [pathname, navigate] = usePathname();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [impersonatedBy, setImpersonatedBy] = useState<ImpersonationAdmin | null>(null);
  const [exitingImpersonation, setExitingImpersonation] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [pendingRedirectPath, setPendingRedirectPath] = useState<string | null>(() => {
    const initial = parsePathname(window.location.pathname);
    if (initial && (initial.page === 'dashboard' || initial.page === 'workspace' || initial.page === 'admin')) {
      return buildRoutePath(initial);
    }
    return null;
  });

  const route = useMemo(() => parsePathname(pathname), [pathname]);

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setImpersonatedBy(null);
    setProjects([]);
    setProjectsLoaded(false);
    localStorage.removeItem('active_project_id');
    navigate('/login', true);
  }, [navigate]);

  useEffect(() => {
    setUnauthorizedHandler(clearSessionState);
    return () => setUnauthorizedHandler(null);
  }, [clearSessionState]);

  // Restore active session from HttpOnly cookie on browser reload
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { user, impersonatedBy: imp } = await api.getMe(true);
        if (!active) return;
        setCurrentUser(user);
        setImpersonatedBy(imp ?? null);
        setPendingRedirectPath(null);
      } catch {
        if (!active) return;
        setCurrentUser(null);
        setImpersonatedBy(null);
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load projects only for the authenticated user
  const loadProjects = useCallback(async () => {
    if (!currentUser) {
      setProjects([]);
      setProjectsLoaded(false);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await api.getProjects();
      setProjects(data);
      setProjectsLoaded(true);
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      loadProjects();
    }
  }, [currentUser, loadProjects]);

  // Canonical URL synchronization for logged-out & logged-in states
  useEffect(() => {
    if (authChecking) return;

    if (!currentUser) {
      if (route?.page === 'register') {
        if (pathname !== '/register') navigate('/register', true);
      } else if (route?.page === 'admin-setup') {
        if (pathname !== '/admin-setup') navigate('/admin-setup', true);
      } else if (pathname !== '/login') {
        navigate('/login', true);
      }
      return;
    }

    if (!route || route.page === 'login' || route.page === 'register' || route.page === 'admin-setup') {
      navigate(currentUser.role === 'admin' && !impersonatedBy ? '/admin' : '/projects', true);
      return;
    }

    if (route.page === 'admin' && (currentUser.role !== 'admin' || !!impersonatedBy)) {
      navigate('/projects', true);
      return;
    }

    const canonical = buildRoutePath(route);
    if (pathname !== canonical) {
      navigate(canonical, true);
    }
  }, [authChecking, currentUser, impersonatedBy, route, pathname, navigate]);

  // Redirect to /projects if URL points to a non-existent or unowned project once loaded
  useEffect(() => {
    if (!currentUser || !projectsLoaded || !route || route.page !== 'workspace') return;
    const found = projects.some(p => p._id === route.projectId);
    if (!found) {
      navigate('/projects', true);
    }
  }, [currentUser, projectsLoaded, projects, route, navigate]);

  // Keep document title synchronized with the active page URL
  useEffect(() => {
    if (!currentUser) {
      if (route?.page === 'register') {
        document.title = `নতুন একাউন্ট | ${BASE_TITLE}`;
      } else if (route?.page === 'admin-setup') {
        document.title = `অ্যাডমিন সেটআপ | ${BASE_TITLE}`;
      } else {
        document.title = `লগইন | ${BASE_TITLE}`;
      }
      return;
    }

    if (route?.page === 'admin') {
      document.title = `অ্যাডমিন প্যানেল | ${BASE_TITLE}`;
      return;
    }

    if (route?.page === 'workspace') {
      const project = projects.find(p => p._id === route.projectId);
      const projectLabel = project ? project.name : 'প্রজেক্ট';
      if (route.tab === 'results' && route.resultView === 'complete') {
        document.title = `সম্পূর্ণ ফলাফল তালিকা - ${projectLabel} | ${BASE_TITLE}`;
      } else if (route.tab === 'results' && route.resultView === 'marksheet') {
        document.title = `মার্কশিট - ${projectLabel} | ${BASE_TITLE}`;
      } else {
        document.title = `${TAB_TITLES[route.tab]} - ${projectLabel} | ${BASE_TITLE}`;
      }
      return;
    }

    document.title = `সকল প্রজেক্ট | ${BASE_TITLE}`;
  }, [currentUser, route, projects]);

  const handleAuthSuccess = ({ token, user, impersonatedBy: imp }: AuthResponse) => {
    setAuthToken(token);
    setProjects([]);
    setProjectsLoaded(false);
    localStorage.removeItem('active_project_id');
    setCurrentUser(user);
    setImpersonatedBy(imp ?? null);

    let targetPath = pendingRedirectPath;
    if (
      !targetPath ||
      (targetPath === '/admin' && (user.role !== 'admin' || !!imp)) ||
      (targetPath === '/projects' && user.role === 'admin' && !imp)
    ) {
      targetPath = user.role === 'admin' && !imp ? '/admin' : '/projects';
    }
    setPendingRedirectPath(null);
    navigate(targetPath, true);
  };

  const handleImpersonateUser = async (userId: string) => {
    const res = await api.impersonateAdminUser(userId);
    setAuthToken(res.token);
    setProjects([]);
    setProjectsLoaded(false);
    localStorage.removeItem('active_project_id');
    setCurrentUser(res.user);
    setImpersonatedBy(res.impersonatedBy ?? null);
    setPendingRedirectPath(null);
    navigate('/projects', true);
  };

  const handleStopImpersonation = async () => {
    if (exitingImpersonation) return;
    try {
      setExitingImpersonation(true);
      const res = await api.stopImpersonation();
      setAuthToken(res.token);
      setProjects([]);
      setProjectsLoaded(false);
      localStorage.removeItem('active_project_id');
      setImpersonatedBy(null);
      setCurrentUser(res.user);
      navigate('/admin', true);
    } catch {
      clearSessionState();
    } finally {
      setExitingImpersonation(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout API errors and clear client session immediately
    } finally {
      setPendingRedirectPath(null);
      clearSessionState();
    }
  };

  const handleSelectProject = (project: Project) => {
    navigate(buildRoutePath({ page: 'workspace', projectId: project._id, tab: 'overview' }));
  };

  const handleBackToDashboard = () => {
    navigate('/projects');
    loadProjects();
  };

  const handleCreateProject = async (name: string, totalWorkingDays: number) => {
    const created = await api.createProject(name, totalWorkingDays);
    await loadProjects();
    navigate(buildRoutePath({ page: 'workspace', projectId: created._id, tab: 'overview' }));
  };

  const handleUpdateProject = async (
    id: string,
    name: string,
    totalWorkingDays: number,
    meta?: { instituteName?: string; examName?: string; className?: string; sectionName?: string }
  ) => {
    const updated = await api.updateProject(id, name, totalWorkingDays, meta);
    setProjects(prev => prev.map(p => (p._id === id ? updated : p)));
  };

  const handleChangeEntryMode = async (id: string, entryMode: ProjectEntryMode) => {
    const updated = await api.updateProjectEntryMode(id, entryMode);
    setProjects(prev => prev.map(p => (p._id === id ? updated : p)));
  };

  const handleDeleteProject = async (id: string) => {
    await api.deleteProject(id);
    if (route?.page === 'workspace' && route.projectId === id) {
      navigate('/projects', true);
    }
    await loadProjects();
  };

  const activeWorkspaceProjectId =
    route?.page === 'workspace' ? route.projectId : undefined;

  const handleNavigateTab = useCallback(
    (tab: WorkspaceTab) => {
      if (!activeWorkspaceProjectId) return;
      navigate(buildRoutePath({ page: 'workspace', projectId: activeWorkspaceProjectId, tab }));
    },
    [activeWorkspaceProjectId, navigate]
  );

  const handleNavigateResultView = useCallback(
    (view?: 'complete' | 'marksheet', targetStudentId?: string) => {
      if (!activeWorkspaceProjectId) return;
      navigate(
        buildRoutePath({
          page: 'workspace',
          projectId: activeWorkspaceProjectId,
          tab: 'results',
          resultView: view,
          studentId: targetStudentId
        })
      );
    },
    [activeWorkspaceProjectId, navigate]
  );

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3 p-6">
        <AppLogo size="md" />
        <div className="text-sm text-slate-500 animate-pulse">সেশন যাচাই হচ্ছে...</div>
      </div>
    );
  }

  if (!currentUser) {
    const authMode: 'login' | 'register' | 'admin-setup' =
      route?.page === 'register'
        ? 'register'
        : route?.page === 'admin-setup'
        ? 'admin-setup'
        : 'login';

    return (
      <AuthScreen
        mode={authMode}
        onModeChange={(nextMode) =>
          navigate(
            nextMode === 'register'
              ? '/register'
              : nextMode === 'admin-setup'
              ? '/admin-setup'
              : '/login'
          )
        }
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  if (route?.page === 'admin' && currentUser.role === 'admin' && !impersonatedBy) {
    return (
      <AdminDashboard
        currentUser={currentUser}
        onOpenProjects={() => navigate('/projects')}
        onImpersonateUser={handleImpersonateUser}
        onLogout={handleLogout}
      />
    );
  }

  const impersonationBanner = impersonatedBy ? (
    <div className="bg-indigo-950 text-white px-3 sm:px-6 py-2 text-xs border-b border-indigo-800 print:hidden">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            অ্যাডমিন ভিউ: আপনি এখন <strong>{currentUser.name}</strong> (
            <span className="font-mono-numbers">{currentUser.mobileNo}</span>) অ্যাকাউন্টে প্রবেশ করেছেন
          </span>
        </div>
        <button
          type="button"
          disabled={exitingImpersonation}
          onClick={handleStopImpersonation}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-indigo-950 hover:bg-indigo-50 font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{exitingImpersonation ? 'ফিরছে...' : 'অ্যাডমিন প্যানেলে ফিরুন'}</span>
        </button>
      </div>
    </div>
  ) : null;

  const currentProject =
    route?.page === 'workspace' ? projects.find(p => p._id === route.projectId) : undefined;

  if (route?.page === 'workspace') {
    if (!currentProject) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
          {impersonationBanner}
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-sm text-slate-500 animate-pulse">প্রজেক্ট লোড হচ্ছে...</div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col">
        {impersonationBanner}
        <ProjectWorkspace
          project={currentProject}
          currentUser={currentUser}
          activeTab={route.tab}
          resultView={route.resultView}
          studentId={route.studentId}
          onNavigateTab={handleNavigateTab}
          onNavigateResultView={handleNavigateResultView}
          onBackToDashboard={handleBackToDashboard}
          onUpdateProject={handleUpdateProject}
          onChangeEntryMode={handleChangeEntryMode}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {impersonationBanner}
      <HomeDashboard
        projects={projects}
        loading={loading}
        currentUser={currentUser}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onUpdateProject={handleUpdateProject}
        onDeleteProject={handleDeleteProject}
        onOpenAdminPanel={currentUser.role === 'admin' && !impersonatedBy ? () => navigate('/admin') : undefined}
        onLogout={handleLogout}
      />
    </div>
  );
}
