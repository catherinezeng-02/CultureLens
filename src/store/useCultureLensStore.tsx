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
import { checkAiHealth, AiHealthStatus } from '../services/aiService';

const STORAGE_KEY = 'culturelens_workspace_v1';

interface PersistedWorkspace {
  projects: Project[];
  activeProjectId: string;
  activeMarketId: string;
  navSection: NavSection;
  lang: Language;
  mode: AppMode;
  lastSavedAt: string;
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

  createProject: (project: Project) => void;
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
      if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    projects: DEMO_PROJECTS,
    activeProjectId: DEMO_PROJECTS[0].id,
    activeMarketId: DEMO_PROJECTS[0].markets[0]?.id || 'all',
    navSection: 'dashboard',
    lang: 'zh',
    mode: 'demo',
    lastSavedAt: new Date().toISOString(),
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
    ok: true,
    aiConfigured: false,
    model: 'gemini-4-hydrogen',
  });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  useEffect(() => {
    checkAiHealth().then((health) => {
      setAiHealth(health);
    });
  }, []);

  const persistNow = useCallback(
    (nextProjects: Project[], nextProjId: string, nextMktId: string, nextNav: NavSection, nextLang: Language, nextMode: AppMode) => {
      const ts = new Date().toISOString();
      const data: PersistedWorkspace = {
        projects: nextProjects,
        activeProjectId: nextProjId,
        activeMarketId: nextMktId,
        navSection: nextNav,
        lang: nextLang,
        mode: nextMode,
        lastSavedAt: ts,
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

  // Auto-save debounce
  useEffect(() => {
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      persistNow(projects, activeProjectId, activeMarketId, navSection, lang, mode);
    }, 350);
    return () => clearTimeout(timer);
  }, [projects, activeProjectId, activeMarketId, navSection, lang, mode, persistNow]);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToast({ message, type });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];

  const setActiveProjectId = useCallback(
    (id: string) => {
      setActiveProjectIdState(id);
      const found = projects.find((p) => p.id === id);
      if (found) {
        const firstMkt = found.markets[0]?.id || 'all';
        setActiveMarketId(firstMkt);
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
            p.id === activeProject.id
              ? { ...p, currentStep: section as StepId }
              : p
          )
        );
      }
    },
    [activeProject]
  );

  const createProject = useCallback((project: Project) => {
    setProjects((prev) => [project, ...prev]);
    setActiveProjectIdState(project.id);
    setActiveMarketId(project.markets[0]?.id || 'all');
    setNavSectionState('step1');
  }, []);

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
      showToast(lang === 'zh' ? '已复制项目' : 'Project duplicated', 'success');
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
    setProjects((prev) => {
      const nonDemo = prev.filter((p) => !p.id.startsWith('demo-'));
      const merged = [...DEMO_PROJECTS, ...nonDemo];
      return merged;
    });
    setActiveProjectIdState(DEMO_PROJECTS[0].id);
    setActiveMarketId(DEMO_PROJECTS[0].markets[0]?.id || 'all');
    showToast(lang === 'zh' ? '演示项目已重置为初始完整状态' : 'Demo projects reset', 'success');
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
