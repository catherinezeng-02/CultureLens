import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Compass,
  FileBarChart2,
  FolderKanban,
  Layers,
  Menu,
  PenTool,
  Save,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { NAV_ITEMS, t } from '../i18n';
import { NavSection, StepId } from '../types';

const NAV_ICONS: Record<NavSection, React.ComponentType<{ className?: string }>> = {
  dashboard: FolderKanban,
  step1: Compass,
  step2: Users,
  step3: Layers,
  step4: PenTool,
  step5: ShieldCheck,
  report: FileBarChart2,
  settings: Settings,
};

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    activeProject,
    activeMarketId,
    setActiveMarketId,
    navSection,
    setNavSection,
    lang,
    setLang,
    mode,
    setMode,
    aiHealth,
    saveStatus,
    lastSavedAt,
    saveNow,
    toast,
    clearToast,
  } = useCultureLens();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === navSection);
  const completedCount = activeProject?.completedSteps.length ?? 0;

  const formattedTime = (() => {
    try {
      return new Date(lastSavedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  })();

  const handleNavClick = (id: NavSection) => {
    setNavSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Fixed Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="text-left text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            CultureLens
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.id];
            const isActive = navSection === item.id;
            const isStep = item.id.startsWith('step');
            const isDone = isStep && activeProject?.completedSteps.includes(item.id as StepId);
            const isDisabled = !activeProject && item.id !== 'dashboard' && item.id !== 'settings';

            return (
              <button
                key={item.id}
                type="button"
                disabled={isDisabled}
                onClick={() => handleNavClick(item.id)}
                className={`group flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50/90 font-semibold text-indigo-700'
                    : isDisabled
                    ? 'cursor-not-allowed text-slate-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                  />
                  <span className="truncate">{lang === 'zh' ? item.zh : item.en}</span>
                </span>
                {isDone && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
              </button>
            );
          })}
        </nav>

        {/* Active Project Progress Summary */}
        <div className="border-t border-slate-200 p-4">
          {activeProject ? (
            <>
              <div className="text-xs text-slate-500">
                {t(lang, '当前工作项目', 'Active Project')}
              </div>
              <div className="mt-1 truncate text-sm font-medium text-slate-900" title={activeProject.name}>
                {activeProject.name}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                <span>{t(lang, '工作流进度', 'Workflow Progress')}</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {completedCount}/5
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${(completedCount / 5) * 100}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>{activeProject.isDemo ? t(lang, '示例项目', 'Example') : t(lang, '实时研究项目', 'Live Project')}</span>
                <button
                  type="button"
                  onClick={() => handleNavClick('dashboard')}
                  className="font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  {t(lang, '返回首页', 'Dashboard')}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <div className="text-xs text-slate-500">{t(lang, '工作流进度', 'Workflow Progress')}</div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">{t(lang, '暂无进行中项目', 'No active project')}</span>
                <span className="font-mono-tabular font-semibold text-slate-900">0/5</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() => handleNavClick('dashboard')}
                className="hidden text-slate-500 hover:text-slate-900 sm:inline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(lang, '工作台首页', 'Workspace')}
              </button>
              {activeProject && navSection !== 'dashboard' && navSection !== 'settings' && (
                <>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline" />
                  <span className="max-w-[160px] truncate font-medium text-slate-800 md:max-w-[260px]">
                    {activeProject.name}
                  </span>
                </>
              )}
              {currentNav && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate font-semibold text-slate-900 whitespace-nowrap">
                    {lang === 'zh' ? currentNav.shortZh : currentNav.shortEn}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="hidden items-center gap-3 md:flex shrink-0">
            {activeProject && activeProject.markets.length > 0 && navSection !== 'dashboard' && navSection !== 'settings' && (
              <select
                value={activeMarketId}
                onChange={(e) => setActiveMarketId(e.target.value)}
                aria-label={t(lang, '选择目标市场', 'Target Market')}
                className="h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none cursor-pointer"
              >
                <option value="all">{t(lang, '全部市场视图', 'All Markets')}</option>
                {activeProject.markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {lang === 'zh' ? m.labelZh : m.labelEn}
                  </option>
                ))}
              </select>
            )}

            {/* Mode Switch */}
            <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'live'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={
                  aiHealth.serverState === 'checking'
                    ? t(lang, '正在检测服务端连接状态...', 'Checking server AI status...')
                    : aiHealth.serverState !== 'available'
                    ? t(lang, '服务端接口异常，请到 Settings 查看诊断', 'Server endpoint issue, check Settings')
                    : aiHealth.keyState === 'configured'
                    ? t(lang, `Live AI 已就绪 (${aiHealth.model})`, `Live AI Ready (${aiHealth.model})`)
                    : t(lang, '未检测到服务端 GEMINI_API_KEY', 'Server GEMINI_API_KEY not configured')
                }
              >
                Live AI
              </button>
              <button
                type="button"
                onClick={() => setMode('demo')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'demo'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={t(lang, '仅用于查看示例项目演示数据', 'Only for viewing example demo projects')}
              >
                Demo
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'zh' ? '中 / EN' : 'EN / 中'}
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden font-mono-tabular text-xs text-slate-500 xl:inline whitespace-nowrap">
              {saveStatus === 'saving'
                ? t(lang, '保存中...', 'Saving...')
                : `${t(lang, '已保存', 'Saved')} ${formattedTime}`}
            </span>
            <button
              type="button"
              onClick={saveNow}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">{t(lang, '保存', 'Save')}</span>
            </button>
          </div>
        </header>

        {/* Mobile Secondary Controls Strip */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 md:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode(mode === 'demo' ? 'live' : 'demo')}
              className={`rounded border px-2 py-1 text-xs font-medium whitespace-nowrap ${
                mode === 'live'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {mode === 'live' ? 'Live AI' : 'Demo'}
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              {lang === 'zh' ? '中文' : 'EN'}
            </button>
          </div>
          {activeProject && activeProject.markets.length > 0 && navSection !== 'dashboard' && (
            <select
              value={activeMarketId}
              onChange={(e) => setActiveMarketId(e.target.value)}
              className="max-w-[160px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            >
              <option value="all">{t(lang, '全部市场', 'All Markets')}</option>
              {activeProject.markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {lang === 'zh' ? m.labelZh : m.labelEn}
                </option>
              ))}
            </select>
          )}
        </div>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm shadow-md ${
            toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={clearToast}
            className="rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
