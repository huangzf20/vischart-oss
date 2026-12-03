import type { Session } from '@supabase/supabase-js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AppCrashScreen } from './components/AppCrashScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthPage } from './components/auth/AuthPage';
import { CanvasPage } from './pages/CanvasPage';
import { ChartsPage } from './pages/ChartsPage';
import { CreatePage } from './pages/CreatePage';
import { HomePage } from './pages/HomePage';
import { LegalPage } from './pages/LegalPage';
import { PricingPage } from './pages/PricingPage';
import { ProjectWorkspace } from './pages/ProjectWorkspace';
import { SharedCanvasPage } from './pages/SharedCanvasPage';
import {
  CHARTS_ROUTE,
  CREATE_ROUTE,
  HOME_ROUTE,
  PROJECTS_ROUTE,
  getCanvasProjectFromPath,
  getCanvasProjectPath,
  getShareTokenFromPath,
  isChartsRoute,
  isCreateRoute,
  isLegalRoute,
  isPricingRoute,
  isPrivacyRoute,
  isProjectsRoute,
  isProtectedRoute,
  isTermsRoute,
  storeProtectedDestination,
  takeProtectedDestination,
  type ProtectedDestination,
} from './lib/appRoutes';
import { saveCanvasDocument } from './lib/canvasDocumentStore';
import type { CanvasDocument } from './lib/canvasModel';
import { buildBlankProject, createBlankCanvasDocument } from './lib/createFlow';
import { clearCredits, refreshCredits } from './lib/creditsStore';
import { sampleProjects, type WorkspaceProject } from './lib/projectCatalog';
import { supabase } from './lib/supabase';
import { upsertWorkspaceProject } from './lib/upsertWorkspaceProject';

const AUTH_CALLBACK_PATH = '/auth/callback';

function AppRoutes() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [projects, setProjects] = useState<WorkspaceProject[]>(sampleProjects);
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | undefined>();
  const [isAuthRequested, setIsAuthRequested] = useState(false);
  const creditAccountRef = useRef<string | null>(null);
  const canvasLeaveFlushRef = useRef<(() => Promise<void>) | null>(null);
  const selectedProject = getCanvasProjectFromPath(pathname, projects);
  const isCreatePage = isCreateRoute(pathname);
  const isProjectsPage = isProjectsRoute(pathname);
  const isChartsPage = isChartsRoute(pathname);

  useEffect(() => {
    const handlePopState = () => {
      const nextPath = window.location.pathname;
      // URL already changed; keep CanvasPage mounted until flush finishes so
      // browser Back matches the top-left back button's save-then-leave behavior.
      void (async () => {
        try {
          await canvasLeaveFlushRef.current?.();
        } finally {
          setPathname(nextPath);
        }
      })();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (isLegalRoute(pathname)) {
      const section = document.getElementById(window.location.hash.slice(1));
      if (section) {
        section.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const authClient = supabase;
    if (!authClient) {
      setIsAuthLoading(false);
      return;
    }

    let isMounted = true;
    const applySession = async (nextSession: Session | null) => {
      if (!isMounted) return;
      if (nextSession && !nextSession.user.email) {
        setAuthError('Your sign-in provider did not provide an email address. Please use an account with email access.');
        await authClient.auth.signOut();
        return;
      }
      setAuthError(undefined);
      const nextCreditAccount = nextSession?.user.id ?? null;
      if (creditAccountRef.current !== nextCreditAccount) {
        clearCredits();
        creditAccountRef.current = nextCreditAccount;
      }
      setSession(nextSession);
      setIsAuthLoading(false);
      if (nextSession) {
        void refreshCredits();
      } else {
        clearCredits();
      }
    };

    void authClient.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAuthError(error.message);
        setSession(null);
        setIsAuthLoading(false);
        return;
      }
      void applySession(data.session);
    });

    const { data: listener } = authClient.auth.onAuthStateChange((_event, nextSession) => {
      void applySession(nextSession);
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const navigate = (nextPath: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  };

  const openProject = (project: WorkspaceProject) => {
    // Project list comes from Supabase; register it locally so canvas route
    // resolution (getCanvasProjectFromPath) can find it instead of falling
    // through to the home page.
    setProjects((current) => upsertWorkspaceProject(current, project));
    navigate(getCanvasProjectPath(project.id));
  };

  const closeCanvasPage = () => {
    navigate(HOME_ROUTE);
  };

  const openCreatePage = () => {
    navigate(CREATE_ROUTE);
  };

  const handleCreateProject = (
    project: WorkspaceProject,
    canvasDocument?: CanvasDocument,
  ) => {
    if (canvasDocument) {
      saveCanvasDocument(project.id, canvasDocument);
    }
    setProjects((current) => [project, ...current]);
    openProject(project);
  };

  const openBlankCanvas = (replace = false) => {
    const project = buildBlankProject();
    saveCanvasDocument(project.id, createBlankCanvasDocument());
    setProjects((current) => [project, ...current]);
    navigate(getCanvasProjectPath(project.id), replace);
  };

  const openProtectedDestination = (
    destination: ProtectedDestination,
    replace = false,
  ) => {
    if (destination === 'blank-canvas') {
      openBlankCanvas(replace);
      return;
    }

    const destinationPaths: Record<Exclude<ProtectedDestination, 'blank-canvas'>, string> = {
      charts: CHARTS_ROUTE,
      compose: CREATE_ROUTE,
      projects: PROJECTS_ROUTE,
    };
    navigate(destinationPaths[destination], replace);
  };

  const requestProtectedDestination = (destination: ProtectedDestination) => {
    if (session) {
      openProtectedDestination(destination);
      return;
    }

    storeProtectedDestination(window.sessionStorage, destination);
    setIsAuthRequested(true);
  };

  useEffect(() => {
    if (isAuthLoading || !session || isLegalRoute(pathname) || isPricingRoute(pathname)) {
      return;
    }

    const destination = takeProtectedDestination(window.sessionStorage);
    if (destination) {
      setIsAuthRequested(false);
      openProtectedDestination(destination, pathname === AUTH_CALLBACK_PATH);
      return;
    }

    if (pathname === AUTH_CALLBACK_PATH) {
      navigate(HOME_ROUTE, true);
    }
  }, [isAuthLoading, session]);

  useEffect(() => {
    if (isAuthLoading || session || !isProtectedRoute(pathname)) {
      return;
    }

    const destination: ProtectedDestination = isCreatePage
      ? 'compose'
      : isChartsPage
        ? 'charts'
        : 'projects';
    storeProtectedDestination(window.sessionStorage, destination);
  }, [isAuthLoading, isChartsPage, isCreatePage, pathname, session]);

  const closeAuthPage = () => {
    takeProtectedDestination(window.sessionStorage);
    setIsAuthRequested(false);
    if (pathname === AUTH_CALLBACK_PATH || isProtectedRoute(pathname)) {
      navigate(HOME_ROUTE, true);
    }
  };

  const shareToken = getShareTokenFromPath(pathname);
  if (shareToken) {
    return <SharedCanvasPage token={shareToken} />;
  }

  if (isTermsRoute(pathname)) {
    return <LegalPage id="terms" />;
  }
  if (isPrivacyRoute(pathname)) {
    return <LegalPage id="privacy" />;
  }
  if (isPricingRoute(pathname)) {
    return <PricingPage />;
  }

  if (isAuthLoading) {
    return <AuthPage pending message={authError} />;
  }

  if (
    !session &&
    (isAuthRequested || pathname === AUTH_CALLBACK_PATH || isProtectedRoute(pathname))
  ) {
    return <AuthPage message={authError} onBack={closeAuthPage} />;
  }

  const homePage = (
    <HomePage
      onOpenCanvas={() => requestProtectedDestination('blank-canvas')}
      onOpenCharts={() => requestProtectedDestination('charts')}
      onOpenCompose={() => requestProtectedDestination('compose')}
      onOpenProjects={() => requestProtectedDestination('projects')}
      onSignIn={() => setIsAuthRequested(true)}
      user={session?.user ?? null}
    />
  );

  if (!session) {
    return homePage;
  }

  if (selectedProject) {
    return (
      <CanvasPage
        key={selectedProject.id}
        project={selectedProject}
        onBack={() => navigate(PROJECTS_ROUTE)}
        userId={session.user.id}
        leaveFlushRef={canvasLeaveFlushRef}
        onProjectUpdated={(project) => {
          setProjects((current) => upsertWorkspaceProject(current, project));
        }}
      />
    );
  }

  if (isCreatePage) {
    return (
      <CreatePage
        onBack={closeCanvasPage}
        onCreateProject={handleCreateProject}
        onOpenCharts={() => navigate(CHARTS_ROUTE)}
        onOpenProjects={() => navigate(PROJECTS_ROUTE)}
        user={session.user}
      />
    );
  }

  if (isProjectsPage) {
    return (
      <ProjectWorkspace
        onCreateBlank={() => openBlankCanvas()}
        onGoHome={closeCanvasPage}
        onOpenCharts={() => navigate(CHARTS_ROUTE)}
        onOpenCreate={openCreatePage}
        onOpenProject={openProject}
        onProjectTouched={(project) => {
          setProjects((current) => upsertWorkspaceProject(current, project));
        }}
        user={session.user}
      />
    );
  }

  if (isChartsPage) {
    return (
      <ChartsPage
        onGoHome={closeCanvasPage}
        onOpenCompose={openCreatePage}
        onOpenProjects={() => navigate(PROJECTS_ROUTE)}
        user={session.user}
      />
    );
  }

  return homePage;
}

function App() {
  return (
    <ErrorBoundary
      fallback={(error, reset) => <AppCrashScreen error={error} onRetry={reset} />}
      label="app root"
    >
      <AppRoutes />
    </ErrorBoundary>
  );
}

export default App;
