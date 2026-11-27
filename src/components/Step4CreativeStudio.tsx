import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Copy,
  GitBranch,
  History,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t } from '../i18n';
import {
  AssetPoolItem,
  CanvasBlock,
  CreativeConcept,
  CreativeVariant,
} from '../types';
import { invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  EmptyState,
  SectionHeader,
} from './ui/WorkspacePrimitives';

interface AssistantResult {
  goalAlignmentFeedback: string;
  missingElementsNotice: string[];
  recommendedAssetTips: string[];
  alternativeAngles: string[];
  suggestedHooksOrTitles: string[];
  draftRefinement: string;
}

export function Step4CreativeStudio() {
  const {
    activeProject,
    lang,
    mode,
    setMode,
    updateProject,
    setNavSection,
    markStepCompleted,
    showToast,
  } = useCultureLens();

  const [selectedConceptId, setSelectedConceptId] = useState<string>('');
  const [poolTypeFilter, setPoolTypeFilter] = useState<'all' | AssetPoolItem['sourceType']>('all');
  const [poolSearch, setPoolSearch] = useState('');
  const [showAddCustomAsset, setShowAddCustomAsset] = useState(false);
  const [customAssetTitle, setCustomAssetTitle] = useState('');
  const [customAssetSummary, setCustomAssetSummary] = useState('');

  const [activeVariantMarketId, setActiveVariantMarketId] = useState<string>('');
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [provenanceItem, setProvenanceItem] = useState<{ title: string; chain: string[]; refId?: string } | null>(null);

  // Right Panel AI Assistant
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [assistantResult, setAssistantResult] = useState<AssistantResult | null>(null);
  const [loadingAssistant, setLoadingAssistant] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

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

  const activeConcept =
    activeProject.creativeConcepts.find((c) => c.id === selectedConceptId) ||
    activeProject.creativeConcepts[0] ||
    null;

  const getMarketLabel = (id: string) => {
    const m = activeProject.markets.find((mk) => mk.id === id);
    return m ? (lang === 'zh' ? m.labelZh : m.labelEn) : id;
  };

  const filteredAssets = activeProject.assetPool.filter((item) => {
    if (poolTypeFilter !== 'all' && item.sourceType !== poolTypeFilter) return false;
    if (poolSearch.trim()) {
      const q = poolSearch.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleCreateConcept = () => {
    const now = new Date().toISOString();
    const fresh: CreativeConcept = {
      id: `con-${Date.now()}`,
      projectId: activeProject.id,
      name: t(lang, `新创意方案 #${activeProject.creativeConcepts.length + 1}`, `New Concept #${activeProject.creativeConcepts.length + 1}`),
      coreIdea: '',
      targetMarkets: activeProject.markets.map((m) => m.id),
      targetAudience: activeProject.targetAudiences.tags.join('、'),
      platforms: Object.values(activeProject.platforms).flat().filter((v, i, a) => a.indexOf(v) === i),
      coreMessage: '',
      contentFormat: activeProject.constraints.contentFormat || '',
      contentStructure: '',
      openingHook: '',
      visualStyle: '',
      narrativeApproach: '',
      copyOrScript: '',
      usedInsightIds: [],
      usedElementIds: [],
      usedTrendIds: [],
      usedOpportunityIds: [],
      canvasBlocks: [],
      localizationNotes: '',
      productionNeeds: '',
      userNotes: '',
      status: 'draft',
      variants: [],
      revisionTasks: [],
      history: [],
      createdAt: now,
      updatedAt: now,
      isDemo: false,
    };
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      creativeConcepts: [fresh, ...prev.creativeConcepts],
    }));
    setSelectedConceptId(fresh.id);
    showToast(t(lang, '已新建空白创意画布', 'Created new creative concept'), 'success');
  };

  const updateActiveConcept = (updater: (c: CreativeConcept) => CreativeConcept) => {
    if (!activeConcept) return;
    updateProject(
      activeProject.id,
      (prev) => ({
        ...prev,
        creativeConcepts: prev.creativeConcepts.map((c) =>
          c.id === activeConcept.id ? { ...updater(c), updatedAt: new Date().toISOString() } : c
        ),
      }),
      { markStale: ['validation'] }
    );
  };

  const handleAttachAssetToCanvas = (asset: AssetPoolItem) => {
    if (!activeConcept) {
      showToast(t(lang, '请先新建或选择一个创意方案。', 'Create or select a concept first.'), 'info');
      return;
    }
    if (activeConcept.canvasBlocks.some((b) => b.assetId === asset.id)) {
      showToast(t(lang, '该研究素材已加入当前画布。', 'Asset already on canvas.'), 'info');
      return;
    }

    const block: CanvasBlock = {
      id: `blk-${Date.now()}`,
      assetId: asset.id,
      sourceType: asset.sourceType,
      refId: asset.refId,
      title: asset.title,
      summary: asset.summary,
      note: '',
    };

    updateActiveConcept((c) => ({
      ...c,
      canvasBlocks: [...c.canvasBlocks, block],
      usedInsightIds:
        asset.sourceType === 'insight' && asset.refId && !c.usedInsightIds.includes(asset.refId)
          ? [...c.usedInsightIds, asset.refId]
          : c.usedInsightIds,
      usedElementIds:
        asset.sourceType === 'element' && asset.refId && !c.usedElementIds.includes(asset.refId)
          ? [...c.usedElementIds, asset.refId]
          : c.usedElementIds,
      usedTrendIds:
        asset.sourceType === 'trend' && asset.refId && !c.usedTrendIds.includes(asset.refId)
          ? [...c.usedTrendIds, asset.refId]
          : c.usedTrendIds,
      usedOpportunityIds:
        asset.sourceType === 'opportunity' && asset.refId && !c.usedOpportunityIds.includes(asset.refId)
          ? [...c.usedOpportunityIds, asset.refId]
          : c.usedOpportunityIds,
    }));
  };

  const moveCanvasBlock = (idx: number, dir: -1 | 1) => {
    if (!activeConcept) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= activeConcept.canvasBlocks.length) return;
    const next = [...activeConcept.canvasBlocks];
    const [item] = next.splice(idx, 1);
    next.splice(nextIdx, 0, item);
    updateActiveConcept((c) => ({ ...c, canvasBlocks: next }));
  };

  const handleSaveSnapshot = () => {
    if (!activeConcept) return;
    const verNum = activeConcept.history.length + 1;
    updateActiveConcept((c) => ({
      ...c,
      history: [
        {
          id: `hist-${Date.now()}`,
          savedAt: new Date().toISOString(),
          label: `v${verNum}.0 (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
          snapshot: {
            name: c.name,
            coreIdea: c.coreIdea,
            coreMessage: c.coreMessage,
            copyOrScript: c.copyOrScript,
          },
        },
        ...c.history,
      ],
    }));
    showToast(t(lang, '已保存历史版本快照', 'Saved version snapshot'), 'success');
  };

  const ensureMarketVariant = (marketId: string): CreativeVariant | undefined => {
    if (!activeConcept) return undefined;
    return activeConcept.variants.find((v) => v.marketId === marketId);
  };

  const createMarketVariant = (marketId: string) => {
    if (!activeConcept) return;
    const mkt = activeProject.markets.find((m) => m.id === marketId);
    const newVar: CreativeVariant = {
      id: `var-${Date.now()}`,
      marketId,
      title: activeConcept.name,
      language: mkt?.language || 'Local',
      culturalReferences: '',
      visualElements: activeConcept.visualStyle,
      openingApproach: activeConcept.openingHook,
      narrativePacing: '',
      platformExpression: (activeProject.platforms[marketId] || []).join(' / '),
      explanationDepth: '',
      localizedScript: activeConcept.copyOrScript,
    };
    updateActiveConcept((c) => ({
      ...c,
      variants: [...c.variants, newVar],
    }));
  };

  const updateVariantField = (marketId: string, field: keyof CreativeVariant, value: string) => {
    updateActiveConcept((c) => ({
      ...c,
      variants: c.variants.map((v) => (v.marketId === marketId ? { ...v, [field]: value } : v)),
    }));
  };

  const handleRunAssistant = async (customAsk?: string) => {
    if (!activeConcept) return;
    setAiError(null);
    const ask = customAsk || assistantPrompt.trim();
    if (!ask) {
      setAiError(t(lang, '请输入协助需求或点击下方快捷按钮。', 'Enter a prompt or pick a quick action.'));
      return;
    }

    if (mode === 'demo') {
      // Deterministic contextual guidance based strictly on actual project data, clearly marked Demo Mode
      const unusedPool = activeProject.assetPool.filter(
        (a) => !activeConcept.canvasBlocks.some((b) => b.assetId === a.id)
      );
      setAssistantResult({
        goalAlignmentFeedback: t(
          lang,
          `[Demo 辅助提示] 当前创意「${activeConcept.name}」已关联 ${activeConcept.canvasBlocks.length} 项研究素材。目标为「${activeProject.goals.join('、')}」，请核对核心传播信息中是否显性呈现主体与城市/品牌关联。`,
          `[Demo Assistant] "${activeConcept.name}" links ${activeConcept.canvasBlocks.length} research assets. Check if core message clearly addresses goals: ${activeProject.goals.join(', ')}.`
        ),
        missingElementsNotice: [
          activeConcept.openingHook
            ? t(lang, '已设定开场吸引点，建议核对前 3 秒在静音模式下是否依然清晰。', 'Opening hook set; verify silent-autoplay clarity.')
            : t(lang, '尚未填写「开场吸引点 (Opening Hook)」，建议先明确前 3 秒视觉悬念。', 'Opening Hook is currently empty.'),
          activeConcept.variants.length < activeProject.markets.length
            ? t(lang, `仍有 ${activeProject.markets.length - activeConcept.variants.length} 个目标市场尚未建立独立本土化版本。`, `${activeProject.markets.length - activeConcept.variants.length} markets still lack localized variants.`)
            : t(lang, '所有目标市场均已配置独立本土化版本。', 'All target markets have variants.'),
        ],
        recommendedAssetTips: unusedPool.slice(0, 3).map((a) => `${a.title} — ${a.summary}`),
        alternativeAngles: [
          t(lang, '尝试用真实物理计时器或双屏对比强化可信度，避免过度精修的宣传片质感。', 'Use physical timers or split-screen contrast to boost authenticity.'),
          t(lang, '在片尾留出开放式互动提问，让评论区用户决定下一期测试内容。', 'End with a comment prompt asking viewers what to test next.'),
        ],
        suggestedHooksOrTitles: [
          `${activeConcept.name} — 1x Speed Uncut Test`,
          t(lang, '实测不加特效：我们让它和人类同台完成这件日常小事', 'No CGI test: human vs. machine on an everyday fragile task'),
        ],
        draftRefinement: t(
          lang,
          'Demo 模式下仅提供结构化自检提示，不自动改写您的文案。如需 AI 动态润色或生成多语种脚本建议，请切换至 Live AI Mode。',
          'Demo Mode offers structured checklist prompts without rewriting your draft. Switch to Live AI Mode for live copywriting assistance.'
        ),
      });
      return;
    }

    setLoadingAssistant(true);
    try {
      const res = await invokeAiModule<AssistantResult>(
        'assistCreativeDevelopment',
        {
          userRequest: ask,
          projectGoals: activeProject.goals,
          constraints: activeProject.constraints,
          concept: activeConcept,
          availableAssetPool: activeProject.assetPool,
        },
        { lang, mode }
      );
      setAssistantResult(res);
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setLoadingAssistant(false);
    }
  };

  const resolveProvenanceDetails = (chain: string[]) => {
    return chain.map((id) => {
      const src = activeProject.researchSources.find((s) => s.id === id);
      if (src) return { type: t(lang, '原始资料', 'Source'), label: src.title, detail: src.content.slice(0, 140) };
      const ins = activeProject.audienceInsights.find((i) => i.id === id);
      if (ins) return { type: t(lang, '受众洞察', 'Insight'), label: ins.title, detail: ins.content.slice(0, 140) };
      const el = activeProject.culturalElements.find((e) => e.id === id);
      if (el) return { type: t(lang, '文化元素', 'Element'), label: el.name, detail: el.rationale };
      const tr = activeProject.trendCases.find((tCase) => tCase.id === id);
      if (tr) return { type: t(lang, '热点案例', 'Trend Case'), label: tr.title, detail: tr.mechanism?.coreMechanism || tr.description };
      const opp = activeProject.opportunities.find((o) => o.id === id);
      if (opp) return { type: t(lang, '匹配机会', 'Opportunity'), label: opp.title, detail: opp.matchRationale };
      return { type: t(lang, '关联节点', 'Node'), label: id, detail: '' };
    });
  };

  const currentVarMarketId =
    activeVariantMarketId && activeProject.markets.some((m) => m.id === activeVariantMarketId)
      ? activeVariantMarketId
      : activeProject.markets[0]?.id || '';
  const currentVariant = currentVarMarketId ? ensureMarketVariant(currentVarMarketId) : undefined;

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, '04. 创意工作台 (Creative Studio)', '04. Creative Studio')}
        subtitle={t(
          lang,
          '以策划者为主导的三栏工作台：从左侧素材池拖入研究证据，在中间组合创意与分市场版本，右侧由 AI 提供上下文辅助建议。',
          'Three-column strategist-led studio: pull traceable assets from the left pool, build multi-market concepts in the center, and consult AI on the right.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateConcept}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t(lang, '新建方案', 'New Concept')}
            </button>
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              disabled={activeProject.creativeConcepts.length < 2}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              {t(lang, '对比方案', 'Compare')}
            </button>
            <button
              type="button"
              onClick={() => {
                markStepCompleted(activeProject.id, 'step4');
                setNavSection('step5');
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
            >
              {t(lang, '进入 05 方案验证', 'Validate in Step 5')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      <AiActionErrorBanner
        error={aiError}
        lang={lang}
        onSwitchToDemo={() => {
          setMode('demo');
          setAiError(null);
        }}
        onDismiss={() => setAiError(null)}
      />

      {/* Concept Selector Strip */}
      {activeProject.creativeConcepts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeProject.creativeConcepts.map((c) => {
              const active = activeConcept?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedConceptId(c.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {c.name}
                  {c.status === 'final' ? ` · ${t(lang, '最终选定', 'Final')}` : ''}
                </button>
              );
            })}
          </div>

          {activeConcept && (
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={activeConcept.status}
                onChange={(e) =>
                  updateActiveConcept((c) => ({
                    ...c,
                    status: e.target.value as CreativeConcept['status'],
                  }))
                }
                className="h-7 rounded border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700"
              >
                <option value="draft">{t(lang, '草稿 Draft', 'Draft')}</option>
                <option value="shortlisted">{t(lang, '备选 Shortlisted', 'Shortlisted')}</option>
                <option value="final">{t(lang, '最终选定 Final', 'Final Selected')}</option>
              </select>
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                {t(lang, '保存版本', 'Snapshot')}
              </button>
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, `历史 (${activeConcept.history.length})`, `History (${activeConcept.history.length})`)}
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date().toISOString();
                  const cloned: CreativeConcept = {
                    ...JSON.parse(JSON.stringify(activeConcept)),
                    id: `con-${Date.now()}`,
                    name: `${activeConcept.name} (${t(lang, '副本', 'Copy')})`,
                    status: 'draft',
                    createdAt: now,
                    updatedAt: now,
                  };
                  updateProject(activeProject.id, (prev) => ({
                    ...prev,
                    creativeConcepts: [cloned, ...prev.creativeConcepts],
                  }));
                  setSelectedConceptId(cloned.id);
                }}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                title={t(lang, '复制方案', 'Duplicate Concept')}
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  updateProject(activeProject.id, (prev) => ({
                    ...prev,
                    creativeConcepts: prev.creativeConcepts.filter((c) => c.id !== activeConcept.id),
                  }));
                  setSelectedConceptId('');
                }}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                title={t(lang, '删除方案', 'Delete Concept')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3-COLUMN WORKBENCH */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        {/* LEFT: Creative Asset Pool (3 cols) */}
        <aside className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {t(lang, '创意素材池', 'Creative Asset Pool')}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddCustomAsset((v) => !v)}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              + {t(lang, '自添素材', 'Custom')}
            </button>
          </div>

          {showAddCustomAsset && (
            <div className="rounded border border-indigo-200 bg-indigo-50/40 p-2.5 space-y-2">
              <input
                type="text"
                value={customAssetTitle}
                onChange={(e) => setCustomAssetTitle(e.target.value)}
                placeholder={t(lang, '参考素材标题...', 'Asset title...')}
                className="h-7 w-full rounded border border-slate-200 bg-white px-2 text-xs"
              />
              <textarea
                rows={2}
                value={customAssetSummary}
                onChange={(e) => setCustomAssetSummary(e.target.value)}
                placeholder={t(lang, '要点说明...', 'Summary...')}
                className="w-full rounded border border-slate-200 bg-white p-2 text-xs"
              />
              <div className="flex justify-end gap-1.5">
                <button type="button" onClick={() => setShowAddCustomAsset(false)} className="text-xs text-slate-500 cursor-pointer">
                  {t(lang, '取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!customAssetTitle.trim()) return;
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      assetPool: [
                        {
                          id: `asset-usr-${Date.now()}`,
                          projectId: prev.id,
                          sourceType: 'custom',
                          title: customAssetTitle.trim(),
                          summary: customAssetSummary.trim() || '—',
                          tags: [t(lang, '自添参考', 'Custom')],
                          provenanceChain: [],
                          createdAt: new Date().toISOString(),
                        },
                        ...prev.assetPool,
                      ],
                    }));
                    setCustomAssetTitle('');
                    setCustomAssetSummary('');
                    setShowAddCustomAsset(false);
                  }}
                  className="rounded bg-indigo-600 px-2.5 py-1 text-xs text-white cursor-pointer"
                >
                  {t(lang, '添加', 'Add')}
                </button>
              </div>
            </div>
          )}

          <input
            type="search"
            value={poolSearch}
            onChange={(e) => setPoolSearch(e.target.value)}
            placeholder={t(lang, '搜索洞察、元素、热点...', 'Filter assets...')}
            className="h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', zh: '全部', en: 'All' },
                { id: 'insight', zh: '洞察', en: 'Insight' },
                { id: 'element', zh: '元素', en: 'Element' },
                { id: 'trend', zh: '热点', en: 'Trend' },
                { id: 'opportunity', zh: '机会', en: 'Opp' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPoolTypeFilter(f.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                  poolTypeFilter === f.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {lang === 'zh' ? f.zh : f.en}
              </button>
            ))}
          </div>

          <div className="max-h-[680px] space-y-2 overflow-y-auto pr-0.5">
            {filteredAssets.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                {t(lang, '素材池为空，可从 Step 2 / 3 收藏加入或点击上方自添素材。', 'Asset pool is empty. Star items from Step 2 or 3.')}
              </p>
            ) : (
              filteredAssets.map((asset) => (
                <div
                  key={asset.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', asset.id);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50/50 p-3 text-xs hover:border-indigo-300 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                    <span>{asset.tags.join(' · ') || asset.sourceType}</span>
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">{asset.title}</div>
                  <p className="mt-1 line-clamp-2 text-slate-600">{asset.summary}</p>
                  <div className="mt-2 flex items-center justify-between">
                    {asset.provenanceChain.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setProvenanceItem({
                            title: asset.title,
                            chain: asset.provenanceChain,
                            refId: asset.refId,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 cursor-pointer"
                      >
                        <GitBranch className="h-3 w-3" />
                        {t(lang, '溯源', 'Trace')}
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => handleAttachAssetToCanvas(asset)}
                      className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                    >
                      + {t(lang, '加入画布', 'Add')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* CENTER: Creative Canvas (6 cols) */}
        <section
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const assetId = e.dataTransfer.getData('text/plain');
            const asset = activeProject.assetPool.find((a) => a.id === assetId);
            if (asset) handleAttachAssetToCanvas(asset);
          }}
          className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-6 space-y-5"
        >
          {!activeConcept ? (
            <EmptyState
              title={t(lang, '尚未建立创意方案', 'No Creative Concept Yet')}
              description={t(
                lang,
                '点击新建空白创意画布，再从左侧素材池拖入或点选研究洞察、文化元素与热点机制。',
                'Create a new concept canvas and pull insights, cultural elements, and trend mechanics from the left pool.'
              )}
              actionLabel={t(lang, '新建第一个创意方案', 'Create First Concept')}
              onAction={handleCreateConcept}
            />
          ) : (
            <>
              {/* Revision Tasks Banner (from Step 5) */}
              {activeConcept.revisionTasks.some((r) => r.status === 'pending' || r.status === 'accepted') && (
                <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    {t(lang, '来自 Step 5 验证的待修改任务', 'Revision Tasks from Step 5 Validation')}
                  </div>
                  {activeConcept.revisionTasks
                    .filter((r) => r.status !== 'rejected')
                    .map((task) => (
                      <div key={task.id} className="flex items-start justify-between gap-2 text-xs text-amber-900">
                        <span className={task.status === 'done' ? 'line-through text-amber-700/70' : ''}>
                          · {task.suggestion}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveConcept((c) => ({
                              ...c,
                              revisionTasks: c.revisionTasks.map((rt) =>
                                rt.id === task.id
                                  ? { ...rt, status: rt.status === 'done' ? 'accepted' : 'done' }
                                  : rt
                              ),
                            }))
                          }
                          className="inline-flex items-center gap-1 shrink-0 rounded bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 border border-amber-300 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {task.status === 'done' ? t(lang, '已完成', 'Done') : t(lang, '标记完成', 'Mark Done')}
                        </button>
                      </div>
                    ))}
                </div>
              )}

              {/* Attached Provenance Blocks on Canvas */}
              <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {t(lang, `创意研究支撑卡 (${activeConcept.canvasBlocks.length}) — 支持从左侧拖拽至此`, `Attached Research Blocks (${activeConcept.canvasBlocks.length}) — Drag assets here`)}
                  </span>
                </div>
                {activeConcept.canvasBlocks.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400">
                    {t(lang, '将左侧素材池的洞察、元素或热点机制拖入此处，建立可溯源的创意依据链。', 'Drop insights, elements, or trends here to anchor your concept in evidence.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeConcept.canvasBlocks.map((blk, idx) => {
                      const poolRef = activeProject.assetPool.find((a) => a.id === blk.assetId);
                      return (
                        <div key={blk.id} className="rounded border border-slate-200 bg-white p-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900">{blk.title}</div>
                              <div className="mt-0.5 text-slate-600">{blk.summary}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {poolRef && poolRef.provenanceChain.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProvenanceItem({
                                      title: blk.title,
                                      chain: poolRef.provenanceChain,
                                      refId: blk.refId,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                >
                                  <GitBranch className="h-3 w-3" />
                                  {t(lang, '溯源链路', 'Trace')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => moveCanvasBlock(idx, -1)}
                                disabled={idx === 0}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCanvasBlock(idx, 1)}
                                disabled={idx === activeConcept.canvasBlocks.length - 1}
                                className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveConcept((c) => ({
                                    ...c,
                                    canvasBlocks: c.canvasBlocks.filter((b) => b.id !== blk.id),
                                  }))
                                }
                                className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={blk.note}
                            onChange={(e) =>
                              updateActiveConcept((c) => ({
                                ...c,
                                canvasBlocks: c.canvasBlocks.map((b) =>
                                  b.id === blk.id ? { ...b, note: e.target.value } : b
                                ),
                              }))
                            }
                            placeholder={t(lang, '补充该素材在本创意中的具体用法...', 'How is this research used here?')}
                            className="mt-1.5 h-7 w-full rounded border border-slate-100 bg-slate-50 px-2 text-[11px]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Creative Concept Core Fields */}
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700">{t(lang, '创意名称', 'Concept Name')}</label>
                  <input
                    type="text"
                    value={activeConcept.name}
                    onChange={(e) => updateActiveConcept((c) => ({ ...c, name: e.target.value }))}
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">{t(lang, '核心创意 (Core Idea)', 'Core Idea')}</label>
                  <textarea
                    rows={2}
                    value={activeConcept.coreIdea}
                    onChange={(e) => updateActiveConcept((c) => ({ ...c, coreIdea: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 p-2.5 leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '核心传播信息', 'Core Message')}</label>
                    <input
                      type="text"
                      value={activeConcept.coreMessage}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, coreMessage: e.target.value }))}
                      className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '内容形式与叙事方式', 'Format & Narrative')}</label>
                    <input
                      type="text"
                      value={activeConcept.contentFormat}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, contentFormat: e.target.value }))}
                      className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">{t(lang, '开场吸引点 (Opening Hook)', 'Opening Hook')}</label>
                  <textarea
                    rows={2}
                    value={activeConcept.openingHook}
                    onChange={(e) => updateActiveConcept((c) => ({ ...c, openingHook: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 p-2.5"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '内容结构', 'Content Structure')}</label>
                    <textarea
                      rows={3}
                      value={activeConcept.contentStructure}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, contentStructure: e.target.value }))}
                      className="mt-1 w-full rounded-md border border-slate-200 p-2.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '视觉表现方式', 'Visual Style')}</label>
                    <textarea
                      rows={3}
                      value={activeConcept.visualStyle}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, visualStyle: e.target.value }))}
                      className="mt-1 w-full rounded-md border border-slate-200 p-2.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">{t(lang, '文案或分镜脚本', 'Copy / Script')}</label>
                  <textarea
                    rows={4}
                    value={activeConcept.copyOrScript}
                    onChange={(e) => updateActiveConcept((c) => ({ ...c, copyOrScript: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-slate-200 p-2.5 font-mono-tabular leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '本土化考虑', 'Localization Notes')}</label>
                    <textarea
                      rows={2}
                      value={activeConcept.localizationNotes}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, localizationNotes: e.target.value }))}
                      className="mt-1 w-full rounded-md border border-slate-200 p-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700">{t(lang, '制作资源需求与备注', 'Production Needs & Notes')}</label>
                    <textarea
                      rows={2}
                      value={activeConcept.productionNeeds}
                      onChange={(e) => updateActiveConcept((c) => ({ ...c, productionNeeds: e.target.value }))}
                      className="mt-1 w-full rounded-md border border-slate-200 p-2"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Market Variants Editor */}
              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t(lang, '多市场创意本土化版本', 'Multi-Market Localized Variants')}
                  </h3>
                </div>

                <div className="flex flex-wrap gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
                  {activeProject.markets.map((m) => {
                    const hasVariant = activeConcept.variants.some((v) => v.marketId === m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveVariantMarketId(m.id)}
                        className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                          currentVarMarketId === m.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lang === 'zh' ? m.labelZh : m.labelEn}
                        {hasVariant ? ' · ✓' : ''}
                      </button>
                    );
                  })}
                </div>

                {currentVarMarketId && !currentVariant ? (
                  <div className="rounded-md border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                    <p>
                      {t(
                        lang,
                        `尚未为「${getMarketLabel(currentVarMarketId)}」创建独立创意版本。核心传播信息保持一致，但可针对本地语言、文化参照与叙事节奏做差异化微调。`,
                        `No localized variant for ${getMarketLabel(currentVarMarketId)} yet.`
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => createMarketVariant(currentVarMarketId)}
                      className="mt-3 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      {t(lang, `创建 ${getMarketLabel(currentVarMarketId)} 市场版本`, `Create Variant`)}
                    </button>
                  </div>
                ) : currentVariant ? (
                  <div className="rounded-md border border-slate-200 bg-slate-50/40 p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="font-semibold text-slate-700">{t(lang, '市场版本标题', 'Variant Title')}</label>
                        <input
                          type="text"
                          value={currentVariant.title}
                          onChange={(e) => updateVariantField(currentVarMarketId, 'title', e.target.value)}
                          className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2.5"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700">{t(lang, '语言与平台表达', 'Language & Platform')}</label>
                        <input
                          type="text"
                          value={`${currentVariant.language} · ${currentVariant.platformExpression}`}
                          onChange={(e) => updateVariantField(currentVarMarketId, 'platformExpression', e.target.value)}
                          className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2.5"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="font-semibold text-slate-700">{t(lang, '文化参照物替换', 'Cultural References')}</label>
                        <input
                          type="text"
                          value={currentVariant.culturalReferences}
                          onChange={(e) => updateVariantField(currentVarMarketId, 'culturalReferences', e.target.value)}
                          className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2.5"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700">{t(lang, '开场方式与解释深度', 'Opening & Depth')}</label>
                        <input
                          type="text"
                          value={currentVariant.openingApproach}
                          onChange={(e) => updateVariantField(currentVarMarketId, 'openingApproach', e.target.value)}
                          className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2.5"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700">{t(lang, '本土化执行脚本', 'Localized Script')}</label>
                      <textarea
                        rows={4}
                        value={currentVariant.localizedScript}
                        onChange={(e) => updateVariantField(currentVarMarketId, 'localizedScript', e.target.value)}
                        className="mt-1 w-full rounded border border-slate-200 bg-white p-2.5 leading-relaxed"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </section>

        {/* RIGHT: AI Creative Assistant (3 cols) */}
        <aside className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-3 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t(lang, 'AI 创意助手', 'AI Creative Assistant')}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {t(
                lang,
                '仅提供方向补充、遗漏提醒与文案润色建议，绝不未经确认覆盖您的画布内容。',
                'Offers alignment checks, missing asset tips, and copy suggestions—never overwrites your canvas automatically.'
              )}
            </p>
          </div>

          <div className="space-y-1.5">
            {[
              { zh: '检查当前创意与传播目标关联', en: 'Check Goal Alignment' },
              { zh: '提醒可能遗漏的研究素材或风险', en: 'Spot Missing Assets & Risks' },
              { zh: '基于当前方向生成 3 个高吸引力开场标题', en: 'Suggest 3 Opening Hooks/Titles' },
            ].map((q, idx) => (
              <button
                key={idx}
                type="button"
                disabled={!activeConcept || loadingAssistant}
                onClick={() => handleRunAssistant(lang === 'zh' ? q.zh : q.en)}
                className="w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-40 cursor-pointer"
              >
                {lang === 'zh' ? q.zh : q.en}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <textarea
              rows={3}
              value={assistantPrompt}
              onChange={(e) => setAssistantPrompt(e.target.value)}
              placeholder={t(lang, '输入具体需求（例如：如何让英国版开头更自然？）', 'Ask for specific refinement...')}
              className="w-full rounded-md border border-slate-200 p-2.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={!activeConcept || loadingAssistant}
              onClick={() => handleRunAssistant()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {loadingAssistant ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {t(lang, '获取辅助建议', 'Ask Assistant')}
            </button>
          </div>

          {assistantResult && (
            <div className="space-y-3 border-t border-slate-100 pt-3 text-xs">
              <div>
                <div className="font-semibold text-slate-800">{t(lang, '目标一致性反馈', 'Goal Alignment')}</div>
                <p className="mt-1 text-slate-600 leading-relaxed">{assistantResult.goalAlignmentFeedback}</p>
              </div>
              {assistantResult.missingElementsNotice.length > 0 && (
                <div>
                  <div className="font-semibold text-amber-800">{t(lang, '遗漏提醒', 'Missing / Watchouts')}</div>
                  <ul className="mt-1 list-disc pl-4 space-y-1 text-slate-600">
                    {assistantResult.missingElementsNotice.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              {assistantResult.suggestedHooksOrTitles.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-800">{t(lang, '可选标题 / 开场建议', 'Suggested Hooks')}</div>
                  <div className="mt-1 space-y-1.5">
                    {assistantResult.suggestedHooksOrTitles.map((h, i) => (
                      <div key={i} className="rounded bg-slate-50 p-2">
                        <div className="text-slate-700">{h}</div>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveConcept((c) => ({
                              ...c,
                              openingHook: c.openingHook ? `${c.openingHook}\n${h}` : h,
                            }))
                          }
                          className="mt-1 text-[11px] font-medium text-indigo-600 hover:underline cursor-pointer"
                        >
                          {t(lang, '+ 插入到开场吸引点', '+ Insert to Opening Hook')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {assistantResult.draftRefinement && (
                <div className="rounded bg-slate-50 p-2.5 text-slate-600">
                  {assistantResult.draftRefinement}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* PROVENANCE TRACE MODAL */}
      {provenanceItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(lang, '创意研究溯源链路', 'Research Provenance Trace')}
              </h3>
              <button
                type="button"
                onClick={() => setProvenanceItem(null)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs font-medium text-indigo-700">{provenanceItem.title}</div>
            <div className="space-y-2.5">
              {resolveProvenanceDetails(provenanceItem.chain).map((step, i) => (
                <div key={i} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-semibold text-slate-500">
                    {i + 1}. {step.type}
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">{step.label}</div>
                  {step.detail && <div className="mt-1 text-slate-600">{step.detail}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* HISTORY SNAPSHOT MODAL */}
      {showHistoryModal && activeConcept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(lang, '历史版本记录', 'Concept Version History')}
              </h3>
              <button type="button" onClick={() => setShowHistoryModal(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            {activeConcept.history.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {t(lang, '暂无历史快照，点击顶部「保存版本」即可记录当前版本。', 'No snapshots yet.')}
              </p>
            ) : (
              <div className="max-h-96 space-y-3 overflow-y-auto">
                {activeConcept.history.map((h) => (
                  <div key={h.id} className="rounded border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{h.label}</span>
                      <span className="font-mono-tabular text-slate-400">{new Date(h.savedAt).toLocaleString()}</span>
                    </div>
                    <div className="text-slate-700">{h.snapshot.coreIdea}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* COMPARE CONCEPTS MODAL */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-4xl rounded-lg border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(lang, '多创意方案对比', 'Compare Creative Concepts')}
              </h3>
              <button type="button" onClick={() => setShowCompareModal(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="p-3 font-semibold text-slate-600">{t(lang, '对比项', 'Attribute')}</th>
                    {activeProject.creativeConcepts.map((c) => (
                      <th key={c.id} className="p-3 font-semibold text-slate-900">{c.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3 font-medium text-slate-600">{t(lang, '状态', 'Status')}</td>
                    {activeProject.creativeConcepts.map((c) => (
                      <td key={c.id} className="p-3">{c.status}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-600">{t(lang, '核心创意', 'Core Idea')}</td>
                    {activeProject.creativeConcepts.map((c) => (
                      <td key={c.id} className="p-3 text-slate-700">{c.coreIdea || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-600">{t(lang, '开场吸引点', 'Opening Hook')}</td>
                    {activeProject.creativeConcepts.map((c) => (
                      <td key={c.id} className="p-3 text-slate-700">{c.openingHook || '—'}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-600">{t(lang, '关联研究证据', 'Linked Assets')}</td>
                    {activeProject.creativeConcepts.map((c) => (
                      <td key={c.id} className="p-3 font-mono-tabular">
                        {c.canvasBlocks.length} blocks · {c.variants.length} variants
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
