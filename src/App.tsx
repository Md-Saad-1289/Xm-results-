import { useState, useEffect, useCallback, useMemo } from 'react';
import { AuthResponse, AuthUser, Project } from './types';
import { api, setAuthToken, setUnauthorizedHandler } from './services/api';
import { AuthScreen } from './components/AuthScreen';
import { HomeDashboard } from './components/HomeDashboard';
import { ProjectWorkspace } from './components/ProjectWorkspace';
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
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [pendingRedirectPath, setPendingRedirectPath] = useState<string | null>(() => {
    const initial = parsePathname(window.location.pathname);
    if (initial && (initial.page === 'dashboard' || initial.page === 'workspace')) {
      return buildRoutePath(initial);
    }
    return null;
  });

  const route = useMemo(() => parsePathname(pathname), [pathname]);

  const clearSessionState = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setProjects([]);
    setProjectsLoaded(false);
    localStorage.removeItem('active_project_id');
    navigate('/login', true);
  }, [navigate]);

  useEffect(() => {
    setUnauthorizedHandler(clearSessionState);
    return () => setUnauthorizedHandler(null);
  }, [clearSessionState]);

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
    if (!currentUser) {
      if (route?.page === 'register') {
        if (pathname !== '/register') navigate('/register', true);
      } else if (pathname !== '/login') {
        navigate('/login', true);
      }
      return;
    }

    if (!route || route.page === 'login' || route.page === 'register') {
      navigate('/projects', true);
      return;
    }

    const canonical = buildRoutePath(route);
    if (pathname !== canonical) {
      navigate(canonical, true);
    }
  }, [currentUser, route, pathname, navigate]);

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
      document.title =
        route?.page === 'register'
          ? `নতুন একাউন্ট | ${BASE_TITLE}`
          : `লগইন | ${BASE_TITLE}`;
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

  const handleAuthSuccess = ({ token, user }: AuthResponse) => {
    setAuthToken(token);
    setProjects([]);
    setProjectsLoaded(false);
    localStorage.removeItem('active_project_id');
    setCurrentUser(user);

    const targetPath = pendingRedirectPath || '/projects';
    setPendingRedirectPath(null);
    navigate(targetPath, true);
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

  const handleDeleteProject = async (id: string) => {
    await api.deleteProject(id);
    if (route?.page === 'workspace' && route.projectId === id) {
      navigate('/projects', true);
    }
    await loadProjects();
  };

  if (!currentUser) {
    const authMode: 'login' | 'register' = route?.page === 'register' ? 'register' : 'login';
    return (
      <AuthScreen
        mode={authMode}
        onModeChange={(nextMode) => navigate(nextMode === 'register' ? '/register' : '/login')}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const currentProject =
    route?.page === 'workspace' ? projects.find(p => p._id === route.projectId) : undefined;

  if (route?.page === 'workspace') {
    if (!currentProject) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="text-sm text-slate-500 animate-pulse">প্রজেক্ট লোড হচ্ছে...</div>
        </div>
      );
    }

    return (
      <ProjectWorkspace
        project={currentProject}
        currentUser={currentUser}
        activeTab={route.tab}
        resultView={route.resultView}
        studentId={route.studentId}
        onNavigateTab={(tab) =>
          navigate(buildRoutePath({ page: 'workspace', projectId: currentProject._id, tab }))
        }
        onNavigateResultView={(view, targetStudentId) =>
          navigate(
            buildRoutePath({
              page: 'workspace',
              projectId: currentProject._id,
              tab: 'results',
              resultView: view,
              studentId: targetStudentId
            })
          )
        }
        onBackToDashboard={handleBackToDashboard}
        onUpdateProject={handleUpdateProject}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <HomeDashboard
      projects={projects}
      loading={loading}
      currentUser={currentUser}
      onSelectProject={handleSelectProject}
      onCreateProject={handleCreateProject}
      onUpdateProject={handleUpdateProject}
      onDeleteProject={handleDeleteProject}
      onLogout={handleLogout}
    />
  );
}
