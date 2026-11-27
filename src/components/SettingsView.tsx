import React from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import { SectionHeader } from './ui/WorkspacePrimitives';

export function SettingsView() {
  const {
    projects,
    lang,
    setLang,
    mode,
    setMode,
    aiHealth,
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
          '管理运行模式、界面语言、本地数据持久化备份及演示项目重置。',
          'Manage operating mode, display language, local backup, and demo project reset.'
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
            onClick={() => setMode('demo')}
            className={`rounded-md border px-4 py-2.5 text-left text-xs cursor-pointer ${
              mode === 'demo'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <div className="font-semibold">Demo Mode</div>
            <div className="mt-0.5 text-slate-600">
              {t(lang, '使用预置模拟项目演示完整流程，支持编辑、筛选、拖拽与保存。', 'Use preset demo projects with full editing & local persistence.')}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('live')}
            className={`rounded-md border px-4 py-2.5 text-left text-xs cursor-pointer ${
              mode === 'live'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <div className="font-semibold">Live AI Mode</div>
            <div className="mt-0.5 text-slate-600">
              {t(lang, '通过服务端安全接口调用大语言模型进行动态研究分析与方案验证。', 'Dynamic server-side LLM analysis for new themes & evidence.')}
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
                  '未检测到服务端 GEMINI_API_KEY。请在部署平台的 Settings > Secrets 面板配置，勿在前端代码暴露密钥。',
                  'Server GEMINI_API_KEY is not set. Configure it in Settings > Secrets.'
                )}
              </span>
            )}
          </div>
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
              {t(lang, '重置预置演示数据', 'Reset Demo Projects')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
