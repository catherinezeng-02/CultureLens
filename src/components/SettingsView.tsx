import React from 'react';
import { BookOpen, Download, RotateCcw } from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import { DEMO_PROJECTS } from '../data/demoProjects';
import { SectionHeader } from './ui/WorkspacePrimitives';

export function SettingsView() {
  const {
    projects,
    lang,
    setLang,
    mode,
    setMode,
    aiHealth,
    loadDemoProject,
    resetDemoData,
    saveNow,
  } = useCultureLens();

  const handleExportAllWorkspace = () => {
    const blob = new Blob([JSON.stringify(projects, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `culturelens-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title={t(lang, '工作台设置 (Settings)', 'Workspace Settings')}
        subtitle={t(
          lang,
          '管理默认 Live AI 运行模式、界面语言、本地数据持久化备份及示例项目入口。',
          'Manage Live AI mode, display language, local backup, and example projects.'
        )}
      />

      {/* Operating Mode & Server AI Status */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          {t(lang, 'AI 运行模式与服务端状态', 'AI Runtime Mode & Server Status')}
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`rounded-md border px-4 py-2.5 text-left text-xs cursor-pointer ${
              mode === 'live'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <div className="font-semibold">
              {t(lang, 'Live AI Mode（默认实时模式）', 'Live AI Mode (Default)')}
            </div>
            <div className="mt-0.5 text-slate-600">
              {t(
                lang,
                '通过服务端安全接口调用 Gemini 进行动态需求解析、Google Search 检索与五阶段分析。',
                'Dynamic server-side Gemini analysis, Google Search grounding, and 5-stage workflow.'
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('demo')}
            className={`rounded-md border px-4 py-2.5 text-left text-xs cursor-pointer ${
              mode === 'demo'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <div className="font-semibold">
              {t(lang, 'Demo Mode（仅用于浏览示例项目）', 'Demo Mode (Example Inspection Only)')}
            </div>
            <div className="mt-0.5 text-slate-600">
              {t(
                lang,
                '仅用于主动打开和浏览预设示例项目，不会作为 Live AI 请求失败时的替代结果。',
                'Only for inspecting explicitly loaded example projects; never used as a fallback.'
              )}
            </div>
          </button>
        </div>

        <div className="rounded-md bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
          <div>
            <span className="font-semibold text-slate-900">
              {t(lang, '服务端模型连接状态：', 'Server AI Status: ')}
            </span>
            {aiHealth.aiConfigured ? (
              <span className="font-medium text-emerald-700">
                {t(lang, `已配置服务端密钥（模型：${aiHealth.model}）`, `Configured (Model: ${aiHealth.model})`)}
              </span>
            ) : (
              <span className="font-medium text-amber-700">
                {t(
                  lang,
                  '未检测到服务端 GEMINI_API_KEY。请在部署平台的环境变量或 Secrets 面板配置，勿在前端代码暴露密钥。',
                  'Server GEMINI_API_KEY is not set. Configure it in server environment variables.'
                )}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Example Projects Quick Loader */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, '示例项目入口 (Example Projects)', 'Example Projects')}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {t(
                lang,
                '默认工作台以空白状态启动。您可在此主动加载预设演示项目查看完整五阶段结构。',
                'The workspace starts blank by default. Load preset example projects here on demand.'
              )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DEMO_PROJECTS.map((demo) => (
            <div key={demo.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 p-3.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900">{demo.name}</div>
                <div className="truncate text-[11px] text-slate-500 mt-0.5">{demo.theme}</div>
              </div>
              <button
                type="button"
                onClick={() => loadDemoProject(demo.id)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                {t(lang, '加载', 'Load')}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Language & Storage */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          {t(lang, '界面语言与数据管理', 'Language & Data Management')}
        </h2>

        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <div className="text-sm font-medium text-slate-900">{t(lang, '工作台语言', 'Interface Language')}</div>
            <div className="text-xs text-slate-500">
              {t(lang, '切换导航与 AI 结构化输出语言', 'Switches workspace labels and AI structured output language')}
            </div>
          </div>
          <div className="flex rounded-md border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => setLang('zh')}
              className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                lang === 'zh' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              简体中文
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-600">
            {t(
              lang,
              `当前本地已持久化 ${projects.length} 个项目（支持刷新页面不丢失）。`,
              `${projects.length} projects persisted in localStorage.`
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={saveNow}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t(lang, '立即保存', 'Save Now')}
            </button>
            <button
              type="button"
              onClick={handleExportAllWorkspace}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {t(lang, '备份全部项目 JSON', 'Export Workspace JSON')}
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t(lang, '清除示例项目', 'Clear Example Projects')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
