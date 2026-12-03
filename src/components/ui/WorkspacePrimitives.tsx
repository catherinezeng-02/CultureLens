import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, X } from 'lucide-react';
import { EvidenceStatus, Language, QualitativeLevel, ValidationStatus } from '../../types';
import { EVIDENCE_STATUS_LABELS, VALIDATION_STATUS_LABELS, t } from '../../i18n';

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900" style={{ textWrap: 'balance' }}>
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StaleWarningBanner({
  visible,
  lang,
  moduleNameZh,
  moduleNameEn,
  onRefresh,
  onDismiss,
  loading,
}: {
  visible?: boolean;
  lang: Language;
  moduleNameZh: string;
  moduleNameEn: string;
  onRefresh?: () => void;
  onDismiss?: () => void;
  loading?: boolean;
}) {
  if (!visible) return null;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-medium">
            {t(lang, '上游数据已更新：', 'Upstream data updated: ')}
          </span>
          <span className="text-amber-800">
            {t(
              lang,
              `目标市场、传播目标或研究资料发生了变更，建议重新生成或复核「${moduleNameZh}」。您的既有手工编辑与创意方案不会被覆盖。`,
              `Target markets, goals, or included sources changed. Consider re-running "${moduleNameEn}". Your manual edits and creative concepts remain preserved.`
            )}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRefresh && (
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/60 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {t(lang, '重新分析该模块', 'Re-analyze Module')}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md px-2.5 py-1.5 text-xs text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, '暂不更新', 'Dismiss')}
          </button>
        )}
      </div>
    </div>
  );
}

export function EvidenceStatusText({ status, lang }: { status: EvidenceStatus; lang: Language }) {
  const item = EVIDENCE_STATUS_LABELS[status] || EVIDENCE_STATUS_LABELS.insufficient;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${item.colorClass}`}>
      {status === 'supported' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
      {status === 'inferred' && <Info className="h-3.5 w-3.5 shrink-0" />}
      {(status === 'hypothesis' || status === 'insufficient') && (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{lang === 'zh' ? item.zh : item.en}</span>
    </span>
  );
}

export function ValidationStatusText({ status, lang }: { status: ValidationStatus; lang: Language }) {
  const item = VALIDATION_STATUS_LABELS[status] || VALIDATION_STATUS_LABELS.insufficient_evidence;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${item.bgClass} ${item.textClass}`}>
      <span>{lang === 'zh' ? item.zh : item.en}</span>
    </span>
  );
}

export function QualitativeLevelText({
  level,
  lang,
  label,
}: {
  level: QualitativeLevel;
  lang: Language;
  label?: string;
}) {
  const map: Record<QualitativeLevel, { zh: string; en: string; cls: string }> = {
    low: { zh: '低', en: 'Low', cls: 'text-slate-600' },
    medium: { zh: '中', en: 'Medium', cls: 'text-indigo-700' },
    high: { zh: '高', en: 'High', cls: 'text-slate-900 font-semibold' },
  };
  const entry = map[level] || map.medium;
  return (
    <span className={`text-xs ${entry.cls}`}>
      {label ? `${label}: ` : ''}
      {lang === 'zh' ? entry.zh : entry.en}
    </span>
  );
}

export function DemoDataTag({ lang, isDemo }: { lang: Language; isDemo?: boolean }) {
  if (!isDemo) return null;
  return (
    <span className="text-xs font-medium text-slate-500">
      {t(lang, 'Demo Data 模拟资料', 'Demo Data')}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function getErrorGuidance(
  error: string,
  errorCode: string | null | undefined,
  lang: Language
): string {
  const code = errorCode || '';
  const lower = error.toLowerCase();

  if (code === 'DEMO_MODE_ACTIVE' || lower.includes('demo mode') || error.includes('Demo 示例')) {
    return t(
      lang,
      '您的既有输入已保留。点击右侧「切换至 Live AI Mode」即可调用真实 Gemini AI 执行当前分析。',
      'Your inputs are preserved. Switch to Live AI Mode to run real Gemini analysis.'
    );
  }
  if (code === 'AI_NOT_CONFIGURED') {
    return t(
      lang,
      '您的既有输入已保留。请在部署平台的环境变量或 Secrets 面板配置 GEMINI_API_KEY 并重新部署后重试。',
      'Your inputs are preserved. Configure GEMINI_API_KEY in deployment environment variables and retry.'
    );
  }
  if (code === 'AI_KEY_INVALID') {
    return t(
      lang,
      '您的既有输入已保留。当前环境变量中的密钥已被读取，但被 Google AI 上游判定无效，请核对密钥或检查是否启用 Generative Language API。',
      'Your inputs are preserved. Server API key was rejected by Google AI; verify the key and API enablement.'
    );
  }
  if (code === 'AI_PERMISSION_DENIED') {
    return t(
      lang,
      '您的既有输入已保留。当前密钥权限不足或项目未开通对应能力，请检查 Google AI Studio / GCP 项目权限。',
      'Your inputs are preserved. API key lacks permission for this request or capability.'
    );
  }
  if (code === 'AI_QUOTA_EXCEEDED' || lower.includes('quota') || error.includes('配额') || error.includes('频繁')) {
    return t(
      lang,
      '您的既有输入已保留。当前密钥配额或并发速率已达上限，请稍后重试，或切换/升级可用配额密钥。',
      'Your inputs are preserved. API quota or rate limit exceeded; retry shortly.'
    );
  }
  if (code === 'AI_SEARCH_UNAVAILABLE' || lower.includes('google search')) {
    return t(
      lang,
      '您的既有输入已保留。Google Search 联网检索当前受限或暂不可用，基础 AI 分析仍可正常使用；您可在下方手动粘贴网页链接或导入资料正文。',
      'Your inputs are preserved. Google Search grounding is currently unavailable, while core AI analysis remains usable; you can import URLs or text manually.'
    );
  }
  if (code === 'AI_RESPONSE_PARSE_ERROR' || lower.includes('json')) {
    return t(
      lang,
      '您的既有输入已保留。模型连接正常，但本次结构化 JSON 输出格式异常，请直接点击重试。',
      'Your inputs are preserved. Model connected, but structured JSON parsing failed; please retry.'
    );
  }
  if (code === 'AI_REQUEST_TIMEOUT' || lower.includes('超时') || lower.includes('timeout')) {
    return t(
      lang,
      '您的既有输入已保留。请求超时，可精简输入内容后点击重试。',
      'Your inputs are preserved. The request timed out; please retry.'
    );
  }
  if (code === 'AI_NETWORK_ERROR' || lower.includes('network') || error.includes('无法连接服务端')) {
    return t(
      lang,
      '您的既有输入已保留。前端未能连通服务端接口，请检查网络连接或至 Settings 页面查看服务状态诊断。',
      'Your inputs are preserved. Could not reach server endpoint; check network or Settings diagnostics.'
    );
  }
  return t(
    lang,
    '您的既有输入和研究内容已保留。请查看上方具体报错信息或前往 Settings 执行连接诊断后重试。',
    'Your inputs remain preserved. Review the error above or run connection diagnostics in Settings.'
  );
}

export function AiActionErrorBanner({
  error,
  errorCode,
  lang,
  onRetry,
  onSwitchToLive,
  isDemoMode,
  onDismiss,
}: {
  error: string | null;
  errorCode?: string | null;
  lang: Language;
  onRetry?: () => void;
  onSwitchToLive?: () => void;
  isDemoMode?: boolean;
  onDismiss: () => void;
}) {
  if (!error) return null;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {errorCode && (
              <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-800">
                {errorCode}
              </span>
            )}
            <p className="leading-relaxed">{error}</p>
          </div>
          <p className="text-xs text-rose-700">
            {getErrorGuidance(error, errorCode, lang)}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {isDemoMode && onSwitchToLive && (
          <button
            type="button"
            onClick={onSwitchToLive}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            {t(lang, '切换至 Live AI Mode', 'Switch to Live AI')}
          </button>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            {t(lang, '重试', 'Retry')}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="rounded-md p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
