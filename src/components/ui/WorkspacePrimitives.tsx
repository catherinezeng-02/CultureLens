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

export function AiActionErrorBanner({
  error,
  lang,
  onRetry,
  onSwitchToLive,
  isDemoMode,
  onDismiss,
}: {
  error: string | null;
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
          <p className="leading-relaxed">{error}</p>
          <p className="text-xs text-rose-700">
            {t(
              lang,
              '您的既有输入和研究内容已保留。请检查服务端 GEMINI_API_KEY 配置、网络或额度后重试。',
              'Your inputs remain preserved. Verify GEMINI_API_KEY, network, or quota and retry.'
            )}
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
