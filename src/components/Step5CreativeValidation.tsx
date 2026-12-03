import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  GitCompare,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import { ValidationResult } from '../types';
import { invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  EmptyState,
  SectionHeader,
  StaleWarningBanner,
  ValidationStatusText,
} from './ui/WorkspacePrimitives';

export function Step5CreativeValidation() {
  const {
    activeProject,
    lang,
    mode,
    setMode,
    updateProject,
    setNavSection,
    markStepCompleted,
    clearStaleModule,
    showToast,
  } = useCultureLens();

  const [selectedConceptId, setSelectedConceptId] = useState<string>('');
  const [selectedMarketId, setSelectedMarketId] = useState<string>('all');
  const [activeSubTab, setActiveSubTab] = useState<'dimensions' | 'perspectives' | 'cross_market' | 'compare'>('dimensions');
  const [loadingValidation, setLoadingValidation] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  const concept =
    activeProject.creativeConcepts.find((c) => c.id === selectedConceptId) ||
    activeProject.creativeConcepts[0] ||
    null;

  const conceptValidations = concept
    ? activeProject.validations.filter((v) => v.conceptId === concept.id)
    : [];

  const latestValidation = conceptValidations[0] || null;
  const previousValidation = conceptValidations[1] || null;

  const getMarketLabel = (id: string) => {
    if (id === 'all') return t(lang, '多市场平行对比', 'All Target Markets');
    const m = activeProject.markets.find((mk) => mk.id === id);
    return m ? (lang === 'zh' ? m.labelZh : m.labelEn) : id;
  };

  const handleRunValidation = async () => {
    if (!concept) return;
    setAiError(null);
    setAiErrorCode(null);

    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需基于您的研究证据对创意方案执行实时 9 维度交叉验证，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to validate your creative concept.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingValidation(true);

    try {
      const targetMarkets =
        selectedMarketId === 'all'
          ? activeProject.markets
          : activeProject.markets.filter((m) => m.id === selectedMarketId);

      const res = await invokeAiModule<{
        dimensions: ValidationResult['dimensions'];
        audiencePerspectives: ValidationResult['audiencePerspectives'];
        crossMarketSummary: ValidationResult['crossMarketSummary'];
      }>(
        'validateCreative',
        {
          concept,
          targetMarkets,
          projectBrief: {
            theme: activeProject.theme,
            goals: activeProject.goals,
            constraints: activeProject.constraints,
            targetAudiences: activeProject.targetAudiences,
          },
          audienceInsights: activeProject.audienceInsights,
          culturalElements: activeProject.culturalElements,
          trendCases: activeProject.trendCases,
          includedSources: activeProject.researchSources
            .filter((s) => s.reviewStatus === 'included')
            .map((s) => ({ id: s.id, title: s.title, marketId: s.marketId, limitations: s.limitations })),
        },
        { lang, mode, signal: controller.signal }
      );

      const newResult: ValidationResult = {
        id: `val-${Date.now()}`,
        projectId: activeProject.id,
        conceptId: concept.id,
        marketId: selectedMarketId,
        comparedMarketIds: targetMarkets.map((m) => m.id),
        runAt: new Date().toISOString(),
        modeUsed: 'live',
        isSimulated: false,
        versionLabel: `Run #${conceptValidations.length + 1} (${concept.history[0]?.label || 'Current Draft'})`,
        dimensions: res.dimensions || [],
        audiencePerspectives: (res.audiencePerspectives || []).map((p, idx) => ({
          ...p,
          id: `sim-${Date.now()}-${idx}`,
        })),
        crossMarketSummary: res.crossMarketSummary,
      };

      updateProject(activeProject.id, (prev) => ({
        ...prev,
        validations: [newResult, ...prev.validations],
        staleModules: { ...prev.staleModules, validation: false },
      }));
      markStepCompleted(activeProject.id, 'step5');
      showToast(t(lang, '已完成 9 维度证据交叉验证', '9-dimension validation complete'), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingValidation(false);
    }
  };

  const handleSuggestionAction = (dimKey: string, suggestion: string, action: 'accepted' | 'rejected') => {
    if (!concept) return;
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      creativeConcepts: prev.creativeConcepts.map((c) => {
        if (c.id !== concept.id) return c;
        const existing = c.revisionTasks.find((r) => r.suggestion === suggestion);
        if (existing) {
          return {
            ...c,
            revisionTasks: c.revisionTasks.map((r) =>
              r.id === existing.id ? { ...r, status: action } : r
            ),
          };
        }
        return {
          ...c,
          revisionTasks: [
            {
              id: `rev-${Date.now()}`,
              dimensionKey: dimKey,
              suggestion,
              status: action,
              createdAt: new Date().toISOString(),
            },
            ...c.revisionTasks,
          ],
        };
      }),
    }));
    showToast(
      action === 'accepted'
        ? t(lang, '已加入 Step 4 修改任务清单（未自动覆盖原创意）', 'Added to Step 4 revision tasks')
        : t(lang, '已标记忽略该建议', 'Suggestion dismissed'),
      'info'
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, '05. 传播方案验证 (Creative Validation)', '05. Creative Validation')}
        subtitle={t(
          lang,
          '调用项目 Brief、受众洞察、文化矩阵、热点迁移与证据库，对实际创意方案执行 9 维度定性评估与 AI 模拟受众视角测试。',
          'Validate your actual creative concept across 9 evidence-grounded dimensions and AI-simulated audience perspectives.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNavSection('step4')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t(lang, '返回创意工作台修改', 'Back to Studio')}
            </button>
            <button
              type="button"
              onClick={() => {
                markStepCompleted(activeProject.id, 'step5');
                setNavSection('report');
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
            >
              {t(lang, '汇总至项目报告', 'Final Report')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      <StaleWarningBanner
        visible={activeProject.staleModules?.validation}
        lang={lang}
        moduleNameZh="方案验证结果"
        moduleNameEn="Creative Validation"
        loading={loadingValidation}
        onRefresh={handleRunValidation}
        onDismiss={() => clearStaleModule(activeProject.id, 'validation')}
      />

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
        onRetry={handleRunValidation}
        onDismiss={() => {
          setAiError(null);
          setAiErrorCode(null);
        }}
      />

      {!concept ? (
        <EmptyState
          title={t(lang, '暂无可供验证的创意方案', 'No Creative Concept to Validate')}
          description={t(lang, '请先在 STEP 4 创意工作台建立至少一个创意方案。', 'Create a creative concept in Step 4 first.')}
          actionLabel={t(lang, '前往 Step 4 建立创意', 'Go to Step 4')}
          onAction={() => setNavSection('step4')}
        />
      ) : (
        <>
          {/* Validation Runner Control Bar */}
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500">
                  {t(lang, '选择待验证创意方案', 'Creative Concept')}
                </label>
                <select
                  value={concept.id}
                  onChange={(e) => setSelectedConceptId(e.target.value)}
                  className="mt-1 h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900"
                >
                  {activeProject.creativeConcepts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500">
                  {t(lang, '验证范围', 'Market Scope')}
                </label>
                <select
                  value={selectedMarketId}
                  onChange={(e) => setSelectedMarketId(e.target.value)}
                  className="mt-1 h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900"
                >
                  <option value="all">{t(lang, '多市场平行验证', 'All Markets Parallel')}</option>
                  {activeProject.markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'zh' ? m.labelZh : m.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {loadingValidation && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {t(lang, '取消', 'Cancel')}
                </button>
              )}
              <button
                type="button"
                disabled={loadingValidation}
                onClick={handleRunValidation}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {loadingValidation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                {latestValidation
                  ? t(lang, '重新运行验证', 'Re-run Validation')
                  : t(lang, '验证传播方案', 'Validate Creative')}
              </button>
            </div>
          </div>

          {!latestValidation ? (
            <EmptyState
              title={t(lang, '尚未对该创意运行验证', 'No validation run yet')}
              description={t(
                lang,
                '点击「验证传播方案」，系统将结合研究证据从目标一致性、文化门槛、热点迁移适配性、信息真实性等 9 个维度进行定性评估。',
                'Click "Validate Creative" to run 9-dimension qualitative validation grounded in your research.'
              )}
            />
          ) : (
            <div className="space-y-5">
              {/* Disclaimer & Run Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">{latestValidation.versionLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {latestValidation.isSimulated
                      ? t(lang, 'Demo 模拟验证报告（正式投放前请以真实数据与 Live AI 复验）', 'Simulated Demo Report')
                      : t(lang, 'Live AI 交叉验证报告', 'Live AI Evidence Validation')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getMarketLabel(latestValidation.marketId)}</span>
                </div>
                <span className="font-mono-tabular text-slate-500">
                  {new Date(latestValidation.runAt).toLocaleString()}
                </span>
              </div>

              {/* Sub-Tabs */}
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 w-fit">
                {(
                  [
                    { id: 'dimensions', zh: `9 维度评估 (${latestValidation.dimensions.length})`, en: '9 Dimensions' },
                    { id: 'perspectives', zh: `受众视角模拟 (${latestValidation.audiencePerspectives.length})`, en: 'Audience Simulation' },
                    { id: 'cross_market', zh: '多市场验证对比', en: 'Cross-Market Report' },
                    { id: 'compare', zh: `版本前后对比 (${conceptValidations.length})`, en: `Version Diff (${conceptValidations.length})` },
                  ] as const
                ).map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setActiveSubTab(tb.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      activeSubTab === tb.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'zh' ? tb.zh : tb.en}
                  </button>
                ))}
              </div>

              {/* TAB 1: 9 DIMENSIONS */}
              {activeSubTab === 'dimensions' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {latestValidation.dimensions.map((dim) => (
                    <div key={dim.key} className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {lang === 'zh' ? dim.labelZh : dim.labelEn}
                        </h3>
                        <ValidationStatusText status={dim.status} lang={lang} />
                      </div>

                      <p className="text-xs leading-relaxed text-slate-700">{dim.analysis}</p>

                      <div className="rounded bg-slate-50 p-2.5 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">{t(lang, '研究依据：', 'Evidence Basis: ')}</span>
                        {dim.evidenceBasis}
                      </div>

                      {dim.issues.length > 0 && (
                        <div className="text-xs text-rose-800">
                          <span className="font-semibold">{t(lang, '存在问题：', 'Issues: ')}</span>
                          {dim.issues.join('；')}
                        </div>
                      )}

                      {dim.optimizationSuggestions.length > 0 && (
                        <div className="space-y-2 border-t border-slate-100 pt-2.5">
                          <div className="text-xs font-semibold text-slate-800">
                            {t(lang, '优化建议（由您决定是否采纳）：', 'Suggestions (User-Confirmed):')}
                          </div>
                          {dim.optimizationSuggestions.map((sug, idx) => {
                            const existingTask = concept.revisionTasks.find((r) => r.suggestion === sug);
                            return (
                              <div key={idx} className="flex flex-col gap-2 rounded border border-slate-200 bg-slate-50/60 p-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                                <span className="text-slate-700">{sug}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleSuggestionAction(dim.key, sug, 'accepted')}
                                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                      existingTask?.status === 'accepted' || existingTask?.status === 'done'
                                        ? 'bg-emerald-600 text-white'
                                        : 'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                    {existingTask?.status === 'accepted'
                                      ? t(lang, '已采纳', 'Accepted')
                                      : existingTask?.status === 'done'
                                      ? t(lang, '已修改', 'Done')
                                      : t(lang, '加入修改任务', 'Accept')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSuggestionAction(dim.key, sug, 'rejected')}
                                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] cursor-pointer ${
                                      existingTask?.status === 'rejected'
                                        ? 'bg-slate-200 text-slate-700'
                                        : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                                    }`}
                                  >
                                    <X className="h-3 w-3" />
                                    {t(lang, '拒绝', 'Reject')}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {dim.needsVerification.length > 0 && (
                        <div className="text-xs text-amber-800">
                          <span className="font-semibold">{t(lang, '需进一步核实：', 'Verify: ')}</span>
                          {dim.needsVerification.join('；')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 2: AUDIENCE PERSPECTIVE SIMULATION */}
              {activeSubTab === 'perspectives' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {t(
                        lang,
                        '重要说明：以下内容属于基于前期研究洞察生成的「AI 模拟受众理解测试」，仅用于暴露潜在盲区与误读风险，不代表真实用户访谈或实际投放反馈。',
                        'Important Notice: These results are AI-simulated Audience Perspective Tests derived from research insights—NOT real user interviews or live campaign metrics.'
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {latestValidation.audiencePerspectives.map((p) => (
                      <div key={p.id} className="rounded-lg border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
                        <div className="border-b border-slate-100 pb-2">
                          <div className="text-sm font-semibold text-slate-900">{p.personaName}</div>
                          <div className="mt-0.5 text-slate-500">
                            {t(lang, '既有认知背景：', 'Prior Knowledge: ')}
                            {p.priorKnowledgeLevel}
                          </div>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">{t(lang, '最先注意到的信息：', 'First Noticed: ')}</span>
                          <span className="text-slate-700">{p.firstNoticed}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-800">{t(lang, '可能理解的核心信息：', 'Understood Message: ')}</span>
                          <span className="text-slate-700">{p.understoodMessage}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-amber-800">{t(lang, '可能遗漏的信息：', 'Likely Missed: ')}</span>
                          <span className="text-slate-700">{p.likelyMissed}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-rose-700">{t(lang, '可能产生的误读：', 'Potential Misreading: ')}</span>
                          <span className="text-slate-700">{p.potentialMisreading}</span>
                        </div>
                        <div className="rounded bg-slate-50 p-2">
                          <span className="font-semibold text-slate-800">{t(lang, '建议补充的上下文：', 'Needed Context: ')}</span>
                          <span className="text-slate-700">{p.neededContext}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 3: CROSS-MARKET VALIDATION REPORT */}
              {activeSubTab === 'cross_market' && latestValidation.crossMarketSummary && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <h3 className="text-sm font-semibold text-emerald-800">
                        {t(lang, '可全球/跨市场统一保留的内容', 'Globally Consistent Core')}
                      </h3>
                      <ul className="mt-2 list-disc pl-4 space-y-1.5 text-xs text-slate-700">
                        {latestValidation.crossMarketSummary.globallyConsistent.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <h3 className="text-sm font-semibold text-indigo-800">
                        {t(lang, '建议优先调整事项', 'Priority Adjustments')}
                      </h3>
                      <ul className="mt-2 list-disc pl-4 space-y-1.5 text-xs text-slate-700">
                        {latestValidation.crossMarketSummary.priorityAdjustments.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="px-4 py-3 font-semibold">{t(lang, '目标市场', 'Market')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, '需分市场本土化', 'Needs Localization')}</th>
                          <th className="px-4 py-3 font-semibold text-rose-800">{t(lang, '禁用表达', 'Avoid Expressions')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, '独立文化障碍', 'Cultural Barriers')}</th>
                          <th className="px-4 py-3 font-semibold text-amber-800">{t(lang, '证据缺口', 'Evidence Gaps')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeProject.markets.map((m) => {
                          const loc = latestValidation.crossMarketSummary?.needsLocalization.filter((x) => x.marketId === m.id) || [];
                          const avd = latestValidation.crossMarketSummary?.avoidExpressions.filter((x) => x.marketId === m.id) || [];
                          const bar = latestValidation.crossMarketSummary?.marketBarriers.filter((x) => x.marketId === m.id) || [];
                          const gap = latestValidation.crossMarketSummary?.evidenceGaps.filter((x) => x.marketId === m.id) || [];
                          return (
                            <tr key={m.id} className="align-top">
                              <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                                {lang === 'zh' ? m.labelZh : m.labelEn}
                              </td>
                              <td className="px-4 py-3 text-slate-700">{loc.map((x) => x.detail).join('；') || '—'}</td>
                              <td className="px-4 py-3 text-rose-800">{avd.map((x) => x.detail).join('；') || '—'}</td>
                              <td className="px-4 py-3 text-slate-700">{bar.map((x) => x.detail).join('；') || '—'}</td>
                              <td className="px-4 py-3 text-amber-800">{gap.map((x) => x.detail).join('；') || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: BEFORE/AFTER COMPARISON */}
              {activeSubTab === 'compare' && (
                <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <GitCompare className="h-4 w-4 text-indigo-600" />
                    {t(lang, '修改前后验证结果对比', 'Validation Runs Comparison')}
                  </div>
                  {!previousValidation ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      {t(
                        lang,
                        '当前仅有一条验证记录。返回 Step 4 根据建议修改创意并重新运行验证后，即可在此并列对比前后状态变化。',
                        'Only one validation run exists so far. Revise in Step 4 and re-run validation to compare before & after.'
                      )}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50">
                            <th className="p-3 font-semibold">{t(lang, '验证维度', 'Dimension')}</th>
                            <th className="p-3 font-semibold">{previousValidation.versionLabel}</th>
                            <th className="p-3 font-semibold text-indigo-700">{latestValidation.versionLabel}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {latestValidation.dimensions.map((cur) => {
                            const prevDim = previousValidation.dimensions.find((d) => d.key === cur.key);
                            return (
                              <tr key={cur.key}>
                                <td className="p-3 font-medium text-slate-900">{lang === 'zh' ? cur.labelZh : cur.labelEn}</td>
                                <td className="p-3">
                                  {prevDim ? <ValidationStatusText status={prevDim.status} lang={lang} /> : '—'}
                                </td>
                                <td className="p-3">
                                  <ValidationStatusText status={cur.status} lang={lang} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
