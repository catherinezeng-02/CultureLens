import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  ExternalLink,
  FolderPlus,
  Loader2,
  Move,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import {
  CulturalElement,
  Opportunity,
  QualitativeLevel,
  TrendCase,
} from '../types';
import { invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  DemoDataTag,
  EmptyState,
  QualitativeLevelText,
  SectionHeader,
  StaleWarningBanner,
} from './ui/WorkspacePrimitives';

function toQualitative(pos: number): QualitativeLevel {
  if (pos < 35) return 'low';
  if (pos < 68) return 'medium';
  return 'high';
}

export function Step3CulturalTrendBridge() {
  const {
    activeProject,
    activeMarketId,
    setActiveMarketId,
    lang,
    mode,
    setMode,
    updateProject,
    setNavSection,
    markStepCompleted,
    clearStaleModule,
    showToast,
  } = useCultureLens();

  const [activeTab, setActiveTab] = useState<'mapping' | 'trendbridge' | 'matching'>('mapping');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showAddElement, setShowAddElement] = useState(false);
  const [newElName, setNewElName] = useState('');
  const [newElCategory, setNewElCategory] = useState('技术能力');
  const [newElDesc, setNewElDesc] = useState('');
  const [newElHook, setNewElHook] = useState('');

  // TrendBridge State
  const [selectedTrendId, setSelectedTrendId] = useState<string | null>(null);
  const [showAddTrend, setShowAddTrend] = useState(false);
  const [trendFilterOrigin, setTrendFilterOrigin] = useState('all');
  const [trendFilterMech, setTrendFilterMech] = useState('all');
  const [trTitle, setTrTitle] = useState('');
  const [trIndustry, setTrIndustry] = useState('生活方式 / 娱乐');
  const [trPlatform, setTrPlatform] = useState('TikTok');
  const [trOrigin, setTrOrigin] = useState('北美 / 英语区');
  const [trUrl, setTrUrl] = useState('');
  const [trDesc, setTrDesc] = useState('');
  const [trScript, setTrScript] = useState('');
  const [trReason, setTrReason] = useState('');
  const [trViews, setTrViews] = useState('');
  const [trVerified, setTrVerified] = useState(false);

  const [loadingModule, setLoadingModule] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = useState<string | null>(null);
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastRetryRef = useRef<(() => void) | null>(null);

  if (!activeProject) {
    return (
      <EmptyState
        title={t(lang, '未选择项目', 'No Active Project')}
        description={t(lang, '请先选择一个项目。', 'Please select a project first.')}
        actionLabel={t(lang, '返回首页', 'Dashboard')}
        onAction={() => setNavSection('dashboard')}
      />
    );
  }

  const currentMatrixMarketId =
    activeMarketId !== 'all' ? activeMarketId : activeProject.markets[0]?.id || 'us';

  const getMarketLabel = (id: string) => {
    const m = activeProject.markets.find((mk) => mk.id === id);
    return m ? (lang === 'zh' ? m.labelZh : m.labelEn) : id;
  };

  const matrixElements = activeProject.culturalElements.filter(
    (el) => el.marketId === currentMatrixMarketId
  );
  const selectedElement =
    matrixElements.find((e) => e.id === selectedElementId) || matrixElements[0] || null;

  // Interactive 2D Matrix Dragging with Pointer Events
  const updateNodePositionFromPointer = (clientX: number, clientY: number, elId: string) => {
    const box = matrixRef.current?.getBoundingClientRect();
    if (!box) return;
    const xPct = Math.max(6, Math.min(94, ((clientX - box.left) / box.width) * 100));
    const yPct = Math.max(6, Math.min(94, (1 - (clientY - box.top) / box.height) * 100));
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      culturalElements: prev.culturalElements.map((item) =>
        item.id === elId
          ? {
              ...item,
              familiarityPos: Math.round(xPct),
              noveltyPos: Math.round(yPct),
              familiarity: toQualitative(xPct),
              novelty: toQualitative(yPct),
              isEdited: true,
            }
          : item
      ),
    }));
  };

  const handleDeconstructSubject = async () => {
    setAiError(null);
    setAiErrorCode(null);
    lastRetryRef.current = handleDeconstructSubject;
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需为当前项目实时解构传播主体元素，请切换至 Live AI Mode，或点击「新增元素」手动添加。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to deconstruct subjects dynamically.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingModule('mapping');
    try {
      const res = await invokeAiModule<{ elements: any[] }>(
        'deconstructCulturalElements',
        {
          subjectIntro: activeProject.subjectIntro,
          theme: activeProject.theme,
          goals: activeProject.goals,
          targetMarket: activeProject.markets.find((m) => m.id === currentMatrixMarketId),
          audienceInsights: activeProject.audienceInsights.filter(
            (i) => i.marketId === currentMatrixMarketId
          ),
          includedSources: activeProject.researchSources
            .filter((s) => s.reviewStatus === 'included')
            .map((s) => ({ id: s.id, title: s.title, content: s.content })),
        },
        { lang, mode, signal: controller.signal }
      );
      const now = new Date().toISOString();
      const added: CulturalElement[] = (res.elements || []).map((el, idx) => ({
        id: `el-${Date.now()}-${idx}`,
        projectId: activeProject.id,
        marketId: currentMatrixMarketId,
        name: el.name,
        description: el.description,
        category: el.category,
        familiarity: el.familiarity || toQualitative(el.familiarityPos ?? 50),
        familiarityPos: Math.max(8, Math.min(92, Number(el.familiarityPos ?? 50))),
        novelty: el.novelty || toQualitative(el.noveltyPos ?? 50),
        noveltyPos: Math.max(8, Math.min(92, Number(el.noveltyPos ?? 50))),
        interestHook: el.interestHook,
        culturalBarrier: el.culturalBarrier,
        communicationValue: el.communicationValue,
        supportingSourceIds: Array.isArray(el.supportingSourceIds) ? el.supportingSourceIds : [],
        risks: el.risks,
        rationale: el.rationale,
        inAssetPool: false,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      }));
      updateProject(
        activeProject.id,
        (prev) => ({
          ...prev,
          culturalElements: [
            ...added,
            ...prev.culturalElements.filter((e) => e.marketId !== currentMatrixMarketId || e.isEdited),
          ],
          staleModules: { ...prev.staleModules, culturalMapping: false },
        }),
        { markStale: ['opportunities'] }
      );
      if (added[0]) setSelectedElementId(added[0].id);
      showToast(t(lang, `已解构 ${added.length} 个文化传播元素`, `Deconstructed ${added.length} elements`), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingModule(null);
    }
  };

  const handleAddElement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newElName.trim()) return;
    const now = new Date().toISOString();
    const el: CulturalElement = {
      id: `el-usr-${Date.now()}`,
      projectId: activeProject.id,
      marketId: currentMatrixMarketId,
      name: newElName.trim(),
      description: newElDesc.trim() || '—',
      category: newElCategory,
      familiarity: 'medium',
      familiarityPos: 45,
      novelty: 'high',
      noveltyPos: 75,
      interestHook: newElHook.trim() || '—',
      culturalBarrier: t(lang, '待结合受众洞察评估', 'Pending evaluation'),
      communicationValue: t(lang, '人工补充核心元素', 'User-added core element'),
      supportingSourceIds: [],
      risks: t(lang, '需后续验证受众理解度', 'Requires validation'),
      rationale: t(lang, '用户手动添加至机会矩阵，可直接拖拽调整坐标。', 'Manually added; drag node to reposition.'),
      inAssetPool: false,
      isEdited: true,
      createdAt: now,
      updatedAt: now,
    };
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      culturalElements: [el, ...prev.culturalElements],
    }));
    setSelectedElementId(el.id);
    setNewElName('');
    setNewElDesc('');
    setNewElHook('');
    setShowAddElement(false);
  };

  const addElementToPool = (el: CulturalElement) => {
    if (activeProject.assetPool.some((a) => a.refId === el.id)) {
      showToast(t(lang, '该元素已在素材池中', 'Already in Asset Pool'), 'info');
      return;
    }
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      culturalElements: prev.culturalElements.map((item) =>
        item.id === el.id ? { ...item, inAssetPool: true } : item
      ),
      assetPool: [
        {
          id: `asset-${Date.now()}`,
          projectId: prev.id,
          sourceType: 'element',
          refId: el.id,
          title: `${t(lang, '主体元素：', 'Element: ')}${el.name}`,
          summary: el.communicationValue || el.description,
          marketId: el.marketId,
          tags: [el.category, getMarketLabel(el.marketId)],
          provenanceChain: [...el.supportingSourceIds, el.id],
          createdAt: new Date().toISOString(),
          isDemo: el.isDemo,
        },
        ...prev.assetPool,
      ],
    }));
    showToast(t(lang, '已加入创意素材池', 'Added to Creative Asset Pool'), 'success');
  };

  // TrendBridge Handlers
  const handleAddTrendCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trTitle.trim() || !trDesc.trim()) {
      setAiError(t(lang, '请填写案例名称与内容描述。', 'Please provide case title and description.'));
      return;
    }
    const now = new Date().toISOString();
    const newCase: TrendCase = {
      id: `tr-${Date.now()}`,
      projectId: activeProject.id,
      title: trTitle.trim(),
      industry: trIndustry,
      platform: trPlatform,
      originMarket: trOrigin,
      publishedAt: now.slice(0, 10),
      contentType: 'Short Video / Social Trend',
      url: trUrl.trim(),
      description: trDesc.trim(),
      scriptOrTranscript: trScript.trim() || undefined,
      metrics: {
        views: trViews.trim() || undefined,
        verifiedData: trVerified,
      },
      selectionReason: trReason.trim() || t(lang, '跨界传播机制参考', 'Cross-industry mechanism reference'),
      targetMarketIds: activeProject.markets.map((m) => m.id),
      transferAnalyses: [],
      inAssetPool: false,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      trendCases: [newCase, ...prev.trendCases],
    }));
    setSelectedTrendId(newCase.id);
    setTrTitle('');
    setTrUrl('');
    setTrDesc('');
    setTrScript('');
    setTrReason('');
    setTrViews('');
    setShowAddTrend(false);
    showToast(t(lang, '已保存热点案例，点击「解构热点」即可提取可迁移机制。', 'Saved trend case. Click "Deconstruct Trend" to analyze.'), 'success');
  };

  const handleDeconstructTrend = async (tc: TrendCase) => {
    setAiError(null);
    setAiErrorCode(null);
    lastRetryRef.current = () => handleDeconstructTrend(tc);
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需对热点案例执行实时 10 维度机制解构与跨市场迁移分析，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to deconstruct trend cases dynamically.'
        )
      );
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingModule(`trend-${tc.id}`);
    try {
      const res = await invokeAiModule<{ mechanism: TrendCase['mechanism']; transferAnalyses: TrendCase['transferAnalyses'] }>(
        'analyzeTrendMechanism',
        {
          trendCase: tc,
          projectTheme: activeProject.theme,
          targetMarkets: activeProject.markets,
          audienceInsights: activeProject.audienceInsights,
        },
        { lang, mode, signal: controller.signal }
      );
      updateProject(
        activeProject.id,
        (prev) => ({
          ...prev,
          trendCases: prev.trendCases.map((item) =>
            item.id === tc.id
              ? { ...item, mechanism: res.mechanism, transferAnalyses: res.transferAnalyses || [] }
              : item
          ),
        }),
        { markStale: ['opportunities'] }
      );
      showToast(t(lang, '热点机制与跨市场迁移分析完成', 'Trend mechanism & transferability analyzed'), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingModule(null);
    }
  };

  const addTrendToPool = (tc: TrendCase) => {
    if (activeProject.assetPool.some((a) => a.refId === tc.id)) {
      showToast(t(lang, '该热点机制已在素材池中', 'Already in Asset Pool'), 'info');
      return;
    }
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      trendCases: prev.trendCases.map((item) =>
        item.id === tc.id ? { ...item, inAssetPool: true } : item
      ),
      assetPool: [
        {
          id: `asset-${Date.now()}`,
          projectId: prev.id,
          sourceType: 'trend',
          refId: tc.id,
          title: `${t(lang, '热点机制：', 'Trend: ')}${tc.mechanism?.coreMechanism || tc.title}`,
          summary: tc.mechanism?.transferableElements.join(' · ') || tc.description,
          platform: tc.platform,
          tags: tc.mechanism?.mechanismTags || [tc.industry],
          provenanceChain: [tc.id],
          createdAt: new Date().toISOString(),
          isDemo: tc.isDemo,
        },
        ...prev.assetPool,
      ],
    }));
    showToast(t(lang, '可迁移机制已加入创意素材池', 'Added trend mechanism to Asset Pool'), 'success');
  };

  // Opportunity Matching
  const handleMatchOpportunities = async () => {
    setAiError(null);
    setAiErrorCode(null);
    lastRetryRef.current = handleMatchOpportunities;
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。请切换至 Live AI Mode，根据当前项目的主体元素、受众洞察与热点机制动态匹配传播机会。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to dynamically match opportunities.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingModule('matching');
    try {
      const targetMarketIds =
        activeMarketId === 'all' ? activeProject.markets.map((m) => m.id) : [activeMarketId];
      const res = await invokeAiModule<{ opportunities: any[] }>(
        'matchCreativeOpportunities',
        {
          projectGoals: activeProject.goals,
          constraints: activeProject.constraints,
          targetMarkets: activeProject.markets.filter((m) => targetMarketIds.includes(m.id)),
          culturalElements: activeProject.culturalElements,
          audienceInsights: activeProject.audienceInsights,
          trendCases: activeProject.trendCases,
        },
        { lang, mode, signal: controller.signal }
      );
      const now = new Date().toISOString();
      const matched: Opportunity[] = (res.opportunities || []).map((o, idx) => ({
        id: `opp-${Date.now()}-${idx}`,
        projectId: activeProject.id,
        title: o.title,
        marketId: o.marketId || targetMarketIds[0] || 'us',
        elementIds: Array.isArray(o.elementIds) ? o.elementIds : [],
        insightIds: Array.isArray(o.insightIds) ? o.insightIds : [],
        trendCaseIds: Array.isArray(o.trendCaseIds) ? o.trendCaseIds : [],
        matchRationale: o.matchRationale,
        expressionDirection: o.expressionDirection,
        goalAlignment: o.goalAlignment,
        risks: o.risks,
        questionsToVerify: Array.isArray(o.questionsToVerify) ? o.questionsToVerify : [],
        missingTrendReference: Boolean(o.missingTrendReference || activeProject.trendCases.length === 0),
        status: 'active',
        inAssetPool: false,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      }));
      updateProject(activeProject.id, (prev) => ({
        ...prev,
        opportunities: [...matched, ...prev.opportunities.filter((op) => op.status === 'bookmarked')],
        staleModules: { ...prev.staleModules, opportunities: false },
      }));
      markStepCompleted(activeProject.id, 'step3');
      showToast(t(lang, `已匹配 ${matched.length} 个潜在传播机会`, `Matched ${matched.length} opportunities`), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingModule(null);
    }
  };

  const addOppToPool = (opp: Opportunity) => {
    if (activeProject.assetPool.some((a) => a.refId === opp.id)) {
      showToast(t(lang, '该传播机会已在素材池中', 'Already in Asset Pool'), 'info');
      return;
    }
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      opportunities: prev.opportunities.map((o) => (o.id === opp.id ? { ...o, inAssetPool: true } : o)),
      assetPool: [
        {
          id: `asset-${Date.now()}`,
          projectId: prev.id,
          sourceType: 'opportunity',
          refId: opp.id,
          title: `${t(lang, '机会方向：', 'Opportunity: ')}${opp.title}`,
          summary: opp.expressionDirection,
          marketId: opp.marketId,
          tags: [getMarketLabel(opp.marketId), t(lang, '匹配方向', 'Opportunity')],
          provenanceChain: [...opp.elementIds, ...opp.insightIds, ...opp.trendCaseIds, opp.id],
          createdAt: new Date().toISOString(),
          isDemo: opp.isDemo,
        },
        ...prev.assetPool,
      ],
    }));
    showToast(t(lang, '已将传播机会加入创意素材池', 'Added opportunity to Asset Pool'), 'success');
  };

  const filteredTrends = activeProject.trendCases.filter((tc) => {
    if (trendFilterOrigin !== 'all' && !tc.originMarket.includes(trendFilterOrigin)) return false;
    if (
      trendFilterMech !== 'all' &&
      !(tc.mechanism?.mechanismTags || []).some((tag) => tag.includes(trendFilterMech))
    ) {
      return false;
    }
    return true;
  });

  const activeTrend =
    filteredTrends.find((t) => t.id === selectedTrendId) || filteredTrends[0] || null;

  const visibleOpportunities = activeProject.opportunities.filter(
    (o) => o.status !== 'excluded' && (activeMarketId === 'all' || o.marketId === activeMarketId)
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, '03. 文化解构与热点迁移 (Cultural Mapping & TrendBridge)', '03. Cultural Mapping & TrendBridge')}
        subtitle={t(
          lang,
          '拆解传播主体元素在目标市场的熟悉度与新颖度，解构跨行业热点传播机制，并匹配「主体 × 受众 × 机制」创意机会。',
          'Map subject elements on Familiarity × Novelty, deconstruct transferable trend mechanisms, and match creative opportunities.'
        )}
        actions={
          <button
            type="button"
            onClick={() => {
              markStepCompleted(activeProject.id, 'step3');
              setNavSection('step4');
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
          >
            {t(lang, '进入 04 创意工作台', 'Proceed to Step 4')}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      />

      <StaleWarningBanner
        visible={activeProject.staleModules?.culturalMapping || activeProject.staleModules?.opportunities}
        lang={lang}
        moduleNameZh="文化解构与机会匹配"
        moduleNameEn="Cultural Mapping & Opportunities"
        loading={loadingModule !== null}
        onRefresh={activeTab === 'matching' ? handleMatchOpportunities : handleDeconstructSubject}
        onDismiss={() => {
          clearStaleModule(activeProject.id, 'culturalMapping');
          clearStaleModule(activeProject.id, 'opportunities');
        }}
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
        onRetry={() => lastRetryRef.current?.()}
        onDismiss={() => {
          setAiError(null);
          setAiErrorCode(null);
        }}
      />

      {/* 3 Sub-Module Switcher */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 self-start w-fit">
        {(
          [
            { id: 'mapping', zh: 'A. Cultural Mapping 主体解构矩阵', en: 'A. Cultural Mapping' },
            { id: 'trendbridge', zh: `B. TrendBridge 热点迁移 (${activeProject.trendCases.length})`, en: `B. TrendBridge (${activeProject.trendCases.length})` },
            { id: 'matching', zh: `C. Opportunity Matching 机会匹配 (${visibleOpportunities.length})`, en: `C. Opportunities (${visibleOpportunities.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'zh' ? tab.zh : tab.en}
          </button>
        ))}
      </div>

      {/* MODULE A: CULTURAL MAPPING & INTERACTIVE MATRIX */}
      {activeTab === 'mapping' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 mr-1">
                {t(lang, '矩阵市场视角：', 'Matrix Market:')}
              </span>
              {activeProject.markets.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveMarketId(m.id);
                    setSelectedElementId(null);
                  }}
                  className={`rounded-md border px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    currentMatrixMarketId === m.id
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'zh' ? m.labelZh : m.labelEn}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {loadingModule === 'mapping' && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {t(lang, '取消', 'Cancel')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddElement((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t(lang, '新增元素', 'Add Element')}
              </button>
              <button
                type="button"
                disabled={loadingModule === 'mapping'}
                onClick={handleDeconstructSubject}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {loadingModule === 'mapping' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {t(lang, 'AI 解构传播主体', 'Deconstruct Subject')}
              </button>
            </div>
          </div>

          {showAddElement && (
            <form onSubmit={handleAddElement} className="rounded-lg border border-indigo-200 bg-white p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={newElName}
                  onChange={(e) => setNewElName(e.target.value)}
                  placeholder={t(lang, '元素名称（如：非遗双面异色绣）*', 'Element name *')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs sm:col-span-2"
                />
                <select
                  value={newElCategory}
                  onChange={(e) => setNewElCategory(e.target.value)}
                  className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  <option value="技术能力">{t(lang, '技术能力', 'Technology')}</option>
                  <option value="产品特点">{t(lang, '产品特点', 'Product Feature')}</option>
                  <option value="历史文化背景">{t(lang, '历史文化背景', 'Cultural Heritage')}</option>
                  <option value="视觉元素">{t(lang, '视觉元素', 'Visual Element')}</option>
                  <option value="使用场景">{t(lang, '使用场景', 'Use Case')}</option>
                  <option value="地域特色">{t(lang, '地域特色', 'Regional Identity')}</option>
                  <option value="认知反差">{t(lang, '认知反差', 'Cognitive Contrast')}</option>
                </select>
              </div>
              <input
                type="text"
                value={newElDesc}
                onChange={(e) => setNewElDesc(e.target.value)}
                placeholder={t(lang, '元素内容描述...', 'Element description...')}
                className="h-9 w-full rounded-md border border-slate-200 px-3 text-xs"
              />
              <input
                type="text"
                value={newElHook}
                onChange={(e) => setNewElHook(e.target.value)}
                placeholder={t(lang, '潜在受众兴趣点...', 'Potential interest hook...')}
                className="h-9 w-full rounded-md border border-slate-200 px-3 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddElement(false)} className="px-3 py-1 text-xs text-slate-600 cursor-pointer">
                  {t(lang, '取消', 'Cancel')}
                </button>
                <button type="submit" className="rounded bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer">
                  {t(lang, '添加到矩阵', 'Add to Matrix')}
                </button>
              </div>
            </form>
          )}

          {/* 2-Column Split: Interactive Quadrant Matrix (7 cols) + Node Detail Inspector (5 cols) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            {/* Matrix Canvas */}
            <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t(lang, `文化传播机会矩阵 · ${getMarketLabel(currentMatrixMarketId)}`, `Cultural Matrix · ${getMarketLabel(currentMatrixMarketId)}`)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t(lang, '点击节点查看依据，直接拖拽节点可微调定位（使用定性高/中/低评估）。', 'Click nodes to inspect rationale; drag nodes to reposition qualitatively.')}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Move className="h-3.5 w-3.5" />
                  {t(lang, '支持拖拽', 'Draggable')}
                </span>
              </div>

              <div
                ref={matrixRef}
                onPointerMove={(e) => {
                  if (draggingId) updateNodePositionFromPointer(e.clientX, e.clientY, draggingId);
                }}
                onPointerUp={() => setDraggingId(null)}
                onPointerLeave={() => setDraggingId(null)}
                className="relative min-h-[420px] flex-1 select-none rounded-md border border-slate-200 bg-slate-50/40 overflow-hidden"
              >
                {/* Quadrant Grid Lines */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-2">
                  <div className="border-r border-b border-slate-200/80 p-3">
                    <div className="text-xs font-semibold text-indigo-700">
                      {t(lang, '文化新发现', 'Cultural Discovery')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t(lang, '低熟悉度 × 高新颖度', 'Low Familiarity × High Novelty')}
                    </div>
                  </div>
                  <div className="border-b border-slate-200/80 p-3 text-right">
                    <div className="text-xs font-semibold text-emerald-700">
                      {t(lang, '旧元素的新呈现', 'Fresh Angle on Familiar')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t(lang, '高熟悉度 × 高新颖度', 'High Familiarity × High Novelty')}
                    </div>
                  </div>
                  <div className="border-r border-slate-200/80 p-3 flex flex-col justify-end">
                    <div className="text-xs font-semibold text-amber-700">
                      {t(lang, '需要建立基础认知', 'Build Baseline First')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t(lang, '低熟悉度 × 低新颖度', 'Low Familiarity × Low Novelty')}
                    </div>
                  </div>
                  <div className="p-3 flex flex-col justify-end text-right">
                    <div className="text-xs font-semibold text-slate-600">
                      {t(lang, '常规传播内容', 'Conventional Content')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t(lang, '高熟悉度 × 低新颖度', 'High Familiarity × Low Novelty')}
                    </div>
                  </div>
                </div>

                {/* Axis Captions */}
                <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[11px] font-medium text-slate-500">
                  {t(lang, '← 目标受众熟悉程度（低 → 高）→', '← Audience Familiarity (Low → High) →')}
                </div>
                <div className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 -rotate-90 origin-center text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {t(lang, '内容新颖程度（低 → 高）', 'Content Novelty (Low → High)')}
                </div>

                {/* Nodes */}
                {matrixElements.map((el) => {
                  const active = selectedElement?.id === el.id;
                  return (
                    <button
                      key={el.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedElementId(el.id);
                        setDraggingId(el.id);
                      }}
                      style={{
                        left: `${el.familiarityPos}%`,
                        bottom: `${el.noveltyPos}%`,
                      }}
                      className={`absolute -translate-x-1/2 translate-y-1/2 max-w-[170px] rounded-md border px-2.5 py-1.5 text-left text-xs shadow-xs transition-shadow cursor-grab active:cursor-grabbing ${
                        active
                          ? 'z-20 border-indigo-600 bg-indigo-600 text-white shadow-md'
                          : 'z-10 border-slate-300 bg-white text-slate-800 hover:border-indigo-400'
                      }`}
                    >
                      <div className="truncate font-medium">{el.name}</div>
                      <div className={`text-[10px] ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                        {el.category}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Inspector */}
            <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
              {selectedElement ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{selectedElement.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getMarketLabel(selectedElement.marketId)}</span>
                        <DemoDataTag lang={lang} isDemo={selectedElement.isDemo} />
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">
                        {selectedElement.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject(activeProject.id, (prev) => ({
                          ...prev,
                          culturalElements: prev.culturalElements.filter((e) => e.id !== selectedElement.id),
                        }))
                      }
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete element"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-4 border-b border-slate-100 pb-3">
                    <QualitativeLevelText
                      level={selectedElement.familiarity}
                      lang={lang}
                      label={t(lang, '受众熟悉度', 'Familiarity')}
                    />
                    <span className="text-slate-300">/</span>
                    <QualitativeLevelText
                      level={selectedElement.novelty}
                      lang={lang}
                      label={t(lang, '内容新颖度', 'Novelty')}
                    />
                  </div>

                  <div className="space-y-2.5 text-xs leading-relaxed text-slate-700">
                    <div>
                      <span className="font-semibold text-slate-900">{t(lang, '元素描述：', 'Description: ')}</span>
                      {selectedElement.description}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">{t(lang, '潜在兴趣点：', 'Interest Hook: ')}</span>
                      {selectedElement.interestHook}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">{t(lang, '文化理解门槛：', 'Cultural Barrier: ')}</span>
                      {selectedElement.culturalBarrier}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">{t(lang, '传播价值判断：', 'Communication Value: ')}</span>
                      {selectedElement.communicationValue}
                    </div>
                    <div className="rounded bg-slate-50 p-2.5">
                      <span className="font-semibold text-slate-900">{t(lang, '定位判断依据：', 'Positioning Rationale: ')}</span>
                      {selectedElement.rationale}
                    </div>
                    <div>
                      <span className="font-semibold text-rose-700">{t(lang, '潜在风险：', 'Risks: ')}</span>
                      {selectedElement.risks}
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                    <span className="text-xs text-slate-500">
                      {t(lang, '关联资料：', 'Sources: ')}
                      <span className="font-mono-tabular">{selectedElement.supportingSourceIds.length}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => addElementToPool(selectedElement)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        selectedElement.inAssetPool
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      {selectedElement.inAssetPool
                        ? t(lang, '已加入素材池', 'In Asset Pool')
                        : t(lang, '加入创意素材池', 'Add to Asset Pool')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-sm text-slate-500">
                  {t(
                    lang,
                    '当前市场暂无元素节点，点击右上角「AI 解构传播主体」或「新增元素」。',
                    'No elements for this market yet. Run AI Deconstruction or add one manually.'
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODULE B: TRENDBRIDGE */}
      {activeTab === 'trendbridge' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={trendFilterOrigin}
                onChange={(e) => setTrendFilterOrigin(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
              >
                <option value="all">{t(lang, '全部来源市场', 'All Origins')}</option>
                <option value="北美">{t(lang, '北美 / 英语区', 'North America / EN')}</option>
                <option value="中国">{t(lang, '中国国内', 'China')}</option>
                <option value="欧美">{t(lang, '欧美', 'US & Europe')}</option>
              </select>
              <select
                value={trendFilterMech}
                onChange={(e) => setTrendFilterMech(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
              >
                <option value="all">{t(lang, '全部流行机制', 'All Mechanisms')}</option>
                <option value="Expectation vs. Reality">Expectation vs. Reality</option>
                <option value="人机挑战">{t(lang, '人机/公平挑战', 'Challenge')}</option>
                <option value="POV">{t(lang, 'POV 第一人称', 'POV Narrative')}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowAddTrend((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t(lang, '导入跨界热点案例', 'Add Trend Case')}
            </button>
          </div>

          {showAddTrend && (
            <form onSubmit={handleAddTrendCase} className="rounded-lg border border-indigo-200 bg-white p-5 space-y-3">
              <div className="flex items-start gap-2 rounded bg-slate-50 p-2.5 text-xs text-slate-600">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>
                  {t(
                    lang,
                    '提示：可从娱乐、宠物、美食、科技、手工艺等任意跨行业导入热点参考；若系统无法直接解析视频流，请粘贴字幕、脚本或关键画面描述，切勿伪造未核实播放量。',
                    'Tip: Import cross-industry cases (entertainment, pets, craft, food). If a video link cannot be parsed directly, paste its script or description.'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={trTitle}
                  onChange={(e) => setTrTitle(e.target.value)}
                  placeholder={t(lang, '案例名称 *', 'Case Title *')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs sm:col-span-2"
                />
                <input
                  type="text"
                  value={trIndustry}
                  onChange={(e) => setTrIndustry(e.target.value)}
                  placeholder={t(lang, '所属行业（如：宠物/美食/手工艺）', 'Industry')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs"
                />
                <input
                  type="text"
                  value={trOrigin}
                  onChange={(e) => setTrOrigin(e.target.value)}
                  placeholder={t(lang, '原始传播市场（如：日本/美国）', 'Origin Market')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={trPlatform}
                  onChange={(e) => setTrPlatform(e.target.value)}
                  placeholder={t(lang, '来源平台 (TikTok / B站 / Reels)', 'Platform')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs"
                />
                <input
                  type="url"
                  value={trUrl}
                  onChange={(e) => setTrUrl(e.target.value)}
                  placeholder={t(lang, '案例链接（可选）', 'Reference URL (optional)')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs sm:col-span-2"
                />
              </div>

              <textarea
                rows={3}
                required
                value={trDesc}
                onChange={(e) => setTrDesc(e.target.value)}
                placeholder={t(lang, '内容画面描述、节奏结构与核心看点 *', 'Describe visuals, pacing, and hook *')}
                className="w-full rounded-md border border-slate-200 p-2.5 text-xs"
              />
              <textarea
                rows={2}
                value={trScript}
                onChange={(e) => setTrScript(e.target.value)}
                placeholder={t(lang, '视频脚本 / 字幕文本（可选）', 'Video script or captions (optional)')}
                className="w-full rounded-md border border-slate-200 p-2.5 text-xs"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-center">
                <input
                  type="text"
                  value={trReason}
                  onChange={(e) => setTrReason(e.target.value)}
                  placeholder={t(lang, '选择该案例的借鉴理由', 'Why this case?')}
                  className="h-8 rounded-md border border-slate-200 px-2.5 text-xs sm:col-span-2"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={trViews}
                    onChange={(e) => setTrViews(e.target.value)}
                    placeholder={t(lang, '已知播放/互动（无则留空）', 'Observed views (if known)')}
                    className="h-8 flex-1 rounded-md border border-slate-200 px-2.5 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 text-xs text-slate-600 whitespace-nowrap cursor-pointer">
                    <input
                      type="checkbox"
                      checked={trVerified}
                      onChange={(e) => setTrVerified(e.target.checked)}
                    />
                    {t(lang, '数据已核实', 'Verified')}
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddTrend(false)} className="px-3 py-1 text-xs text-slate-600 cursor-pointer">
                  {t(lang, '取消', 'Cancel')}
                </button>
                <button type="submit" className="rounded bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white cursor-pointer">
                  {t(lang, '保存案例', 'Save Case')}
                </button>
              </div>
            </form>
          )}

          {filteredTrends.length === 0 ? (
            <EmptyState
              title={t(lang, '暂无热点参考案例', 'No trend cases yet')}
              description={t(
                lang,
                '从娱乐、宠物、手工艺等行业导入一个高传播内容案例，拆解其中的可迁移机制。',
                'Import a cross-industry viral case to deconstruct its transferable mechanics.'
              )}
              actionLabel={t(lang, '导入热点案例', 'Add Trend Case')}
              onAction={() => setShowAddTrend(true)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Case List */}
              <div className="space-y-3 lg:col-span-4">
                {filteredTrends.map((tc) => {
                  const isActive = activeTrend?.id === tc.id;
                  return (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => setSelectedTrendId(tc.id)}
                      className={`w-full rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                        isActive ? 'border-indigo-600 bg-indigo-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span>{tc.industry}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tc.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tc.originMarket}</span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">{tc.title}</div>
                      <div className="mt-1.5 text-xs text-slate-600 line-clamp-2">{tc.description}</div>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className={tc.mechanism ? 'font-medium text-emerald-700' : 'text-amber-700'}>
                          {tc.mechanism ? t(lang, '已解构机制', 'Deconstructed') : t(lang, '待解构', 'Pending')}
                        </span>
                        <DemoDataTag lang={lang} isDemo={tc.isDemo} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Case Analysis Detail */}
              <div className="lg:col-span-8">
                {activeTrend && (
                  <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
                    <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{activeTrend.industry}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeTrend.originMarket}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeTrend.platform}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {activeTrend.metrics.verifiedData
                              ? activeTrend.metrics.views || t(lang, '已核实数据', 'Verified')
                              : t(lang, '无真实播放量数据（不可直接认定为验证爆款）', 'No verified metrics')}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-slate-900">{activeTrend.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{activeTrend.description}</p>
                        {activeTrend.url && !activeTrend.isDemo && (
                          <a
                            href={activeTrend.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                          >
                            <span>{t(lang, '原始参考链接', 'Source URL')}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={loadingModule === `trend-${activeTrend.id}`}
                          onClick={() => handleDeconstructTrend(activeTrend)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
                        >
                          {loadingModule === `trend-${activeTrend.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {t(lang, '解构热点', 'Deconstruct Trend')}
                        </button>
                        <button
                          type="button"
                          onClick={() => addTrendToPool(activeTrend)}
                          className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                            activeTrend.inAssetPool
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          {activeTrend.inAssetPool ? t(lang, '已入池', 'In Pool') : t(lang, '加入素材池', 'Add to Pool')}
                        </button>
                      </div>
                    </div>

                    {!activeTrend.mechanism ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        {t(lang, '点击右上角「解构热点」，提取 10 维度流行机制并生成分市场迁移分析表。', 'Click "Deconstruct Trend" to analyze viral mechanism and transferability.')}
                      </div>
                    ) : (
                      <>
                        {/* 10-Dimension Mechanism Grid */}
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            {t(lang, '10 维度热点传播机制解构', '10-Point Viral Mechanism Breakdown')}
                          </h4>
                          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                            <div className="rounded bg-slate-50 p-3">
                              <div className="font-semibold text-slate-800">1. {t(lang, '核心流行机制', 'Core Viral Mechanism')}</div>
                              <div className="mt-1 text-slate-700">{activeTrend.mechanism.coreMechanism}</div>
                            </div>
                            <div className="rounded bg-slate-50 p-3">
                              <div className="font-semibold text-slate-800">2. {t(lang, '内容叙事结构', 'Narrative Structure')}</div>
                              <div className="mt-1 text-slate-700">{activeTrend.mechanism.narrativeStructure}</div>
                            </div>
                            <div className="rounded bg-slate-50 p-3">
                              <div className="font-semibold text-slate-800">3. {t(lang, '情绪触发机制', 'Emotional Triggers')}</div>
                              <div className="mt-1 text-slate-700">{activeTrend.mechanism.emotionalTriggers.join(' · ')}</div>
                            </div>
                            <div className="rounded bg-slate-50 p-3 space-y-1">
                              <div className="font-semibold text-slate-800">4–6. {t(lang, '迁移依赖度评估', 'Dependency Profile')}</div>
                              <div className="flex flex-wrap gap-3">
                                <QualitativeLevelText level={activeTrend.mechanism.languageDependency} lang={lang} label={t(lang, '语言依赖', 'Lang Dep')} />
                                <QualitativeLevelText level={activeTrend.mechanism.culturalDependency} lang={lang} label={t(lang, '文化依赖', 'Cult Dep')} />
                                <QualitativeLevelText level={activeTrend.mechanism.visualIndependence} lang={lang} label={t(lang, '视觉独立性', 'Visual Indep')} />
                              </div>
                              <div className="text-slate-600">{activeTrend.mechanism.visualIndependenceNote}</div>
                            </div>
                            <div className="rounded bg-emerald-50/60 p-3">
                              <div className="font-semibold text-emerald-900">7. {t(lang, '可迁移元素', 'Transferable Elements')}</div>
                              <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                                {activeTrend.mechanism.transferableElements.map((el, i) => (
                                  <li key={i}>{el}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded bg-amber-50/60 p-3">
                              <div className="font-semibold text-amber-900">8. {t(lang, '本土化障碍', 'Localization Barriers')}</div>
                              <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                                {activeTrend.mechanism.localizationBarriers.map((el, i) => (
                                  <li key={i}>{el}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded bg-slate-50 p-3">
                              <div className="font-semibold text-slate-800">9. {t(lang, '平台适配性', 'Platform Adaptability')}</div>
                              <div className="mt-1 text-slate-700">{activeTrend.mechanism.platformAdaptability}</div>
                            </div>
                            <div className="rounded bg-slate-50 p-3">
                              <div className="font-semibold text-slate-800">10. {t(lang, '证据与局限性（相关性 ≠ 因果）', 'Evidence & Limitations')}</div>
                              <div className="mt-1 text-slate-700">{activeTrend.mechanism.evidenceAndLimitations}</div>
                            </div>
                          </div>
                        </div>

                        {/* Cross-Market Transferability Table */}
                        {activeTrend.transferAnalyses.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900">
                              {t(lang, '跨市场迁移分析表', 'Cross-Market Transferability Matrix')}
                            </h4>
                            <div className="mt-2.5 overflow-x-auto rounded-md border border-slate-200">
                              <table className="w-full border-collapse text-left text-xs">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                    <th className="px-3 py-2.5 font-semibold">{t(lang, '目标市场', 'Market')}</th>
                                    <th className="px-3 py-2.5 font-semibold text-emerald-800">{t(lang, '直接保留机制', 'Retain Directly')}</th>
                                    <th className="px-3 py-2.5 font-semibold text-indigo-800">{t(lang, '需本土化调整', 'Localize')}</th>
                                    <th className="px-3 py-2.5 font-semibold text-rose-800">{t(lang, '不建议迁移 / 误读风险', 'Avoid / Misreadings')}</th>
                                    <th className="px-3 py-2.5 font-semibold">{t(lang, '待验证信息', 'Verify')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {activeTrend.transferAnalyses.map((ta) => (
                                    <tr key={ta.marketId} className="align-top">
                                      <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                                        {getMarketLabel(ta.marketId)}
                                      </td>
                                      <td className="px-3 py-2.5 text-slate-700">{ta.retainDirectly.join('；')}</td>
                                      <td className="px-3 py-2.5 text-slate-700">{ta.localizeElements.join('；')}</td>
                                      <td className="px-3 py-2.5 text-slate-700">
                                        <div>{ta.avoidTransferring.join('；')}</div>
                                        {ta.culturalMisreadings.length > 0 && (
                                          <div className="mt-1 text-rose-700">
                                            {t(lang, '误读：', 'Misreading: ')}
                                            {ta.culturalMisreadings.join('；')}
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-3 py-2.5 text-slate-600">{ta.needsVerification.join('；')}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODULE C: OPPORTUNITY MATCHING */}
      {activeTab === 'matching' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {t(lang, '匹配公式：', 'Formula: ')}
              </span>
              {t(
                lang,
                '传播主体元素 × 目标受众洞察 × 可迁移流行机制 = 潜在传播机会（提供创意方向灵感，由您在 Step 4 主导选定与撰写）',
                'Subject Element × Audience Insight × Transferable Mechanism = Communication Opportunity'
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {loadingModule === 'matching' && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {t(lang, '取消', 'Cancel')}
                </button>
              )}
              <button
                type="button"
                disabled={loadingModule === 'matching'}
                onClick={handleMatchOpportunities}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {loadingModule === 'matching' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {t(lang, '匹配潜在传播机会', 'Match Opportunities')}
              </button>
            </div>
          </div>

          {visibleOpportunities.length === 0 ? (
            <EmptyState
              title={t(lang, '暂无传播机会卡片', 'No opportunities matched yet')}
              description={t(
                lang,
                '点击上方「匹配潜在传播机会」，系统将交叉关联主体解构元素、受众洞察与热点机制。',
                'Click "Match Opportunities" to synthesize directional ideas from your research.'
              )}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {visibleOpportunities.map((opp) => {
                const linkedEls = activeProject.culturalElements.filter((e) => opp.elementIds.includes(e.id));
                const linkedIns = activeProject.audienceInsights.filter((i) => opp.insightIds.includes(i.id));
                const linkedTrs = activeProject.trendCases.filter((tr) => opp.trendCaseIds.includes(tr.id));

                return (
                  <div key={opp.id} className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-medium text-indigo-700">{getMarketLabel(opp.marketId)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{opp.goalAlignment}</span>
                            {opp.missingTrendReference && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700">{t(lang, '缺少热点机制参考', 'No Trend Reference')}</span>
                              </>
                            )}
                            <DemoDataTag lang={lang} isDemo={opp.isDemo} />
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-slate-900">{opp.title}</h3>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateProject(activeProject.id, (prev) => ({
                              ...prev,
                              opportunities: prev.opportunities.map((o) =>
                                o.id === opp.id
                                  ? { ...o, status: o.status === 'bookmarked' ? 'active' : 'bookmarked' }
                                  : o
                              ),
                            }))
                          }
                          className={`p-1 cursor-pointer ${
                            opp.status === 'bookmarked' ? 'text-amber-500' : 'text-slate-400 hover:text-slate-600'
                          }`}
                          aria-label="Bookmark opportunity"
                        >
                          <Bookmark className="h-4 w-4" fill={opp.status === 'bookmarked' ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      {/* 3-Factor Linkage Grid */}
                      <div className="grid grid-cols-1 gap-2 rounded-md bg-slate-50 p-3 text-xs sm:grid-cols-3">
                        <div>
                          <div className="font-semibold text-slate-500">{t(lang, '主体元素', 'Subject Element')}</div>
                          <div className="mt-0.5 text-slate-800">
                            {linkedEls.map((e) => e.name).join('、') || opp.elementIds.join(', ') || '—'}
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-500">{t(lang, '受众洞察', 'Audience Insight')}</div>
                          <div className="mt-0.5 text-slate-800">
                            {linkedIns.map((i) => i.title).join('；') || opp.insightIds.join(', ') || '—'}
                          </div>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-500">{t(lang, '热点机制', 'Trend Mechanism')}</div>
                          <div className="mt-0.5 text-slate-800">
                            {linkedTrs.map((tr) => tr.mechanism?.coreMechanism || tr.title).join('；') ||
                              t(lang, '暂无参考案例', 'None')}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                        <div>
                          <span className="font-semibold text-slate-900">{t(lang, '三者匹配理由：', 'Match Rationale: ')}</span>
                          {opp.matchRationale}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900">{t(lang, '潜在表达方向：', 'Expression Direction: ')}</span>
                          {opp.expressionDirection}
                        </div>
                        <div>
                          <span className="font-semibold text-rose-700">{t(lang, '传播风险：', 'Risks: ')}</span>
                          {opp.risks}
                        </div>
                        {opp.questionsToVerify.length > 0 && (
                          <div>
                            <span className="font-semibold text-amber-800">{t(lang, '待验证问题：', 'Verify: ')}</span>
                            {opp.questionsToVerify.join(' / ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(activeProject.id, (prev) => ({
                            ...prev,
                            opportunities: prev.opportunities.map((o) =>
                              o.id === opp.id ? { ...o, status: 'excluded' } : o
                            ),
                          }))
                        }
                        className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        {t(lang, '排除方向', 'Exclude')}
                      </button>

                      <button
                        type="button"
                        onClick={() => addOppToPool(opp)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          opp.inAssetPool
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        {opp.inAssetPool ? t(lang, '已入素材池', 'In Asset Pool') : t(lang, '加入创意素材池', 'Add to Asset Pool')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
