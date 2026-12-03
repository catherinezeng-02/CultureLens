import React from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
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
    aiDiagnostics,
    refreshAiHealth,
    runAiDiagnostics,
    loadDemoProject,
    resetDemoData,
    saveNow,
  } = useCultureLens();

  const isRunningDiag =
    aiHealth.serverState === 'checking' ||
    aiDiagnostics.modelState === 'testing' ||
    aiDiagnostics.searchState === 'testing';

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
          '管理默认 Live AI 运行模式、服务端诊断状态、界面语言、本地数据备份及示例项目入口。',
          'Manage Live AI mode, server diagnostics, display language, local backup, and example projects.'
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

        {/* 4-Dimension Server & Gemini Status Panel */}
        <div className="rounded-md border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="font-semibold text-slate-900">
                {t(lang, '服务端模型连接状态与四维诊断', 'Server & Gemini Diagnostics')}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {t(
                  lang,
                  '严格区分接口可达性、密钥配置、基础模型连通性与 Google Search 检索能力。',
                  'Separates endpoint reachability, key presence, base model connectivity, and Google Search grounding.'
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiHealth.serverState === 'checking'}
                onClick={() => void refreshAiHealth()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${aiHealth.serverState === 'checking' ? 'animate-spin' : ''}`}
                />
                {t(lang, '重新检测状态', 'Refresh Status')}
              </button>
              <button
                type="button"
                disabled={isRunningDiag}
                onClick={() => void runAiDiagnostics()}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {isRunningDiag ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                {isRunningDiag
                  ? t(lang, '正在检测连接...', 'Testing...')
                  : t(lang, '测试 AI 连接', 'Test AI Connection')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* 1. Server API Endpoint Status */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                {t(lang, '1. 服务端接口状态 (/api/health)', '1. Server API Status (/api/health)')}
              </div>
              {aiHealth.serverState === 'checking' && (
                <div className="flex items-center gap-1.5 font-medium text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t(lang, '正在检测服务端接口...', 'Checking server endpoint...')}
                </div>
              )}
              {aiHealth.serverState === 'available' && (
                <div className="flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {t(
                    lang,
                    `接口正常 (${aiHealth.environment || 'server'} · HTTP ${aiHealth.httpStatus || 200})`,
                    `Available (${aiHealth.environment || 'server'} · HTTP ${aiHealth.httpStatus || 200})`
                  )}
                </div>
              )}
              {aiHealth.serverState === 'error' && (
                <div className="flex items-start gap-1.5 font-medium text-rose-700">
                  <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `接口返回异常（${aiHealth.errorDetail || `HTTP ${aiHealth.httpStatus}`}）`,
                      `Endpoint error (${aiHealth.errorDetail || `HTTP ${aiHealth.httpStatus}`})`
                    )}
                  </span>
                </div>
              )}
              {aiHealth.serverState === 'unreachable' && (
                <div className="flex items-start gap-1.5 font-medium text-rose-700">
                  <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `服务端接口不可达（${aiHealth.errorDetail || '网络或部署异常'}）`,
                      `Server unreachable (${aiHealth.errorDetail || 'network/deploy error'})`
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* 2. Key Configuration Status */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                {t(lang, '2. Gemini API 配置状态', '2. Gemini API Key Configuration')}
              </div>
              {aiHealth.keyState === 'checking' && (
                <div className="flex items-center gap-1.5 font-medium text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t(lang, '正在检测环境变量状态...', 'Checking server key configuration...')}
                </div>
              )}
              {aiHealth.keyState === 'configured' && (
                <div className="flex items-start gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `已配置服务端密钥（变量：${aiHealth.keySource || 'GEMINI_API_KEY'} · 模型：${aiHealth.model}）`,
                      `Configured (${aiHealth.keySource || 'GEMINI_API_KEY'} · Model: ${aiHealth.model})`
                    )}
                  </span>
                </div>
              )}
              {aiHealth.keyState === 'missing' && (
                <div className="flex items-start gap-1.5 font-medium text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      '未检测到服务端 GEMINI_API_KEY。请在部署平台的环境变量或 Secrets 面板配置，勿在前端代码暴露密钥。',
                      'Server GEMINI_API_KEY is not set. Configure it in server environment variables.'
                    )}
                  </span>
                </div>
              )}
              {aiHealth.keyState === 'unknown' && (
                <div className="flex items-start gap-1.5 font-medium text-slate-600">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                  <span>
                    {t(
                      lang,
                      '无法确认（因 /api/health 接口未正常返回，未将其误判为未配置密钥）。',
                      'Unknown (/api/health did not succeed; not assuming key is missing).'
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* 3. Real Model Connectivity Status */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                {t(lang, '3. Gemini 模型连接状态（基础文本生成）', '3. Gemini Model Connectivity')}
              </div>
              {aiDiagnostics.modelState === 'untested' && (
                <div className="text-slate-500">
                  {t(lang, '尚未测试（点击右上角「测试 AI 连接」执行真实调用）', 'Not tested yet. Click "Test AI Connection" above.')}
                </div>
              )}
              {aiDiagnostics.modelState === 'testing' && (
                <div className="flex items-center gap-1.5 font-medium text-indigo-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t(lang, '正在向 Gemini 发送最小连通请求...', 'Sending minimal connectivity check...')}
                </div>
              )}
              {aiDiagnostics.modelState === 'connected' && (
                <div className="flex items-start gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `真实模型连接成功（${aiDiagnostics.modelUsed || aiHealth.model} · ${aiDiagnostics.modelLatencyMs ?? 0}ms）`,
                      `Connected (${aiDiagnostics.modelUsed || aiHealth.model} · ${aiDiagnostics.modelLatencyMs ?? 0}ms)`
                    )}
                  </span>
                </div>
              )}
              {aiDiagnostics.modelState === 'failed' && (
                <div className="flex items-start gap-1.5 font-medium text-rose-700">
                  <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {aiDiagnostics.modelErrorCode ? `[${aiDiagnostics.modelErrorCode}] ` : ''}
                    {aiDiagnostics.modelErrorDetail}
                  </span>
                </div>
              )}
            </div>

            {/* 4. Google Search Grounding Status */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-1">
              <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Globe className="h-3 w-3" />
                {t(lang, '4. Google Search 检索状态', '4. Google Search Grounding Status')}
              </div>
              {aiDiagnostics.searchState === 'untested' && (
                <div className="text-slate-500">
                  {t(lang, '尚未测试（将随「测试 AI 连接」一并检测）', 'Not tested yet (runs with "Test AI Connection").')}
                </div>
              )}
              {aiDiagnostics.searchState === 'testing' && (
                <div className="flex items-center gap-1.5 font-medium text-indigo-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t(lang, '正在检测 Google Search Grounding 能力...', 'Testing Google Search Grounding...')}
                </div>
              )}
              {aiDiagnostics.searchState === 'available' && (
                <div className="flex items-start gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `联网检索可用（返回 ${aiDiagnostics.searchChunkCount ?? 0} 条公开网页来源）`,
                      `Available (${aiDiagnostics.searchChunkCount ?? 0} grounded web sources)`
                    )}
                  </span>
                </div>
              )}
              {aiDiagnostics.searchState === 'quota_or_permission' && (
                <div className="flex items-start gap-1.5 font-medium text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `基础 AI 对话可用，但联网检索当前受限于配额或权限（${aiDiagnostics.searchErrorDetail || '429/403'}）。Step 2 可手动导入资料继续分析。`,
                      `Base AI works, but Search Grounding hit quota/permission limits (${aiDiagnostics.searchErrorDetail || '429/403'}).`
                    )}
                  </span>
                </div>
              )}
              {aiDiagnostics.searchState === 'unsupported' && (
                <div className="flex items-start gap-1.5 font-medium text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      '当前模型或密钥暂不支持 Google Search Grounding（不影响五阶段核心分析）。',
                      'Google Search Grounding unsupported for current model/key; core 5-stage analysis unaffected.'
                    )}
                  </span>
                </div>
              )}
              {aiDiagnostics.searchState === 'error' && (
                <div className="flex items-start gap-1.5 font-medium text-amber-700">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {aiDiagnostics.searchErrorDetail ||
                      t(lang, 'Google Search 检索测试未通过', 'Google Search test did not succeed')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {aiHealth.checkedAt && (
            <div className="text-[11px] text-slate-400 font-mono-tabular">
              {t(lang, '最近健康检查：', 'Last health check: ')}
              {new Date(aiHealth.checkedAt).toLocaleString()}
              {aiDiagnostics.lastTestedAt &&
                ` · ${t(lang, '最近连接测试：', 'Last connection test: ')}${new Date(
                  aiDiagnostics.lastTestedAt
                ).toLocaleString()}`}
            </div>
          )}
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
