import React, { useState } from 'react';
import {
  Download,
  FileJson,
  FileText,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import { invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  EmptyState,
  SectionHeader,
  ValidationStatusText,
} from './ui/WorkspacePrimitives';

const REPORT_SECTIONS = [
  { id: 'brief', zh: '1. 项目背景与传播目标', en: '1. Project Brief & Goals' },
  { id: 'markets_audiences', zh: '2. 目标市场及目标受众', en: '2. Target Markets & Audiences' },
  { id: 'research_evidence', zh: '3. 研究任务与研究资料', en: '3. Research Tasks & Sources' },
  { id: 'audience_insights', zh: '4. 受众洞察与跨市场差异', en: '4. Audience Insights & Cross-Market Diff' },
  { id: 'cultural_mapping', zh: '5. 传播主体解构与机会矩阵', en: '5. Cultural Mapping & Matrix' },
  { id: 'trendbridge', zh: '6. 热点案例解构与迁移分析', en: '6. TrendBridge & Transferability' },
  { id: 'opportunities', zh: '7. 传播机会匹配', en: '7. Opportunity Matching' },
  { id: 'creative_concepts', zh: '8. 用户最终创意方案与分市场版本', en: '8. Creative Concepts & Variants' },
  { id: 'validation', zh: '9. AI 方案验证结果与潜在风险', en: '9. Validation Results & Risks' },
  { id: 'open_questions', zh: '10. 参考来源及尚未解决的研究问题', en: '10. References & Open Questions' },
];

export function FinalReportView() {
  const { activeProject, lang, mode, setMode, updateProject, setNavSection, showToast } =
    useCultureLens();

  const [selectedIds, setSelectedIds] = useState<string[]>(
    activeProject?.report?.selectedSections || REPORT_SECTIONS.map((s) => s.id)
  );
  const [loadingExec, setLoadingExec] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = useState<string | null>(null);

  if (!activeProject) {
    return (
      <EmptyState
        title={t(lang, '未选择项目', 'No Active Project')}
        description={t(lang, '请先选择一个项目。', 'Select a project first.')}
        actionLabel={t(lang, '返回首页', 'Dashboard')}
        onAction={() => setNavSection('dashboard')}
      />
    );
  }

  const getMarketLabel = (id: string) => {
    const m = activeProject.markets.find((mk) => mk.id === id);
    return m ? (lang === 'zh' ? m.labelZh : m.labelEn) : id;
  };

  const toggleSection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const has = (id: string) => selectedIds.includes(id);

  const includedSources = activeProject.researchSources.filter(
    (s) => s.reviewStatus === 'included'
  );
  const primaryConcept =
    activeProject.creativeConcepts.find((c) => c.status === 'final') ||
    activeProject.creativeConcepts[0] ||
    null;
  const latestValidation = primaryConcept
    ? activeProject.validations.find((v) => v.conceptId === primaryConcept.id) || null
    : null;

  const handleGenerateExecutiveNote = async () => {
    setAiError(null);
    setAiErrorCode(null);
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需实时汇总当前编辑内容生成执行摘要，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to generate a live executive summary.'
        )
      );
      return;
    }
    setLoadingExec(true);
    try {
      const res = await invokeAiModule<{ executiveNote: string }>(
        'generateFinalReport',
        {
          project: {
            name: activeProject.name,
            theme: activeProject.theme,
            goals: activeProject.goals,
            markets: activeProject.markets,
            isDemo: activeProject.isDemo,
          },
          insightsCount: activeProject.audienceInsights.length,
          sourcesCount: includedSources.length,
          primaryConcept,
          latestValidation,
        },
        { lang, mode }
      );
      updateProject(activeProject.id, (prev) => ({
        ...prev,
        report: {
          id: prev.report?.id || `rep-${Date.now()}`,
          projectId: prev.id,
          selectedSections: selectedIds,
          executiveNote: res.executiveNote,
          generatedAt: new Date().toISOString(),
        },
      }));
      showToast(t(lang, '已更新报告执行摘要', 'Executive summary updated'), 'success');
    } catch (err: any) {
      setAiError(err.message);
      setAiErrorCode(err?.code || null);
    } finally {
      setLoadingExec(false);
    }
  };

  const buildMarkdown = (): string => {
    const lines: string[] = [];
    lines.push(`# ${activeProject.name}`);
    lines.push(`> CultureLens Cross-Cultural Communication & Creative Intelligence Report`);
    lines.push(`> Generated: ${new Date().toISOString()} | Data Origin: ${activeProject.isDemo ? 'Demo / Simulated Project' : 'Custom Project'}`);
    lines.push('');

    if (activeProject.report?.executiveNote) {
      lines.push(`## Executive Note`);
      lines.push(activeProject.report.executiveNote);
      lines.push('');
    }
    if (has('brief')) {
      lines.push(`## 1. Project Brief & Goals`);
      lines.push(`- **Theme**: ${activeProject.theme}`);
      lines.push(`- **Goals**: ${activeProject.goals.join(', ')}`);
      lines.push(`- **Subject Intro**: ${activeProject.subjectIntro}`);
      if (activeProject.context) {
        lines.push(`- **Core Task (AI-Assisted)**: ${activeProject.context.coreTask}`);
      }
      lines.push('');
    }
    if (has('markets_audiences')) {
      lines.push(`## 2. Target Markets & Audiences`);
      lines.push(`- **Markets**: ${activeProject.markets.map((m) => `${m.labelZh} (${m.labelEn})`).join(', ')}`);
      lines.push(`- **Audiences**: ${activeProject.targetAudiences.tags.join(', ')} (${activeProject.targetAudiences.ageRange})`);
      lines.push('');
    }
    if (has('research_evidence')) {
      lines.push(`## 3. Research Tasks & Included Sources (${includedSources.length})`);
      includedSources.forEach((s) => {
        lines.push(`- [${s.isDemo ? 'Demo Data' : 'User Source'}] **${s.title}** (${s.platform} · ${getMarketLabel(s.marketId)}) — ${s.limitations}`);
      });
      lines.push('');
    }
    if (has('audience_insights')) {
      lines.push(`## 4. Audience Insights (${activeProject.audienceInsights.length})`);
      activeProject.audienceInsights.forEach((ins) => {
        lines.push(`- **[${getMarketLabel(ins.marketId)} · ${ins.evidenceStatus}] ${ins.title}**: ${ins.content} (Implication: ${ins.projectImplication})`);
      });
      lines.push('');
    }
    if (has('cultural_mapping')) {
      lines.push(`## 5. Cultural Mapping Elements (${activeProject.culturalElements.length})`);
      activeProject.culturalElements.forEach((el) => {
        lines.push(`- **${el.name}** (${getMarketLabel(el.marketId)} | Familiarity: ${el.familiarity}, Novelty: ${el.novelty}): ${el.communicationValue}`);
      });
      lines.push('');
    }
    if (has('trendbridge')) {
      lines.push(`## 6. TrendBridge Cases (${activeProject.trendCases.length})`);
      activeProject.trendCases.forEach((tr) => {
        lines.push(`- **${tr.title}** (${tr.industry} · ${tr.platform}): ${tr.mechanism?.coreMechanism || tr.description}`);
      });
      lines.push('');
    }
    if (has('opportunities')) {
      lines.push(`## 7. Matched Opportunities`);
      activeProject.opportunities.forEach((op) => {
        lines.push(`- **${op.title}** (${getMarketLabel(op.marketId)}): ${op.expressionDirection}`);
      });
      lines.push('');
    }
    if (has('creative_concepts') && activeProject.creativeConcepts.length > 0) {
      lines.push(`## 8. Human-Led Creative Concepts & Variants`);
      activeProject.creativeConcepts.forEach((c) => {
        lines.push(`### ${c.name} [${c.status}]`);
        lines.push(`- **Core Idea**: ${c.coreIdea}`);
        lines.push(`- **Core Message**: ${c.coreMessage}`);
        lines.push(`- **Opening Hook**: ${c.openingHook}`);
        if (c.variants.length > 0) {
          c.variants.forEach((v) => {
            lines.push(`  - **Variant (${getMarketLabel(v.marketId)})**: ${v.title} — ${v.culturalReferences}`);
          });
        }
      });
      lines.push('');
    }
    if (has('validation') && latestValidation) {
      lines.push(`## 9. Creative Validation (${latestValidation.isSimulated ? 'Simulated Demo' : 'Live AI'})`);
      latestValidation.dimensions.forEach((d) => {
        lines.push(`- **${d.labelZh} / ${d.labelEn} [${d.status}]**: ${d.analysis}`);
      });
      lines.push('');
    }
    if (has('open_questions')) {
      lines.push(`## 10. Unresolved Verification Questions`);
      (activeProject.context?.keyInfoToVerify || []).forEach((q) => lines.push(`- ${q}`));
      lines.push('');
    }
    return lines.join('\n');
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <SectionHeader
          title={t(lang, '项目成果汇总报告 (Final Report)', 'Final Project Report')}
          subtitle={t(
            lang,
            '整合五阶段研究成果与人工创意方案；明确区分人工创意、AI 辅助分析、真实证据与 Demo 模拟数据。',
            'Structured deliverable distinguishing human creative choices, AI assistance, source evidence, and demo placeholders.'
          )}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingExec}
                onClick={handleGenerateExecutiveNote}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                {loadingExec ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {t(lang, 'AI 刷新执行摘要', 'Refresh Summary')}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${activeProject.id}-report.md`,
                    buildMarkdown(),
                    'text/markdown;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${activeProject.id}-project.json`,
                    JSON.stringify(activeProject, null, 2),
                    'application/json;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                {t(lang, '打印 / 导出 PDF', 'Print / PDF')}
              </button>
            </div>
          }
        />
      </div>

      <AiActionErrorBanner
        error={aiError}
        errorCode={aiErrorCode}
        lang={lang}
        isDemoMode={mode === 'demo'}
        onSwitchToLive={() => {
          setMode('live');
          setAiError(null);
          setAiErrorCode(null);
        }}
        onRetry={handleGenerateExecutiveNote}
        onDismiss={() => {
          setAiError(null);
          setAiErrorCode(null);
        }}
      />

      {/* Section Selector */}
      <div className="no-print rounded-lg border border-slate-200 bg-white p-4">
        <div className="text-xs font-semibold text-slate-800 mb-2">
          {t(lang, '选择纳入预览与导出的报告模块：', 'Select sections to include in preview & export:')}
        </div>
        <div className="flex flex-wrap gap-2">
          {REPORT_SECTIONS.map((sec) => {
            const checked = has(sec.id);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => toggleSection(sec.id)}
                className={`rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                  checked
                    ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-500'
                }`}
              >
                {lang === 'zh' ? sec.zh : sec.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Printable Report Document */}
      <article className="rounded-lg border border-slate-200 bg-white p-8 space-y-8">
        <div className="border-b border-slate-200 pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>CultureLens Report</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeProject.isDemo
                ? t(lang, '含 Demo Data 模拟演示资料', 'Contains Demo / Simulated Data')
                : t(lang, '自建项目报告', 'Custom Project')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{new Date().toISOString().slice(0, 10)}</span>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">{activeProject.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{activeProject.theme}</p>
          {activeProject.report?.executiveNote && (
            <div className="mt-4 rounded-md bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
              <span className="font-semibold text-slate-900">
                {t(lang, '执行摘要（AI 汇总辅助）：', 'Executive Summary (AI-Assisted): ')}
              </span>
              {activeProject.report.executiveNote}
            </div>
          )}
        </div>

        {has('brief') && (
          <section className="space-y-2 text-xs leading-relaxed">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '1. 项目背景与传播目标', '1. Project Brief & Goals')}
            </h3>
            <p className="text-slate-700">{activeProject.subjectIntro}</p>
            <div className="text-slate-600">
              <span className="font-semibold text-slate-800">{t(lang, '核心目标：', 'Goals: ')}</span>
              {activeProject.goals.join(' · ')}
            </div>
            {activeProject.context && (
              <div className="rounded bg-slate-50 p-3 text-slate-700">
                <span className="font-semibold text-slate-900">{t(lang, 'AI 结构化任务定义：', 'AI Core Task: ')}</span>
                {activeProject.context.coreTask}
              </div>
            )}
          </section>
        )}

        {has('markets_audiences') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '2. 目标市场与受众画像', '2. Target Markets & Audiences')}
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeProject.markets.map((m) => (
                <div key={m.id} className="rounded border border-slate-200 p-3">
                  <div className="font-semibold text-slate-900">
                    {lang === 'zh' ? m.labelZh : m.labelEn} ({m.language})
                  </div>
                  <div className="mt-1 text-slate-600">
                    {t(lang, '传播平台：', 'Platforms: ')}
                    {(activeProject.platforms[m.id] || []).join(' · ') || '—'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {has('research_evidence') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, `3. 研究任务与正式证据库 (${includedSources.length})`, `3. Research Tasks & Sources (${includedSources.length})`)}
            </h3>
            <div className="divide-y divide-slate-100 rounded border border-slate-200">
              {includedSources.map((s) => (
                <div key={s.id} className="p-3">
                  <div className="flex flex-wrap items-center gap-2 text-slate-500">
                    <span className="font-medium text-indigo-700">{getMarketLabel(s.marketId)}</span>
                    <span>·</span>
                    <span>{s.platform}</span>
                    {s.isDemo && <span>· Demo Data</span>}
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">{s.title}</div>
                  <div className="mt-1 text-slate-600">{s.limitations}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {has('audience_insights') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '4. 分市场受众洞察与差异', '4. Audience Insights')}
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeProject.audienceInsights.map((ins) => (
                <div key={ins.id} className="rounded border border-slate-200 p-3 space-y-1">
                  <div className="text-slate-500">
                    {getMarketLabel(ins.marketId)} · {ins.evidenceStatus} {ins.isDemo ? '· Demo' : ''}
                  </div>
                  <div className="font-semibold text-slate-900">{ins.title}</div>
                  <div className="text-slate-700">{ins.projectImplication}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {has('cultural_mapping') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '5. 传播主体解构与矩阵定位', '5. Cultural Mapping')}
            </h3>
            <div className="overflow-x-auto rounded border border-slate-200">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="p-2.5">{t(lang, '主体元素', 'Element')}</th>
                    <th className="p-2.5">{t(lang, '市场', 'Market')}</th>
                    <th className="p-2.5">{t(lang, '熟悉度 / 新颖度', 'Familiarity / Novelty')}</th>
                    <th className="p-2.5">{t(lang, '传播价值', 'Value')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeProject.culturalElements.map((el) => (
                    <tr key={el.id}>
                      <td className="p-2.5 font-medium text-slate-900">{el.name}</td>
                      <td className="p-2.5">{getMarketLabel(el.marketId)}</td>
                      <td className="p-2.5">
                        {el.familiarity} / {el.novelty}
                      </td>
                      <td className="p-2.5 text-slate-600">{el.communicationValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {has('trendbridge') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '6. TrendBridge 热点机制与迁移分析', '6. TrendBridge Analysis')}
            </h3>
            {activeProject.trendCases.map((tc) => (
              <div key={tc.id} className="rounded border border-slate-200 p-3 space-y-1">
                <div className="font-semibold text-slate-900">{tc.title}</div>
                <div className="text-slate-600">
                  {tc.mechanism?.coreMechanism || tc.description}
                </div>
              </div>
            ))}
          </section>
        )}

        {has('opportunities') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '7. 传播机会匹配方向', '7. Matched Opportunities')}
            </h3>
            {activeProject.opportunities.map((op) => (
              <div key={op.id} className="rounded border border-slate-200 p-3 space-y-1">
                <div className="font-semibold text-slate-900">
                  [{getMarketLabel(op.marketId)}] {op.title}
                </div>
                <div className="text-slate-700">{op.matchRationale}</div>
              </div>
            ))}
          </section>
        )}

        {has('creative_concepts') && primaryConcept && (
          <section className="space-y-3 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '8. 最终创意方案与分市场版本（人工主导决策）', '8. Human-Led Creative Concept & Variants')}
            </h3>
            <div className="rounded border border-indigo-200 bg-indigo-50/30 p-4 space-y-2">
              <div className="text-sm font-bold text-slate-900">{primaryConcept.name}</div>
              <div>
                <span className="font-semibold">{t(lang, '核心创意：', 'Core Idea: ')}</span>
                {primaryConcept.coreIdea}
              </div>
              <div>
                <span className="font-semibold">{t(lang, '核心传播信息：', 'Core Message: ')}</span>
                {primaryConcept.coreMessage}
              </div>
              <div>
                <span className="font-semibold">{t(lang, '开场钩子：', 'Opening Hook: ')}</span>
                {primaryConcept.openingHook}
              </div>
            </div>
            {primaryConcept.variants.length > 0 && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {primaryConcept.variants.map((v) => (
                  <div key={v.id} className="rounded border border-slate-200 p-3 space-y-1">
                    <div className="font-semibold text-indigo-700">{getMarketLabel(v.marketId)}</div>
                    <div className="font-medium text-slate-900">{v.title}</div>
                    <div className="text-slate-600">{v.culturalReferences}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {has('validation') && latestValidation && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(
                lang,
                `9. 方案验证结果与风险提示 (${latestValidation.isSimulated ? 'Demo 模拟验证' : 'Live AI 验证'})`,
                `9. Validation Results (${latestValidation.isSimulated ? 'Simulated Demo' : 'Live AI'})`
              )}
            </h3>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {latestValidation.dimensions.map((d) => (
                <div key={d.key} className="rounded border border-slate-200 p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{lang === 'zh' ? d.labelZh : d.labelEn}</span>
                    <ValidationStatusText status={d.status} lang={lang} />
                  </div>
                  <div className="text-slate-600">{d.analysis}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {has('open_questions') && (
          <section className="space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900">
              {t(lang, '10. 尚未解决的研究问题与后续核验清单', '10. Unresolved Verification Questions')}
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-slate-700">
              {(activeProject.context?.keyInfoToVerify || []).map((q, i) => (
                <li key={i}>{q}</li>
              ))}
              {activeProject.opportunities.flatMap((o) => o.questionsToVerify).slice(0, 6).map((q, i) => (
                <li key={`op-${i}`}>{q}</li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}
