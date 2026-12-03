import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  AppMode,
  Language,
  NavSection,
  Project,
  StepId,
  StaleModuleMap,
} from '../types';
import { DEMO_PROJECTS } from '../data/demoProjects';
import {
  AiDiagnosticsState,
  AiHealthStatus,
  checkAiHealth,
  testAiConnection,
  testAiSearchGrounding,
} from '../services/aiService';

const STORAGE_KEY = 'culturelens_workspace_v1';

interface PersistedWorkspace {
  projects: Project[];
  activeProjectId: string;
  activeMarketId: string;
  navSection: NavSection;
  lang: Language;
  mode: AppMode;
  lastSavedAt: string;
  v2Initialized?: boolean;
}

interface StoreContextValue {
  projects: Project[];
  activeProject: Project | undefined;
  activeProjectId: string;
  activeMarketId: string;
  navSection: NavSection;
  lang: Language;
  mode: AppMode;
  aiHealth: AiHealthStatus;
  aiDiagnostics: AiDiagnosticsState;
  refreshAiHealth: () => Promise<AiHealthStatus>;
  runAiDiagnostics: () => Promise<void>;
  saveStatus: 'saved' | 'saving';
  lastSavedAt: string;
  toast: { message: string; type: 'success' | 'info' | 'error' } | null;

  setNavSection: (section: NavSection) => void;
  setActiveProjectId: (id: string) => void;
  setActiveMarketId: (marketId: string) => void;
  setLang: (lang: Language) => void;
  setMode: (mode: AppMode) => void;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
  clearToast: () => void;

  createProject: (project: Project, targetSection?: NavSection) => void;
  loadDemoProject: (demoId: string) => void;
  updateProject: (
    projectId: string,
    updater: (prev: Project) => Project,
    options?: { markStale?: (keyof StaleModuleMap)[] }
  ) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  saveNow: () => void;
  resetDemoData: () => void;
  markStepCompleted: (projectId: string, step: StepId) => void;
  clearStaleModule: (projectId: string, mod: keyof StaleModuleMap) => void;
}

const CultureLensContext = createContext<StoreContextValue | null>(null);

function loadInitialWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedWorkspace;
      if (Array.isArray(parsed.projects)) {
        // V2 migration: preserve all user-created projects; do not auto-load V1 demo projects on startup
        if (!parsed.v2Initialized) {
          const userProjects = parsed.projects.filter((p) => !p.isDemo);
          const nextActive = userProjects.find((p) => p.id === parsed.activeProjectId) || userProjects[0];
          return {
            projects: userProjects,
            activeProjectId: nextActive?.id || '',
            activeMarketId: nextActive?.markets[0]?.id || 'all',
            navSection: 'dashboard',
            lang: parsed.lang || 'zh',
            mode: 'live',
            lastSavedAt: new Date().toISOString(),
            v2Initialized: true,
          };
        }
        return {
          ...parsed,
          mode: parsed.mode || 'live',
          v2Initialized: true,
        };
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    projects: [],
    activeProjectId: '',
    activeMarketId: 'all',
    navSection: 'dashboard',
    lang: 'zh',
    mode: 'live',
    lastSavedAt: new Date().toISOString(),
    v2Initialized: true,
  };
}

export function CultureLensProvider({ children }: { children: React.ReactNode }) {
  const initial = loadInitialWorkspace();

  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [activeProjectId, setActiveProjectIdState] = useState<string>(initial.activeProjectId);
  const [activeMarketId, setActiveMarketId] = useState<string>(initial.activeMarketId);
  const [navSection, setNavSectionState] = useState<NavSection>(initial.navSection);
  const [lang, setLang] = useState<Language>(initial.lang);
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string>(initial.lastSavedAt);
  const [aiHealth, setAiHealth] = useState<AiHealthStatus>({
    ok: false,
    serverState: 'checking',
    keyState: 'checking',
    aiConfigured: false,
    model: 'gemini-4-hydrogen',
  });
  const [aiDiagnostics, setAiDiagnostics] = useState<AiDiagnosticsState>({
    modelState: 'untested',
    searchState: 'untested',
  });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  const refreshAiHealth = useCallback(async () => {
    setAiHealth((prev) => ({
      ...prev,
      serverState: 'checking',
      keyState: 'checking',
    }));
    const health = await checkAiHealth();
    setAiHealth(health);
    return health;
  }, []);

  const runAiDiagnostics = useCallback(async () => {
    const health = await refreshAiHealth();
    const testedAt = new Date().toISOString();

    if (health.serverState !== 'available') {
      setAiDiagnostics({
        modelState: 'failed',
        modelErrorCode: 'AI_NETWORK_ERROR',
        modelErrorDetail:
          lang === 'zh'
            ? `服务端接口不可用或返回异常（${health.errorDetail || '请检查 /api/health'}），暂无法执行模型连接测试。`
            : `Server endpoint unavailable (${health.errorDetail || 'check /api/health'}).`,
        searchState: 'error',
        searchErrorDetail:
          lang === 'zh'
            ? '因服务端接口异常，未执行 Google Search 测试。'
            : 'Google Search test skipped because server endpoint is unavailable.',
        lastTestedAt: testedAt,
      });
      return;
    }

    if (health.keyState !== 'configured') {
      setAiDiagnostics({
        modelState: 'failed',
        modelErrorCode: 'AI_NOT_CONFIGURED',
        modelErrorDetail:
          lang === 'zh'
            ? '服务端接口正常，但未检测到 GEMINI_API_KEY / GOOGLE_API_KEY。'
            : 'Server endpoint is healthy, but GEMINI_API_KEY / GOOGLE_API_KEY is not configured.',
        searchState: 'error',
        searchErrorCode: 'AI_NOT_CONFIGURED',
        searchErrorDetail:
          lang === 'zh'
            ? '未配置服务端密钥，未执行 Google Search 测试。'
            : 'Skipped Google Search test because server API key is missing.',
        lastTestedAt: testedAt,
      });
      return;
    }

    setAiDiagnostics({
      modelState: 'testing',
      searchState: 'testing',
    });

    try {
      const conn = await testAiConnection(lang);
      setAiDiagnostics((prev) => ({
        ...prev,
        modelState: 'connected',
        modelUsed: conn.modelUsed,
        modelLatencyMs: conn.latencyMs,
        modelReply: conn.reply,
        modelErrorCode: undefined,
        modelErrorDetail: undefined,
        searchState: 'testing',
      }));

      try {
        const searchRes = await testAiSearchGrounding(lang);
        setAiDiagnostics((prev) => ({
          ...prev,
          searchState: searchRes.searchAvailable ? 'available' : searchRes.status,
          searchChunkCount: searchRes.chunkCount,
          searchSampleTitle: searchRes.sampleTitle,
          searchErrorCode: searchRes.errorCode,
          searchErrorDetail: searchRes.detail,
          lastTestedAt: new Date().toISOString(),
        }));
      } catch (searchErr: any) {
        setAiDiagnostics((prev) => ({
          ...prev,
          searchState: 'error',
          searchErrorCode: searchErr?.code || 'AI_SEARCH_UNAVAILABLE',
          searchErrorDetail: searchErr?.message || 'Search grounding test failed.',
          lastTestedAt: new Date().toISOString(),
        }));
      }
    } catch (connErr: any) {
      setAiDiagnostics({
        modelState: 'failed',
        modelErrorCode: connErr?.code || 'AI_UPSTREAM_ERROR',
        modelErrorDetail: connErr?.message || 'Connection test failed.',
        searchState: 'error',
        searchErrorDetail:
          lang === 'zh'
            ? '基础模型连接未通过，未继续执行 Google Search 测试。'
            : 'Skipped Google Search test because base model connection failed.',
        lastTestedAt: new Date().toISOString(),
      });
    }
  }, [lang, refreshAiHealth]);

  useEffect(() => {
    void refreshAiHealth();
  }, [refreshAiHealth]);

  const persistNow = useCallback(
    (
      nextProjects: Project[],
      nextProjId: string,
      nextMktId: string,
      nextNav: NavSection,
      nextLang: Language,
      nextMode: AppMode
    ) => {
      const ts = new Date().toISOString();
      const data: PersistedWorkspace = {
        projects: nextProjects,
        activeProjectId: nextProjId,
        activeMarketId: nextMktId,
        navSection: nextNav,
        lang: nextLang,
        mode: nextMode,
        lastSavedAt: ts,
        v2Initialized: true,
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // storage quota fallback
      }
      setLastSavedAt(ts);
      setSaveStatus('saved');
    },
    []
  );

  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      persistNow(projects, activeProjectId, activeMarketId, navSection, lang, mode);
    }, 300);
    return () => clearTimeout(timer);
  }, [projects, activeProjectId, activeMarketId, navSection, lang, mode, persistNow]);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const setActiveProjectId = useCallback(
    (id: string) => {
      setActiveProjectIdState(id);
      const found = projects.find((p) => p.id === id);
      if (found) {
        setActiveMarketId(found.markets[0]?.id || 'all');
        // Automatically use Demo Mode only when user opens an explicitly loaded Demo Example project,
        // and Live AI Mode for all user-created projects.
        setMode(found.isDemo ? 'demo' : 'live');
      }
    },
    [projects]
  );

  const setNavSection = useCallback(
    (section: NavSection) => {
      setNavSectionState(section);
      if (section.startsWith('step') && activeProject) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === activeProject.id ? { ...p, currentStep: section as StepId } : p
          )
        );
      }
    },
    [activeProject]
  );

  const createProject = useCallback((project: Project, targetSection: NavSection = 'step1') => {
    setProjects((prev) => [project, ...prev]);
    setActiveProjectIdState(project.id);
    setActiveMarketId(project.markets[0]?.id || 'all');
    setMode('live');
    setNavSectionState(targetSection);
  }, []);

  const loadDemoProject = useCallback(
    (demoId: string) => {
      const template = DEMO_PROJECTS.find((d) => d.id === demoId);
      if (!template) return;
      const cloned: Project = JSON.parse(JSON.stringify(template));
      setProjects((prev) => {
        const withoutExisting = prev.filter((p) => p.id !== cloned.id);
        return [cloned, ...withoutExisting];
      });
      setActiveProjectIdState(cloned.id);
      setActiveMarketId(cloned.markets[0]?.id || 'all');
      setMode('demo');
      setNavSectionState(cloned.currentStep || 'step1');
      showToast(
        lang === 'zh'
          ? `已加载示例项目：${cloned.name}（Demo 查看模式）`
          : `Loaded example project: ${cloned.name} (Demo Mode)`,
        'info'
      );
    },
    [lang, showToast]
  );

  const updateProject = useCallback(
    (
      projectId: string,
      updater: (prev: Project) => Project,
      options?: { markStale?: (keyof StaleModuleMap)[] }
    ) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const updated = updater(p);
          const staleModules = { ...(updated.staleModules || {}) };
          if (options?.markStale) {
            options.markStale.forEach((k) => {
              staleModules[k] = true;
            });
          }
          return {
            ...updated,
            staleModules,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    []
  );

  const duplicateProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const now = new Date().toISOString();
      const copy: Project = {
        ...JSON.parse(JSON.stringify(target)),
        id: `proj-${Date.now()}`,
        name: `${target.name} (${lang === 'zh' ? '副本' : 'Copy'})`,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [copy, ...prev]);
      setActiveProjectIdState(copy.id);
      setMode('live');
      showToast(lang === 'zh' ? '已复制项目（可直接使用 Live AI 分析）' : 'Project duplicated', 'success');
    },
    [projects, lang, showToast]
  );

  const deleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        if (activeProjectId === projectId) {
          const fallback = next[0];
          setActiveProjectIdState(fallback ? fallback.id : '');
          setActiveMarketId(fallback?.markets[0]?.id || 'all');
          if (!fallback) setNavSectionState('dashboard');
        }
        return next;
      });
      showToast(lang === 'zh' ? '已删除项目' : 'Project deleted', 'info');
    },
    [activeProjectId, lang, showToast]
  );

  const saveNow = useCallback(() => {
    persistNow(projects, activeProjectId, activeMarketId, navSection, lang, mode);
    showToast(lang === 'zh' ? '所有项目数据已保存至本地工作台' : 'Workspace saved locally', 'success');
  }, [projects, activeProjectId, activeMarketId, navSection, lang, mode, persistNow, showToast]);

  const resetDemoData = useCallback(() => {
    setProjects((prev) => prev.filter((p) => !p.isDemo));
    setActiveProjectIdState((prevId) => (prevId.startsWith('demo-') ? '' : prevId));
    setMode('live');
    setNavSectionState('dashboard');
    showToast(
      lang === 'zh' ? '已移除所有示例项目并重置为空白 Live AI 工作台' : 'Cleared example projects',
      'info'
    );
  }, [lang, showToast]);

  const markStepCompleted = useCallback((projectId: string, step: StepId) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const completed = p.completedSteps.includes(step)
          ? p.completedSteps
          : [...p.completedSteps, step];
        return { ...p, completedSteps: completed, updatedAt: new Date().toISOString() };
      })
    );
  }, []);

  const clearStaleModule = useCallback((projectId: string, mod: keyof StaleModuleMap) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const nextStale = { ...(p.staleModules || {}) };
        delete nextStale[mod];
        return { ...p, staleModules: nextStale };
      })
    );
  }, []);

  return (
    <CultureLensContext.Provider
      value={{
        projects,
        activeProject,
        activeProjectId,
        activeMarketId,
        navSection,
        lang,
        mode,
        aiHealth,
        aiDiagnostics,
        refreshAiHealth,
        runAiDiagnostics,
        saveStatus,
        lastSavedAt,
        toast,
        setNavSection,
        setActiveProjectId,
        setActiveMarketId,
        setLang,
        setMode,
        showToast,
        clearToast,
        createProject,
        loadDemoProject,
        updateProject,
        duplicateProject,
        deleteProject,
        saveNow,
        resetDemoData,
        markStepCompleted,
        clearStaleModule,
      }}
    >
      {children}
    </CultureLensContext.Provider>
  );
}

export function useCultureLens() {
  const ctx = useContext(CultureLensContext);
  if (!ctx) {
    throw new Error('useCultureLens must be used inside CultureLensProvider');
  }
  return ctx;
}
