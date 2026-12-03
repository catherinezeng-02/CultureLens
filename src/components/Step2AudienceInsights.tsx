import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderPlus,
  Globe,
  Info,
  Loader2,
  PauseCircle,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { INSIGHT_CATEGORIES, t } from '../i18n';
import {
  AudienceInsight,
  InsightCategory,
  ResearchSource,
  SourceEvaluation,
} from '../types';
import { fetchUrlContent, invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  DemoDataTag,
  EmptyState,
  EvidenceStatusText,
  SectionHeader,
  StaleWarningBanner,
} from './ui/WorkspacePrimitives';

export function Step2AudienceInsights() {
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

  const [subView, setSubView] = useState<'library' | 'insights' | 'comparison'>('insights');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'included' | 'candidate' | 'hold' | 'excluded'>('all');
  const [insightCategoryFilter, setInsightCategoryFilter] = useState<'all' | InsightCategory>('all');
  const [showAddSource, setShowAddSource] = useState(false);
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({});
  const [expandedInsightIds, setExpandedInsightIds] = useState<Record<string, boolean>>({});
  const [editingInsightId, setEditingInsightId] = useState<string | null>(null);
  const [screeningId, setScreeningId] = useState<string | null>(null);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [platformAccessNotice, setPlatformAccessNotice] = useState<string | null>(null);
  const [lastAiAction, setLastAiAction] = useState<'search' | 'insights' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Add Source Form State
  const [newSrcType, setNewSrcType] = useState<ResearchSource['sourceType']>('social_comments');
  const [newSrcTitle, setNewSrcTitle] = useState('');
  const [newSrcPlatform, setNewSrcPlatform] = useState('TikTok');
  const [newSrcUrl, setNewSrcUrl] = useState('');
  const [newSrcAuthor, setNewSrcAuthor] = useState('');
  const [newSrcPublishedAt, setNewSrcPublishedAt] = useState('');
  const [newSrcMarketId, setNewSrcMarketId] = useState('');
  const [newSrcTaskId, setNewSrcTaskId] = useState('');
  const [newSrcContent, setNewSrcContent] = useState('');
  const [newSrcLimitations, setNewSrcLimitations] = useState('');
  const [newSrcAttachment, setNewSrcAttachment] = useState('');

  if (!activeProject) {
    return (
      <EmptyState
        title={t(lang, '未选择项目', 'No Active Project')}
        description={t(lang, '请先在项目首页选择一个项目。', 'Select a project from Dashboard.')}
        actionLabel={t(lang, '返回首页', 'Dashboard')}
        onAction={() => setNavSection('dashboard')}
      />
    );
  }

  const getMarketLabel = (id: string) => {
    const m = activeProject.markets.find((mk) => mk.id === id);
    return m ? (lang === 'zh' ? m.labelZh : m.labelEn) : id;
  };

  const acceptedTasks = activeProject.researchTasks.filter(
    (tk) => tk.status === 'accepted' || tk.status === 'in_progress' || tk.status === 'completed'
  );

  const visibleSources = activeProject.researchSources.filter((s) => {
    if (activeMarketId !== 'all' && s.marketId !== activeMarketId) return false;
    if (sourceFilter !== 'all' && s.reviewStatus !== sourceFilter) return false;
    return true;
  });

  const includedSources = activeProject.researchSources.filter((s) => s.reviewStatus === 'included');

  const visibleInsights = activeProject.audienceInsights.filter((ins) => {
    if (activeMarketId !== 'all' && ins.marketId !== activeMarketId) return false;
    if (insightCategoryFilter !== 'all' && ins.category !== insightCategoryFilter) return false;
    return true;
  });

  const handleFetchUrl = async () => {
    if (!newSrcUrl.trim()) return;
    setFetchingUrl(true);
    setAiError(null);
    setAiErrorCode(null);
    const res = await fetchUrlContent(newSrcUrl.trim());
    setFetchingUrl(false);
    if (!res.ok) {
      setAiError(res.error || t(lang, '无法直接读取链接，请手动粘贴正文。', 'Cannot fetch URL; please paste text manually.'));
      return;
    }
    if (res.title && !newSrcTitle) setNewSrcTitle(res.title);
    if (res.content) setNewSrcContent(res.content);
    showToast(t(lang, '已提取网页文本摘要', 'Extracted webpage text'), 'success');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewSrcAttachment(file.name);
    if (!newSrcTitle) setNewSrcTitle(file.name);
    if (file.type.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setNewSrcContent(reader.result.slice(0, 6000));
        }
      };
      reader.readAsText(file);
    } else {
      setNewSrcContent((prev) =>
        prev ||
        t(
          lang,
          `[已附加文件：${file.name}] 请在此补充核心摘录、截图文字或观察要点以供证据分析。`,
          `[Attached: ${file.name}] Please summarize key observations or extracted text here.`
        )
      );
    }
    e.target.value = '';
  };

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSrcTitle.trim() || !newSrcContent.trim()) {
      setAiError(t(lang, '请填写资料标题与资料正文/摘要。', 'Please provide a source title and content.'));
      return;
    }
    const targetMkt =
      newSrcMarketId ||
      (activeMarketId !== 'all' ? activeMarketId : activeProject.markets[0]?.id || 'us');
    const mktObj = activeProject.markets.find((m) => m.id === targetMkt);

    const src: ResearchSource = {
      id: `src-${Date.now()}`,
      projectId: activeProject.id,
      title: newSrcTitle.trim(),
      platform: newSrcPlatform.trim() || 'Web',
      url: newSrcUrl.trim(),
      authorOrOrg: newSrcAuthor.trim() || t(lang, '手工录入', 'Manual Entry'),
      publishedAt: newSrcPublishedAt.trim() || new Date().toISOString().slice(0, 10),
      importedAt: new Date().toISOString(),
      marketId: targetMkt,
      language: mktObj?.language || 'Multi',
      sourceType: newSrcType,
      content: newSrcContent.trim(),
      taskId: newSrcTaskId || acceptedTasks[0]?.id || '',
      relevanceNote: '',
      limitations: newSrcLimitations.trim() || t(lang, '用户导入样本，需结合多源交叉验证。', 'User-imported sample; cross-verify across sources.'),
      reviewStatus: 'candidate',
      userNotes: '',
      attachmentName: newSrcAttachment || undefined,
      isDemo: false,
    };

    updateProject(activeProject.id, (prev) => ({
      ...prev,
      researchSources: [src, ...prev.researchSources],
    }));

    setNewSrcTitle('');
    setNewSrcUrl('');
    setNewSrcAuthor('');
    setNewSrcContent('');
    setNewSrcLimitations('');
    setNewSrcAttachment('');
    setShowAddSource(false);
    setSubView('library');
    showToast(t(lang, '已添加至候选资料库，可进行 AI 筛选或直接纳入研究。', 'Added to candidate library.'), 'success');
  };

  const setSourceReviewStatus = (sourceId: string, status: ResearchSource['reviewStatus']) => {
    updateProject(
      activeProject.id,
      (prev) => ({
        ...prev,
        researchSources: prev.researchSources.map((s) =>
          s.id === sourceId ? { ...s, reviewStatus: status } : s
        ),
      }),
      status === 'included' || status === 'excluded' ? { markStale: ['insights', 'validation'] } : undefined
    );
  };

  const handleScreenSource = async (src: ResearchSource) => {
    setAiError(null);
    setAiErrorCode(null);
    if (mode === 'demo') {
      if (src.aiEvaluation) {
        showToast(t(lang, '该演示资料已含筛选评估记录。', 'Demo source already evaluated.'), 'info');
        return;
      }
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo Mode：新建资料的动态 AI 筛选评估请切换至 Live AI Mode，或直接手动选择「纳入/排除/保留」。',
          'Demo Mode active: switch to Live AI Mode to evaluate newly added sources dynamically, or review manually.'
        )
      );
      return;
    }

    setScreeningId(src.id);
    try {
      const evaluation = await invokeAiModule<SourceEvaluation>(
        'evaluateResearchSource',
        {
          projectGoals: activeProject.goals,
          targetAudience: activeProject.targetAudiences,
          source: src,
          existingSourceTitles: activeProject.researchSources
            .filter((s) => s.id !== src.id)
            .map((s) => s.title),
        },
        { lang, mode }
      );
      updateProject(activeProject.id, (prev) => ({
        ...prev,
        researchSources: prev.researchSources.map((s) =>
          s.id === src.id ? { ...s, aiEvaluation: evaluation } : s
        ),
      }));
      showToast(t(lang, 'AI 资料初筛完成', 'Source screening complete'), 'success');
    } catch (err: any) {
      setAiError(err.message);
      setAiErrorCode(err?.code || null);
    } finally {
      setScreeningId(null);
    }
  };

  const handleWebSearchSources = async () => {
    setAiError(null);
    setAiErrorCode(null);
    setLastAiAction('search');
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需使用 Google Search 联网检索真实研究资料，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to run live Google Search grounding.'
        )
      );
      return;
    }

    const tasksToSearch =
      acceptedTasks.length > 0 ? acceptedTasks : activeProject.researchTasks;

    if (tasksToSearch.length === 0 && !activeProject.theme.trim()) {
      setAiError(
        t(
          lang,
          '请先在 STEP 1 填写传播主题或生成研究任务后再进行联网检索。',
          'Please set a project theme or research tasks in Step 1 first.'
        )
      );
      return;
    }

    const targetMarkets =
      activeMarketId === 'all'
        ? activeProject.markets
        : activeProject.markets.filter((m) => m.id === activeMarketId);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearchingWeb(true);

    try {
      const res = await invokeAiModule<{ sources: any[]; platformAccessNotice?: string }>(
        'searchResearchSources',
        {
          theme: activeProject.theme || activeProject.name,
          tasks: tasksToSearch,
          targetMarkets: targetMarkets.length > 0 ? targetMarkets : activeProject.markets,
        },
        { lang, mode, signal: controller.signal }
      );

      const existingUrls = new Set(
        activeProject.researchSources.map((s) => s.url).filter(Boolean)
      );
      const now = new Date().toISOString();
      const retrieved: ResearchSource[] = (res.sources || [])
        .filter((s) => s.url && !existingUrls.has(s.url))
        .map((s, idx) => ({
          id: `src-web-${Date.now()}-${idx}`,
          projectId: activeProject.id,
          title: s.title || s.url,
          platform: s.platform || 'Web',
          url: s.url,
          authorOrOrg: s.authorOrOrg || 'Web Source',
          publishedAt: s.publishedAt || now.slice(0, 10),
          importedAt: now,
          marketId: s.marketId || targetMarkets[0]?.id || activeProject.markets[0]?.id || 'us',
          language: s.language || 'Multi',
          sourceType:
            s.sourceType === 'news_article' || s.sourceType === 'social_comments'
              ? s.sourceType
              : 'web_link',
          content: s.content || '',
          taskId: s.taskId || tasksToSearch[0]?.id || '',
          relevanceNote: s.relevanceNote || '',
          limitations: s.limitations || t(lang, '来自公开网页检索，请打开原链接核实完整上下文。', 'Public web grounding result; verify full context via link.'),
          reviewStatus: 'candidate',
          userNotes: '',
          isDemo: false,
        }));

      if (retrieved.length > 0) {
        updateProject(activeProject.id, (prev) => ({
          ...prev,
          researchSources: [...retrieved, ...prev.researchSources],
        }));
      }

      if (res.platformAccessNotice) {
        setPlatformAccessNotice(res.platformAccessNotice);
      }
      setSubView('library');
      setSourceFilter('all');

      showToast(
        retrieved.length > 0
          ? t(
              lang,
              `已通过 Google Search 检索到 ${retrieved.length} 条真实公开来源，请筛选并纳入正式证据库。`,
              `Retrieved ${retrieved.length} real web sources via Google Search. Review and include them.`
            )
          : t(
              lang,
              '未发现新增公开链接（已有链接已去重），如有封闭平台内容请手动导入。',
              'No new unique public links returned; import closed-platform comments manually.'
            ),
        retrieved.length > 0 ? 'success' : 'info'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
        if (err?.code === 'AI_SEARCH_UNAVAILABLE') {
          setPlatformAccessNotice(
            t(
              lang,
              'Google Search 联网检索当前受限或暂不可用，不影响基础 AI 分析功能。您可以点击上方「手动导入资料」粘贴公开链接正文、评论摘录或上传文本资料后继续生成受众洞察。',
              'Google Search grounding is currently unavailable, while core AI analysis remains available. Import URLs, excerpts, or files manually below to continue.'
            )
          );
        }
      }
    } finally {
      setSearchingWeb(false);
    }
  };

  const handleGenerateInsights = async () => {
    setAiError(null);
    setAiErrorCode(null);
    setLastAiAction('insights');
    if (includedSources.length === 0) {
      setAiError(
        t(
          lang,
          '正式证据库中暂无「已纳入研究」的资料。请先在 Research Library 联网检索或导入资料并点击「纳入」后再生成洞察，以避免脱离证据的主观臆断。',
          'No included sources in the Evidence Library yet. Retrieve or import and include at least one source before generating Audience Insights.'
        )
      );
      setSubView('library');
      return;
    }

    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需基于您当前的真实证据库动态生成受众洞察，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to synthesize insights grounded in your project sources.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingInsights(true);

    try {
      const targetMarkets =
        activeMarketId === 'all'
          ? activeProject.markets
          : activeProject.markets.filter((m) => m.id === activeMarketId);

      const relevantSources = includedSources.filter((s) =>
        targetMarkets.some((m) => m.id === s.marketId)
      );

      const res = await invokeAiModule<{ insights: any[] }>(
        'analyzeAudience',
        {
          projectBrief: {
            name: activeProject.name,
            theme: activeProject.theme,
            goals: activeProject.goals,
            targetAudiences: activeProject.targetAudiences,
          },
          targetMarkets,
          includedSources: (relevantSources.length > 0 ? relevantSources : includedSources).map((s) => ({
            id: s.id,
            title: s.title,
            marketId: s.marketId,
            platform: s.platform,
            content: s.content,
            limitations: s.limitations,
          })),
        },
        { lang, mode, signal: controller.signal }
      );

      const now = new Date().toISOString();
      const generated: AudienceInsight[] = (res.insights || []).map((item, idx) => ({
        id: `ins-${Date.now()}-${idx}`,
        projectId: activeProject.id,
        marketId: item.marketId || targetMarkets[0]?.id || 'us',
        category: item.category || 'awareness',
        title: item.title,
        content: item.content,
        projectImplication: item.projectImplication,
        supportingSourceIds: Array.isArray(item.supportingSourceIds) ? item.supportingSourceIds : [],
        sourceQuotes: Array.isArray(item.sourceQuotes) ? item.sourceQuotes : [],
        evidenceStatus: item.evidenceStatus || 'inferred',
        limitations: item.limitations || '',
        verificationSuggestion: item.verificationSuggestion || '',
        userNotes: '',
        isBookmarked: false,
        inAssetPool: false,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      }));

      updateProject(
        activeProject.id,
        (prev) => {
          const kept =
            activeMarketId === 'all'
              ? prev.audienceInsights.filter((i) => i.isEdited)
              : prev.audienceInsights.filter((i) => i.marketId !== activeMarketId || i.isEdited);
          return {
            ...prev,
            audienceInsights: [...generated, ...kept],
            staleModules: { ...prev.staleModules, insights: false },
          };
        },
        { markStale: ['culturalMapping', 'opportunities', 'validation'] }
      );
      markStepCompleted(activeProject.id, 'step2');
      setSubView('insights');
      showToast(t(lang, `已生成 ${generated.length} 条基于证据的受众洞察`, `Generated ${generated.length} audience insights`), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingInsights(false);
    }
  };

  const addInsightToAssetPool = (ins: AudienceInsight) => {
    const alreadyIn = activeProject.assetPool.some((a) => a.refId === ins.id);
    if (alreadyIn) {
      showToast(t(lang, '该洞察已在创意素材池中', 'Already in Asset Pool'), 'info');
      return;
    }
    const catObj = INSIGHT_CATEGORIES.find((c) => c.id === ins.category);
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      audienceInsights: prev.audienceInsights.map((i) =>
        i.id === ins.id ? { ...i, inAssetPool: true } : i
      ),
      assetPool: [
        {
          id: `asset-${Date.now()}`,
          projectId: prev.id,
          sourceType: 'insight',
          refId: ins.id,
          title: `${t(lang, '洞察：', 'Insight: ')}${ins.title}`,
          summary: ins.projectImplication || ins.content,
          marketId: ins.marketId,
          tags: [catObj ? (lang === 'zh' ? catObj.zh : catObj.en) : ins.category, getMarketLabel(ins.marketId)],
          provenanceChain: [...ins.supportingSourceIds, ins.id],
          createdAt: new Date().toISOString(),
          isDemo: ins.isDemo,
        },
        ...prev.assetPool,
      ],
    }));
    showToast(t(lang, '已加入创意素材池（保留证据溯源）', 'Added to Creative Asset Pool with provenance'), 'success');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, '02. 受众研究与证据库 (Audience Insights)', '02. Audience Insights & Research Library')}
        subtitle={t(
          lang,
          '先建立可追溯的研究证据库并筛选样本偏差，再基于已纳入资料提炼分市场受众认知、兴趣触发点与文化障碍。',
          'Curate traceable research evidence first, then synthesize market-specific audience insights grounded in included sources.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(loadingInsights || searchingWeb) && (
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
              disabled={searchingWeb || loadingInsights}
              onClick={handleWebSearchSources}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {searchingWeb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
              {searchingWeb
                ? t(lang, '联网检索中...', 'Searching Web...')
                : t(lang, '联网检索真实资料', 'Live Web Search')}
            </button>
            <button
              type="button"
              disabled={loadingInsights || searchingWeb}
              onClick={handleGenerateInsights}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {loadingInsights ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {t(lang, '生成受众洞察', 'Generate Audience Insights')}
            </button>
            <button
              type="button"
              onClick={() => {
                markStepCompleted(activeProject.id, 'step2');
                setNavSection('step3');
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {t(lang, '进入 03 文化与热点', 'Step 3')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      <StaleWarningBanner
        visible={activeProject.staleModules?.insights}
        lang={lang}
        moduleNameZh="受众洞察"
        moduleNameEn="Audience Insights"
        loading={loadingInsights}
        onRefresh={handleGenerateInsights}
        onDismiss={() => clearStaleModule(activeProject.id, 'insights')}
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
        onRetry={() => {
          if (lastAiAction === 'search') handleWebSearchSources();
          else handleGenerateInsights();
        }}
        onDismiss={() => {
          setAiError(null);
          setAiErrorCode(null);
        }}
      />

      {/* Synced Research Tasks Strip from Step 1 */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800">
            {t(lang, '来自 STEP 1 的已确认研究任务', 'Synced Research Tasks from Step 1')}
            <span className="ml-2 font-mono-tabular text-slate-500">
              ({acceptedTasks.length})
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={searchingWeb}
              onClick={handleWebSearchSources}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" />
              {t(lang, '按研究任务执行 Google Search 检索', 'Search via Google Grounding')}
            </button>
            <button
              type="button"
              onClick={() => setNavSection('step1')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {t(lang, '返回 Step 1 管理任务', 'Manage Tasks in Step 1')}
            </button>
          </div>
        </div>

        {acceptedTasks.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            {t(
              lang,
              '暂无已确认的研究任务。可在 Step 1 点击「接受全部推荐任务」，或直接在此导入研究资料。',
              'No accepted research tasks yet. Accept tasks in Step 1 or import sources directly below.'
            )}
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {acceptedTasks
              .filter((tk) => activeMarketId === 'all' || tk.marketId === activeMarketId)
              .map((tk) => (
                <div key={tk.id} className="rounded-md border border-slate-100 bg-slate-50/70 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 truncate">{tk.title}</span>
                    <span className="shrink-0 font-medium text-indigo-700">{getMarketLabel(tk.marketId)}</span>
                  </div>
                  {tk.searchKeywords.length > 0 && (
                    <div className="mt-1.5 text-slate-500 truncate">
                      {t(lang, '建议检索词：', 'Keywords: ')}
                      <span className="font-mono-tabular text-slate-700">
                        {tk.searchKeywords.map((k) => k.query).join(' · ')}
                      </span>
                    </div>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Sub-navigation + Market Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 self-start">
          {(
            [
              {
                id: 'insights',
                zh: `受众洞察 (${activeProject.audienceInsights.length})`,
                en: `Insights (${activeProject.audienceInsights.length})`,
              },
              {
                id: 'library',
                zh: `研究证据库 (${includedSources.length}/${activeProject.researchSources.length})`,
                en: `Research Library (${includedSources.length}/${activeProject.researchSources.length})`,
              },
              {
                id: 'comparison',
                zh: '跨市场对比',
                en: 'Market Comparison',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                subView === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang === 'zh' ? tab.zh : tab.en}
            </button>
          ))}
        </div>

        {/* Market Pill Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveMarketId('all')}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              activeMarketId === 'all'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, '全部市场', 'All Markets')}
          </button>
          {activeProject.markets.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMarketId(m.id)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeMarketId === m.id
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
              }`}
            >
              {lang === 'zh' ? m.labelZh : m.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* VIEW 1: RESEARCH LIBRARY */}
      {subView === 'library' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
              {(
                [
                  { id: 'all', zh: '全部', en: 'All' },
                  { id: 'included', zh: '正式证据库', en: 'Included' },
                  { id: 'candidate', zh: '待筛选候选', en: 'Candidates' },
                  { id: 'hold', zh: '暂留', en: 'Hold' },
                  { id: 'excluded', zh: '已排除', en: 'Excluded' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSourceFilter(f.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    sourceFilter === f.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'zh' ? f.zh : f.en}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeProject.researchSources.some((s) => s.reviewStatus === 'candidate') && (
                <button
                  type="button"
                  onClick={() => {
                    updateProject(
                      activeProject.id,
                      (prev) => ({
                        ...prev,
                        researchSources: prev.researchSources.map((s) =>
                          s.reviewStatus === 'candidate' ? { ...s, reviewStatus: 'included' } : s
                        ),
                      }),
                      { markStale: ['insights'] }
                    );
                    showToast(t(lang, '已批量纳入全部候选资料', 'Included all candidates'), 'success');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {t(lang, '批量纳入候选', 'Include All Candidates')}
                </button>
              )}
              <button
                type="button"
                disabled={searchingWeb}
                onClick={handleWebSearchSources}
                className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {searchingWeb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
                {t(lang, 'Google Search 检索资料', 'Web Search Sources')}
              </button>
              <button
                type="button"
                onClick={() => setShowAddSource((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {t(lang, '手动导入资料', 'Import Source')}
              </button>
            </div>
          </div>

          {platformAccessNotice && (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{platformAccessNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setPlatformAccessNotice(null)}
                className="text-amber-700 hover:text-amber-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Import Source Form */}
          {showAddSource && (
            <form onSubmit={handleAddSource} className="rounded-lg border border-indigo-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t(lang, '导入新研究资料（不虚构未执行的网络抓取）', 'Import Research Source')}
                </h3>
                <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t(lang, '上传 TXT / CSV / PDF / 截图', 'Upload File / Screenshot')}</span>
                  <input
                    type="file"
                    accept=".txt,.csv,.md,.pdf,image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={newSrcType}
                  onChange={(e) => setNewSrcType(e.target.value as ResearchSource['sourceType'])}
                  className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  <option value="social_comments">{t(lang, '社交媒体评论', 'Social Comments')}</option>
                  <option value="news_article">{t(lang, '新闻/媒体文章', 'News Article')}</option>
                  <option value="web_link">{t(lang, '网页链接', 'Web Link')}</option>
                  <option value="manual_observation">{t(lang, '人工研究观察', 'Manual Observation')}</option>
                  <option value="document_upload">{t(lang, '上传文档 (PDF/TXT/CSV)', 'Uploaded Document')}</option>
                  <option value="screenshot">{t(lang, '截图观察', 'Screenshot')}</option>
                </select>
                <select
                  value={newSrcMarketId || (activeMarketId !== 'all' ? activeMarketId : activeProject.markets[0]?.id || '')}
                  onChange={(e) => setNewSrcMarketId(e.target.value)}
                  className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  {activeProject.markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'zh' ? m.labelZh : m.labelEn}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSrcPlatform}
                  onChange={(e) => setNewSrcPlatform(e.target.value)}
                  placeholder={t(lang, '来源平台 (TikTok/Reddit/小红书)', 'Platform')}
                  className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                />
                <select
                  value={newSrcTaskId}
                  onChange={(e) => setNewSrcTaskId(e.target.value)}
                  className="h-9 rounded-md border border-slate-200 px-2.5 text-xs"
                >
                  <option value="">{t(lang, '关联研究任务（可选）', 'Link Research Task')}</option>
                  {activeProject.researchTasks.map((tk) => (
                    <option key={tk.id} value={tk.id}>
                      {tk.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={newSrcUrl}
                  onChange={(e) => setNewSrcUrl(e.target.value)}
                  placeholder={t(lang, '粘贴原始网页链接（可选，支持尝试提取公开文本）', 'Optional URL (fetch public article text)')}
                  className="h-9 flex-1 rounded-md border border-slate-200 px-3 text-xs"
                />
                <button
                  type="button"
                  disabled={!newSrcUrl.trim() || fetchingUrl}
                  onClick={handleFetchUrl}
                  className="h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {fetchingUrl ? t(lang, '读取中...', 'Fetching...') : t(lang, '尝试提取文本', 'Fetch Text')}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={newSrcTitle}
                  onChange={(e) => setNewSrcTitle(e.target.value)}
                  placeholder={t(lang, '资料标题 *', 'Source Title *')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs sm:col-span-2"
                />
                <input
                  type="text"
                  value={newSrcAuthor}
                  onChange={(e) => setNewSrcAuthor(e.target.value)}
                  placeholder={t(lang, '作者 / 机构（可选）', 'Author / Org')}
                  className="h-9 rounded-md border border-slate-200 px-3 text-xs"
                />
              </div>

              <textarea
                rows={4}
                required
                value={newSrcContent}
                onChange={(e) => setNewSrcContent(e.target.value)}
                placeholder={t(lang, '粘贴新闻正文、社交媒体高赞评论或研究观察摘要 *', 'Paste article excerpt, social comments, or observation *')}
                className="w-full rounded-md border border-slate-200 p-3 text-xs leading-relaxed"
              />

              <input
                type="text"
                value={newSrcLimitations}
                onChange={(e) => setNewSrcLimitations(e.target.value)}
                placeholder={t(lang, '资料局限性 / 样本偏差备注（可选）', 'Limitations / Sample bias note')}
                className="h-8 w-full rounded-md border border-slate-200 px-3 text-xs"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSource(false)}
                  className="rounded-md px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  {t(lang, '取消', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
                >
                  {t(lang, '保存至候选库', 'Save Source')}
                </button>
              </div>
            </form>
          )}

          {/* Sources List */}
          {visibleSources.length === 0 ? (
            <EmptyState
              title={t(lang, '当前筛选下暂无研究资料', 'No sources in this filter')}
              description={t(
                lang,
                '请导入社交媒体评论、媒体报道或人工观察笔记，纳入正式证据库后即可驱动 AI 生成有依据的受众洞察。',
                'Import social comments, articles, or observations to build your evidence base.'
              )}
              actionLabel={t(lang, '导入第一份资料', 'Import First Source')}
              onAction={() => setShowAddSource(true)}
            />
          ) : (
            <div className="space-y-3">
              {visibleSources.map((src) => {
                const isExpanded = !!expandedSourceIds[src.id];
                return (
                  <div key={src.id} className="rounded-lg border border-slate-200 bg-white p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        {/* Unboxed Metadata */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-tabular">{src.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-indigo-700">{getMarketLabel(src.marketId)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{src.platform}</span>
                          <span aria-hidden="true">·</span>
                          <span>{src.publishedAt || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium ${
                              src.reviewStatus === 'included'
                                ? 'text-emerald-700'
                                : src.reviewStatus === 'excluded'
                                ? 'text-rose-700'
                                : src.reviewStatus === 'hold'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {src.reviewStatus === 'included'
                              ? t(lang, '已纳入正式证据库', 'Included')
                              : src.reviewStatus === 'excluded'
                              ? t(lang, '已排除', 'Excluded')
                              : src.reviewStatus === 'hold'
                              ? t(lang, '暂时保留', 'On Hold')
                              : t(lang, '待筛选候选', 'Candidate')}
                          </span>
                          <DemoDataTag lang={lang} isDemo={src.isDemo} />
                        </div>

                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{src.title}</h3>
                        {src.url && !src.isDemo && (
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-indigo-700">
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 hover:underline truncate max-w-full"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">{src.url}</span>
                            </a>
                          </div>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                          {src.content}
                        </p>

                        {src.relevanceNote && (
                          <div className="mt-2 text-xs text-slate-600">
                            <span className="font-medium text-slate-700">
                              {t(lang, '相关性判断：', 'Relevance: ')}
                            </span>
                            {src.relevanceNote}
                          </div>
                        )}

                        {src.limitations && (
                          <div className="mt-1.5 text-xs text-slate-500">
                            <span className="font-medium text-slate-600">
                              {t(lang, '样本局限性：', 'Limitations: ')}
                            </span>
                            {src.limitations}
                          </div>
                        )}
                      </div>

                      {/* Review Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSourceReviewStatus(src.id, 'included')}
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            src.reviewStatus === 'included'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 text-slate-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          {t(lang, '纳入', 'Include')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSourceReviewStatus(src.id, 'hold')}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs cursor-pointer ${
                            src.reviewStatus === 'hold'
                              ? 'border-amber-500 bg-amber-50 text-amber-800 font-medium'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <PauseCircle className="h-3 w-3" />
                          {t(lang, '保留', 'Hold')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSourceReviewStatus(src.id, 'excluded')}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs cursor-pointer ${
                            src.reviewStatus === 'excluded'
                              ? 'border-rose-500 bg-rose-50 text-rose-800 font-medium'
                              : 'border-slate-200 text-slate-600 hover:bg-rose-50'
                          }`}
                        >
                          <XCircle className="h-3 w-3" />
                          {t(lang, '排除', 'Exclude')}
                        </button>
                        <button
                          type="button"
                          disabled={screeningId === src.id}
                          onClick={() => handleScreenSource(src)}
                          className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                        >
                          {screeningId === src.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          {t(lang, 'AI 初筛', 'AI Screen')}
                        </button>
                      </div>
                    </div>

                    {/* AI Screening & User Notes Toggle */}
                    <div className="mt-3 border-t border-slate-100 pt-2.5 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSourceIds((prev) => ({ ...prev, [src.id]: !prev[src.id] }))
                        }
                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {t(lang, '展开 AI 评估与研究备注', 'AI Screening & Notes')}
                      </button>

                      {src.url && !src.isDemo && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          <span>{t(lang, '原始链接', 'Original Link')}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 rounded-md bg-slate-50 p-3.5 text-xs">
                        {src.aiEvaluation ? (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <span className="font-medium text-slate-600">{t(lang, '目标相关性：', 'Goal Relevance: ')}</span>
                              <span className="text-slate-800">{src.aiEvaluation.goalRelevance}</span>
                            </div>
                            <div>
                              <span className="font-medium text-slate-600">{t(lang, '受众匹配度：', 'Audience Match: ')}</span>
                              <span className="text-slate-800">{src.aiEvaluation.audienceMatch}</span>
                            </div>
                            <div>
                              <span className="font-medium text-slate-600">{t(lang, '质量与时效：', 'Quality & Timeliness: ')}</span>
                              <span className="text-slate-800">{src.aiEvaluation.sourceQuality} · {src.aiEvaluation.timeliness}</span>
                            </div>
                            <div>
                              <span className="font-medium text-slate-600">{t(lang, '样本偏差提示：', 'Sample Bias: ')}</span>
                              <span className="text-slate-800">{src.aiEvaluation.sampleBias}</span>
                            </div>
                            <div className="sm:col-span-2">
                              <span className="font-medium text-slate-600">{t(lang, '研究价值与重复性：', 'Value & Duplication: ')}</span>
                              <span className="text-slate-800">{src.aiEvaluation.researchValue} ({src.aiEvaluation.duplicationNote})</span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-500">
                            {t(lang, '尚未运行 AI 资料初筛。', 'AI screening has not been run for this source.')}
                          </div>
                        )}
                        <div>
                          <label className="block font-medium text-slate-600">
                            {t(lang, '人工研究备注：', 'Researcher Notes:')}
                          </label>
                          <input
                            type="text"
                            value={src.userNotes}
                            onChange={(e) =>
                              updateProject(activeProject.id, (prev) => ({
                                ...prev,
                                researchSources: prev.researchSources.map((s) =>
                                  s.id === src.id ? { ...s, userNotes: e.target.value } : s
                                ),
                              }))
                            }
                            placeholder={t(lang, '记录核查结论、偏见修正说明...', 'Add verification notes or bias correction...')}
                            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2.5 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: AUDIENCE INSIGHTS */}
      {subView === 'insights' && (
        <div className="space-y-5">
          {/* Category Segmented Filter */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setInsightCategoryFilter('all')}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                insightCategoryFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t(lang, '全部分类', 'All Categories')}
            </button>
            {INSIGHT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setInsightCategoryFilter(cat.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  insightCategoryFilter === cat.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang === 'zh' ? cat.zh : cat.en}
              </button>
            ))}
          </div>

          {!activeProject.isDemo &&
            activeProject.audienceInsights.length > 0 &&
            !includedSources.some((s) => !s.isDemo && Boolean(s.url)) && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  {t(
                    lang,
                    '当前分析基于用户提供的资料及 AI 推断，未执行实时网络检索。',
                    'Current analysis is based on user-provided materials and AI inference; live web search was not executed.'
                  )}
                </span>
              </div>
            )}

          {visibleInsights.length === 0 ? (
            <EmptyState
              title={t(lang, '当前市场下暂无受众洞察', 'No audience insights yet')}
              description={t(
                lang,
                `正式证据库当前有 ${includedSources.length} 份已纳入资料。点击顶部「生成受众洞察」提炼六大维度的受众分析。`,
                `You have ${includedSources.length} included sources. Click "Generate Audience Insights" above to analyze them.`
              )}
              actionLabel={t(lang, '前往研究证据库', 'Go to Research Library')}
              onAction={() => setSubView('library')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {visibleInsights.map((ins) => {
                const catObj = INSIGHT_CATEGORIES.find((c) => c.id === ins.category);
                const isExpanded = !!expandedInsightIds[ins.id];
                const isEditing = editingInsightId === ins.id;
                const linkedSources = activeProject.researchSources.filter((s) =>
                  ins.supportingSourceIds.includes(s.id)
                );

                return (
                  <div key={ins.id} className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
                    <div>
                      {/* Quiet Metadata Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-indigo-700">
                            {catObj ? (lang === 'zh' ? catObj.zh : catObj.en) : ins.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getMarketLabel(ins.marketId)}</span>
                          <span aria-hidden="true">·</span>
                          <EvidenceStatusText status={ins.evidenceStatus} lang={lang} />
                          <DemoDataTag lang={lang} isDemo={ins.isDemo} />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateProject(activeProject.id, (prev) => ({
                              ...prev,
                              audienceInsights: prev.audienceInsights.map((item) =>
                                item.id === ins.id ? { ...item, isBookmarked: !item.isBookmarked } : item
                              ),
                            }))
                          }
                          aria-label="Bookmark insight"
                          className={`rounded p-1 cursor-pointer ${
                            ins.isBookmarked ? 'text-amber-500' : 'text-slate-400 hover:text-slate-600'
                          }`}
                        >
                          <Bookmark className="h-4 w-4" fill={ins.isBookmarked ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      {isEditing ? (
                        <div className="mt-2 space-y-2">
                          <input
                            type="text"
                            value={ins.title}
                            onChange={(e) =>
                              updateProject(activeProject.id, (prev) => ({
                                ...prev,
                                audienceInsights: prev.audienceInsights.map((item) =>
                                  item.id === ins.id ? { ...item, title: e.target.value, isEdited: true } : item
                                ),
                              }))
                            }
                            className="h-8 w-full rounded border border-indigo-400 px-2.5 text-sm font-semibold"
                          />
                          <textarea
                            rows={3}
                            value={ins.content}
                            onChange={(e) =>
                              updateProject(activeProject.id, (prev) => ({
                                ...prev,
                                audienceInsights: prev.audienceInsights.map((item) =>
                                  item.id === ins.id ? { ...item, content: e.target.value, isEdited: true } : item
                                ),
                              }))
                            }
                            className="w-full rounded border border-indigo-400 p-2 text-xs leading-relaxed"
                          />
                          <button
                            type="button"
                            onClick={() => setEditingInsightId(null)}
                            className="rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white cursor-pointer"
                          >
                            {t(lang, '完成编辑', 'Done')}
                          </button>
                        </div>
                      ) : (
                        <>
                          <h3 className="mt-2 text-sm font-semibold text-slate-900">{ins.title}</h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{ins.content}</p>
                        </>
                      )}

                      <div className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">
                          {t(lang, '对传播项目的意义：', 'Project Implication: ')}
                        </span>
                        {ins.projectImplication}
                      </div>

                      {/* Expandable Original Quotes & Evidence */}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedInsightIds((prev) => ({ ...prev, [ins.id]: !prev[ins.id] }))
                        }
                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                      >
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {t(
                          lang,
                          `查看支撑证据与局限性 (${linkedSources.length} 份资料)`,
                          `Inspect Supporting Evidence (${linkedSources.length})`
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                          {ins.sourceQuotes.length > 0 && (
                            <div className="space-y-1">
                              <div className="font-medium text-slate-700">{t(lang, '原始引述：', 'Quotes:')}</div>
                              {ins.sourceQuotes.map((q, idx) => (
                                <blockquote key={idx} className="rounded bg-slate-50 px-2.5 py-1.5 italic text-slate-700">
                                  “{q.quote}” <span className="not-italic text-slate-400">({q.sourceId})</span>
                                </blockquote>
                              ))}
                            </div>
                          )}
                          {linkedSources.length > 0 && (
                            <div>
                              <span className="font-medium text-slate-700">{t(lang, '关联资料：', 'Sources: ')}</span>
                              {linkedSources.map((s) => s.title).join(' · ')}
                            </div>
                          )}
                          <div>
                            <span className="font-medium text-slate-700">{t(lang, '局限性：', 'Limitations: ')}</span>
                            {ins.limitations || '—'}
                          </div>
                          <div>
                            <span className="font-medium text-slate-700">{t(lang, '后续验证建议：', 'Verification: ')}</span>
                            {ins.verificationSuggestion || '—'}
                          </div>
                          <div>
                            <input
                              type="text"
                              value={ins.userNotes}
                              onChange={(e) =>
                                updateProject(activeProject.id, (prev) => ({
                                  ...prev,
                                  audienceInsights: prev.audienceInsights.map((item) =>
                                    item.id === ins.id ? { ...item, userNotes: e.target.value } : item
                                  ),
                                }))
                              }
                              placeholder={t(lang, '添加人工研判备注...', 'Add manual note...')}
                              className="mt-1 h-7 w-full rounded border border-slate-200 px-2 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingInsightId(isEditing ? null : ins.id)}
                          className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          {t(lang, '编辑', 'Edit')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateProject(activeProject.id, (prev) => ({
                              ...prev,
                              audienceInsights: prev.audienceInsights.filter((item) => item.id !== ins.id),
                            }))
                          }
                          className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          {t(lang, '删除', 'Delete')}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => addInsightToAssetPool(ins)}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          ins.inAssetPool
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                        }`}
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        {ins.inAssetPool
                          ? t(lang, '已入素材池', 'In Asset Pool')
                          : t(lang, '加入创意素材池', 'Add to Asset Pool')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: MULTI-MARKET COMPARISON TABLE */}
      {subView === 'comparison' && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="w-36 px-4 py-3 font-semibold">{t(lang, '对比维度', 'Dimension')}</th>
                {activeProject.markets.map((m) => (
                  <th key={m.id} className="min-w-[220px] px-4 py-3 font-semibold text-slate-900">
                    {lang === 'zh' ? m.labelZh : m.labelEn}
                    <div className="mt-0.5 font-normal text-slate-500">
                      {t(lang, '关联证据：', 'Sources: ')}
                      <span className="font-mono-tabular">
                        {includedSources.filter((s) => s.marketId === m.id).length}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(
                [
                  { key: 'awareness', zh: '已有认知 / 差异', en: 'Awareness & Gaps' },
                  { key: 'triggers', zh: '兴趣触发点', en: 'Interest Triggers' },
                  { key: 'barriers', zh: '文化与传播障碍', en: 'Cultural Barriers' },
                  { key: 'sentiment', zh: '情绪与潜在风险', en: 'Sentiment & Risks' },
                  { key: 'consumption', zh: '内容表达偏好', en: 'Content Preferences' },
                ] as const
              ).map((row) => (
                <tr key={row.key} className="align-top hover:bg-slate-50/50">
                  <td className="px-4 py-3.5 font-semibold text-slate-800">
                    {lang === 'zh' ? row.zh : row.en}
                  </td>
                  {activeProject.markets.map((m) => {
                    const matched = activeProject.audienceInsights.filter(
                      (i) => i.marketId === m.id && (i.category === row.key || (row.key === 'awareness' && i.category === 'gaps'))
                    );
                    const env = activeProject.context?.marketEnvironments.find((e) => e.marketId === m.id);
                    return (
                      <td key={m.id} className="px-4 py-3.5 text-slate-700 leading-relaxed">
                        {matched.length > 0 ? (
                          <ul className="space-y-2">
                            {matched.map((item) => (
                              <li key={item.id}>
                                <div className="font-medium text-slate-900">{item.title}</div>
                                <div className="mt-0.5 text-slate-600">{item.projectImplication}</div>
                              </li>
                            ))}
                          </ul>
                        ) : env && row.key === 'awareness' ? (
                          <div className="text-slate-600">{env.existingAwareness}</div>
                        ) : (
                          <span className="text-slate-400">
                            {t(lang, '证据待补充（避免臆测同一化结论）', 'Pending market-specific evidence')}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
