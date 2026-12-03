import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCheck,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import {
  DOMESTIC_PLATFORMS,
  MARKET_CATALOG,
  OVERSEAS_PLATFORMS,
  PRESET_AUDIENCE_TAGS,
  PRESET_GOALS,
  t,
} from '../i18n';
import {
  CommunicationScope,
  Market,
  ProjectContext,
  ResearchTask,
} from '../types';
import { invokeAiModule } from '../services/aiService';
import {
  AiActionErrorBanner,
  DemoDataTag,
  EmptyState,
  SectionHeader,
} from './ui/WorkspacePrimitives';

export function Step1ProjectBrief() {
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

  const [customMarketInput, setCustomMarketInput] = useState('');
  const [customAudienceTag, setCustomAudienceTag] = useState('');
  const [customGoalInput, setCustomGoalInput] = useState('');
  const [customPlatformInput, setCustomPlatformInput] = useState('');
  const [platformConfigMarketId, setPlatformConfigMarketId] = useState<string>('');
  const [loadingContext, setLoadingContext] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [lastAiAction, setLastAiAction] = useState<'context' | 'tasks' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = useState<string | null>(null);
  const [activeContextTab, setActiveContextTab] = useState<'overview' | 'markets' | 'boundaries'>('overview');
  const [addingTaskOpen, setAddingTaskOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskMarketId, setNewTaskMarketId] = useState('');
  const [newTaskPurpose, setNewTaskPurpose] = useState('');
  const [newTaskKeywords, setNewTaskKeywords] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  if (!activeProject) {
    return (
      <EmptyState
        title={t(lang, '未选择项目', 'No Active Project')}
        description={t(lang, '请先在项目首页选择一个项目或创建新项目。', 'Please select or create a project from Dashboard.')}
        actionLabel={t(lang, '返回项目首页', 'Go to Dashboard')}
        onAction={() => setNavSection('dashboard')}
      />
    );
  }

  const effectivePlatformMarketId =
    platformConfigMarketId && activeProject.markets.some((m) => m.id === platformConfigMarketId)
      ? platformConfigMarketId
      : activeProject.markets[0]?.id || '';

  const handleScopeChange = (scope: CommunicationScope) => {
    const cnMarket: Market = {
      id: 'cn_mainland',
      region: '中国国内',
      countryOrSubmarket: '中国全国',
      language: '中文',
      labelZh: '中国全国',
      labelEn: 'China Mainland',
    };

    updateProject(
      activeProject.id,
      (prev) => {
        let nextMarkets = [...prev.markets];
        if (scope === 'domestic') {
          nextMarkets = [cnMarket];
        } else if (scope === 'overseas') {
          nextMarkets = nextMarkets.filter((m) => !m.id.startsWith('cn_'));
        } else if (scope === 'both') {
          if (!nextMarkets.some((m) => m.id === 'cn_mainland')) {
            nextMarkets = [cnMarket, ...nextMarkets];
          }
        }
        return { ...prev, scope, markets: nextMarkets };
      },
      { markStale: ['context', 'insights', 'culturalMapping', 'opportunities', 'validation'] }
    );
  };

  const toggleSubmarket = (regionZh: string, sub: { id: string; labelZh: string; labelEn: string; language: string }) => {
    const exists = activeProject.markets.some((m) => m.id === sub.id);
    updateProject(
      activeProject.id,
      (prev) => {
        const nextMarkets = exists
          ? prev.markets.filter((m) => m.id !== sub.id)
          : [
              ...prev.markets,
              {
                id: sub.id,
                region: regionZh,
                countryOrSubmarket: sub.labelZh,
                language: sub.language,
                labelZh: sub.labelZh,
                labelEn: sub.labelEn,
              },
            ];
        return { ...prev, markets: nextMarkets };
      },
      { markStale: ['context', 'insights', 'culturalMapping', 'opportunities', 'validation'] }
    );
  };

  const addCustomMarket = () => {
    const name = customMarketInput.trim();
    if (!name) return;
    const id = `custom_${Date.now()}`;
    updateProject(
      activeProject.id,
      (prev) => ({
        ...prev,
        markets: [
          ...prev.markets,
          {
            id,
            region: '自定义市场',
            countryOrSubmarket: name,
            language: 'Local / Multi',
            labelZh: name,
            labelEn: name,
            isCustom: true,
          },
        ],
      }),
      { markStale: ['context', 'insights', 'culturalMapping', 'opportunities', 'validation'] }
    );
    setCustomMarketInput('');
  };

  const toggleAudienceTag = (tagZh: string) => {
    updateProject(activeProject.id, (prev) => {
      const exists = prev.targetAudiences.tags.includes(tagZh);
      return {
        ...prev,
        targetAudiences: {
          ...prev.targetAudiences,
          tags: exists
            ? prev.targetAudiences.tags.filter((t) => t !== tagZh)
            : [...prev.targetAudiences.tags, tagZh],
        },
      };
    });
  };

  const toggleGoal = (goalZh: string) => {
    updateProject(
      activeProject.id,
      (prev) => {
        const exists = prev.goals.includes(goalZh);
        return {
          ...prev,
          goals: exists ? prev.goals.filter((g) => g !== goalZh) : [...prev.goals, goalZh],
        };
      },
      { markStale: ['context', 'insights', 'opportunities', 'validation'] }
    );
  };

  const togglePlatformForMarket = (marketId: string, platform: string) => {
    if (!marketId) return;
    updateProject(activeProject.id, (prev) => {
      const current = prev.platforms[marketId] || [];
      const exists = current.includes(platform);
      return {
        ...prev,
        platforms: {
          ...prev.platforms,
          [marketId]: exists ? current.filter((p) => p !== platform) : [...current, platform],
        },
      };
    });
  };

  const handleSubjectFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        updateProject(activeProject.id, (prev) => ({
          ...prev,
          subjectIntro: prev.subjectIntro
            ? `${prev.subjectIntro}\n\n[${file.name}]\n${text.slice(0, 4000)}`
            : text.slice(0, 4000),
        }));
        showToast(t(lang, `已导入文档内容：${file.name}`, `Loaded file: ${file.name}`), 'success');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGenerateContext = async () => {
    if (!activeProject.theme.trim() && !activeProject.subjectIntro.trim()) {
      setAiErrorCode(null);
      setAiError(
        t(lang, '请先填写传播主题或传播主体介绍，再生成项目背景。', 'Please fill in Theme or Subject Intro first.')
      );
      return;
    }
    setAiError(null);
    setAiErrorCode(null);
    setLastAiAction('context');

    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需根据您的输入动态生成项目背景分析，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to generate dynamic project context.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingContext(true);

    try {
      const result = await invokeAiModule<Omit<ProjectContext, 'id' | 'projectId' | 'updatedAt'>>(
        'generateProjectContext',
        {
          name: activeProject.name,
          theme: activeProject.theme,
          subjectIntro: activeProject.subjectIntro,
          backgroundNotes: activeProject.backgroundNotes,
          scope: activeProject.scope,
          markets: activeProject.markets,
          targetAudiences: activeProject.targetAudiences,
          platforms: activeProject.platforms,
          goals: activeProject.goals,
          constraints: activeProject.constraints,
        },
        { lang, mode, signal: controller.signal }
      );

      updateProject(activeProject.id, (prev) => ({
        ...prev,
        context: {
          ...result,
          id: `ctx-${Date.now()}`,
          projectId: prev.id,
          isDemo: false,
          updatedAt: new Date().toISOString(),
        },
        staleModules: { ...prev.staleModules, context: false },
      }));
      showToast(t(lang, '已生成结构化项目背景', 'Project context generated'), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingContext(false);
    }
  };

  const handleGenerateResearchPlan = async () => {
    setAiError(null);
    setAiErrorCode(null);
    setLastAiAction('tasks');
    if (mode === 'demo') {
      setAiErrorCode('DEMO_MODE_ACTIVE');
      setAiError(
        t(
          lang,
          '当前处于 Demo 示例查看模式。如需为当前项目动态规划分市场研究任务与检索词，请切换至 Live AI Mode。',
          'Demo Mode is for viewing example projects. Switch to Live AI Mode to generate a custom research plan.'
        )
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingTasks(true);

    try {
      const result = await invokeAiModule<{ tasks: any[] }>(
        'generateResearchPlan',
        {
          name: activeProject.name,
          theme: activeProject.theme,
          markets: activeProject.markets,
          goals: activeProject.goals,
          targetAudiences: activeProject.targetAudiences,
          platforms: activeProject.platforms,
          context: activeProject.context,
        },
        { lang, mode, signal: controller.signal }
      );

      const now = new Date().toISOString();
      const newTasks: ResearchTask[] = (result.tasks || []).map((item, idx) => ({
        id: `task-${Date.now()}-${idx}`,
        projectId: activeProject.id,
        title: item.title,
        marketId: item.marketId || activeProject.markets[0]?.id || 'us',
        purpose: item.purpose,
        goalAlignment: item.goalAlignment,
        questions: Array.isArray(item.questions) ? item.questions : [],
        recommendedSourceTypes: Array.isArray(item.recommendedSourceTypes) ? item.recommendedSourceTypes : [],
        recommendedPlatforms: Array.isArray(item.recommendedPlatforms) ? item.recommendedPlatforms : [],
        searchKeywords: Array.isArray(item.searchKeywords) ? item.searchKeywords : [],
        priority: item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium',
        status: 'recommended',
        order: idx + 1,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      }));

      updateProject(activeProject.id, (prev) => ({
        ...prev,
        researchTasks: newTasks,
        staleModules: { ...prev.staleModules, researchPlan: false },
      }));
      showToast(t(lang, '已生成研究任务清单', 'Research plan generated'), 'success');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setAiError(err.message);
        setAiErrorCode(err?.code || null);
      }
    } finally {
      setLoadingTasks(false);
    }
  };

  const acceptAllTasks = () => {
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      researchTasks: prev.researchTasks.map((task) =>
        task.status === 'recommended' ? { ...task, status: 'accepted', updatedAt: new Date().toISOString() } : task
      ),
    }));
    markStepCompleted(activeProject.id, 'step1');
    showToast(t(lang, '已接受全部研究任务，任务已同步至第二阶段证据库。', 'All tasks accepted and synced to Step 2.'), 'success');
  };

  const moveTask = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= activeProject.researchTasks.length) return;
    updateProject(activeProject.id, (prev) => {
      const list = [...prev.researchTasks];
      const [removed] = list.splice(index, 1);
      list.splice(nextIdx, 0, removed);
      return {
        ...prev,
        researchTasks: list.map((item, i) => ({ ...item, order: i + 1 })),
      };
    });
  };

  const handleAddCustomTask = () => {
    if (!newTaskTitle.trim()) return;
    const now = new Date().toISOString();
    const mktId = newTaskMarketId || activeProject.markets[0]?.id || 'us';
    const task: ResearchTask = {
      id: `task-user-${Date.now()}`,
      projectId: activeProject.id,
      title: newTaskTitle.trim(),
      marketId: mktId,
      purpose: newTaskPurpose.trim() || t(lang, '用户自定义研究任务', 'User-added research task'),
      goalAlignment: activeProject.goals.slice(0, 2).join(' · ') || '—',
      questions: [],
      recommendedSourceTypes: [t(lang, '社媒评论 / 报道', 'Social / Media')],
      recommendedPlatforms: activeProject.platforms[mktId] || [],
      searchKeywords: newTaskKeywords
        .split(/[,，\n]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .map((q) => ({ query: q, zhExplanation: '自定义检索词' })),
      priority: 'medium',
      status: 'accepted',
      order: activeProject.researchTasks.length + 1,
      createdAt: now,
      updatedAt: now,
    };
    updateProject(activeProject.id, (prev) => ({
      ...prev,
      researchTasks: [...prev.researchTasks, task],
    }));
    setNewTaskTitle('');
    setNewTaskPurpose('');
    setNewTaskKeywords('');
    setAddingTaskOpen(false);
  };

  const getMarketLabel = (id: string) => {
    const m = activeProject.markets.find((mk) => mk.id === id);
    if (!m) return id;
    return lang === 'zh' ? m.labelZh : m.labelEn;
  };

  const ctx = activeProject.context;

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t(lang, '01. 项目建立与研究规划 (Project Brief)', '01. Project Brief & Research Planning')}
        subtitle={t(
          lang,
          '明确传播主体、目标市场、受众、平台与约束条件；由 AI 整理结构化背景并生成可传递至第二阶段的研究任务。',
          'Define subject, target markets, audience, platforms, and constraints; generate structured context and actionable research tasks.'
        )}
        actions={
          <button
            type="button"
            onClick={() => {
              markStepCompleted(activeProject.id, 'step1');
              setNavSection('step2');
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, '进入 02 受众洞察', 'Proceed to Step 2')}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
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
          if (lastAiAction === 'tasks') handleGenerateResearchPlan();
          else handleGenerateContext();
        }}
        onDismiss={() => {
          setAiError(null);
          setAiErrorCode(null);
        }}
      />

      {/* Section A–F Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Core Brief */}
        <div className="space-y-6 lg:col-span-7">
          {/* A. Basic Info */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'A. 基础项目信息', 'A. Basic Project Information')}
            </h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '项目名称', 'Project Name')}
                </label>
                <input
                  type="text"
                  value={activeProject.name}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '传播主题', 'Communication Theme')}
                </label>
                <input
                  type="text"
                  value={activeProject.theme}
                  onChange={(e) =>
                    updateProject(
                      activeProject.id,
                      (prev) => ({ ...prev, theme: e.target.value }),
                      { markStale: ['context'] }
                    )
                  }
                  placeholder={t(lang, '例如：深圳 AI 机器人产业及城市科技创新形象', 'e.g., Shenzhen Robotics & City Innovation')}
                  className="mt-1.5 h-9 w-full rounded-md border border-slate-200 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    {t(lang, '传播主体介绍', 'Subject Introduction')}
                  </label>
                  <label className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t(lang, '导入 TXT/MD 简介', 'Upload TXT/MD')}</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv"
                      onChange={handleSubjectFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={4}
                  value={activeProject.subjectIntro}
                  onChange={(e) =>
                    updateProject(
                      activeProject.id,
                      (prev) => ({ ...prev, subjectIntro: e.target.value }),
                      { markStale: ['context', 'culturalMapping'] }
                    )
                  }
                  placeholder={t(
                    lang,
                    '介绍核心产品、文化IP、城市或品牌优势、独特工艺或技术能力...',
                    'Describe the brand, cultural IP, technology, product capabilities, or city identity...'
                  )}
                  className="mt-1.5 w-full rounded-md border border-slate-200 px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '项目背景补充说明（可选）', 'Additional Background Notes (Optional)')}
                </label>
                <textarea
                  rows={2}
                  value={activeProject.backgroundNotes}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({ ...prev, backgroundNotes: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* B. Scope & Target Markets */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'B. 传播范围与目标市场', 'B. Scope & Target Markets')}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  { id: 'domestic', zh: '中国国内传播', en: 'China Domestic' },
                  { id: 'overseas', zh: '海外传播', en: 'Overseas' },
                  { id: 'both', zh: '海内外同步传播', en: 'Domestic + Overseas' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopeChange(opt.id)}
                  className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeProject.scope === opt.id
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {lang === 'zh' ? opt.zh : opt.en}
                </button>
              ))}
            </div>

            <div className="mt-4 text-xs text-slate-500">
              {t(
                lang,
                '已选市场（区域与国家采用层级去重管理）：',
                'Selected markets (hierarchical to prevent region/country double-counting): '
              )}
              <span className="font-medium text-slate-800">
                {activeProject.markets.map((m) => (lang === 'zh' ? m.labelZh : m.labelEn)).join(' · ') || '—'}
              </span>
            </div>

            {/* Market Selector Grid */}
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              {MARKET_CATALOG.filter((reg) => {
                if (activeProject.scope === 'domestic') return reg.regionId === 'china_domestic';
                if (activeProject.scope === 'overseas') return reg.regionId !== 'china_domestic';
                return true;
              }).map((reg) => (
                <div key={reg.regionId} className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="w-28 shrink-0 text-xs font-medium text-slate-500">
                    {lang === 'zh' ? reg.regionZh : reg.regionEn}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {reg.submarkets.map((sub) => {
                      const active = activeProject.markets.some((m) => m.id === sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => toggleSubmarket(reg.regionZh, sub)}
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-indigo-50 font-medium text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span>{lang === 'zh' ? sub.labelZh : sub.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Custom Market */}
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={customMarketInput}
                  onChange={(e) => setCustomMarketInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addCustomMarket()}
                  placeholder={t(lang, '添加自定义国家或语种市场...', 'Add custom country or language market...')}
                  className="h-8 flex-1 rounded-md border border-slate-200 px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomMarket}
                  className="h-8 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  {t(lang, '添加市场', 'Add Market')}
                </button>
              </div>
            </div>
          </section>

          {/* F. Constraints */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'F. 项目限制条件（非必填）', 'F. Project Constraints (Optional)')}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(
                [
                  { key: 'contentFormat', zh: '内容形式', en: 'Content Format' },
                  { key: 'videoDuration', zh: '视频时长', en: 'Duration' },
                  { key: 'budget', zh: '制作预算', en: 'Budget' },
                  { key: 'publishTimeline', zh: '发布时间', en: 'Publish Timeline' },
                  { key: 'availableAssets', zh: '可用素材', en: 'Available Assets' },
                  { key: 'brandTone', zh: '品牌调性', en: 'Brand Tone' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700">
                    {lang === 'zh' ? field.zh : field.en}
                  </label>
                  <input
                    type="text"
                    value={activeProject.constraints[field.key]}
                    onChange={(e) =>
                      updateProject(activeProject.id, (prev) => ({
                        ...prev,
                        constraints: { ...prev.constraints, [field.key]: e.target.value },
                      }))
                    }
                    className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '不可使用的表达或内容禁忌', 'Taboos / Restricted Expressions')}
                </label>
                <input
                  type="text"
                  value={activeProject.constraints.taboosOrRestrictions}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      constraints: { ...prev.constraints, taboosOrRestrictions: e.target.value },
                    }))
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '其他限制说明', 'Other Constraints')}
                </label>
                <input
                  type="text"
                  value={activeProject.constraints.otherConstraints}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      constraints: { ...prev.constraints, otherConstraints: e.target.value },
                    }))
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 Cols: Audience, Platforms, Goals */}
        <div className="space-y-6 lg:col-span-5">
          {/* C. Target Audiences */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'C. 目标受众', 'C. Target Audiences')}
            </h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {PRESET_AUDIENCE_TAGS.map((tag) => {
                const active = activeProject.targetAudiences.tags.includes(tag.zh);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleAudienceTag(tag.zh)}
                    className={`rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'zh' ? tag.zh : tag.en}
                  </button>
                );
              })}
              {activeProject.targetAudiences.tags
                .filter((tg) => !PRESET_AUDIENCE_TAGS.some((p) => p.zh === tg))
                .map((custom) => (
                  <button
                    key={custom}
                    type="button"
                    onClick={() => toggleAudienceTag(custom)}
                    className="inline-flex items-center gap-1 rounded border border-indigo-600 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 cursor-pointer"
                  >
                    <span>{custom}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={customAudienceTag}
                onChange={(e) => setCustomAudienceTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customAudienceTag.trim()) {
                    toggleAudienceTag(customAudienceTag.trim());
                    setCustomAudienceTag('');
                  }
                }}
                placeholder={t(lang, '自定义受众标签...', 'Custom audience tag...')}
                className="h-8 flex-1 rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (customAudienceTag.trim()) {
                    toggleAudienceTag(customAudienceTag.trim());
                    setCustomAudienceTag('');
                  }
                }}
                className="h-8 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, '添加', 'Add')}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '年龄段', 'Age Range')}
                </label>
                <input
                  type="text"
                  value={activeProject.targetAudiences.ageRange}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      targetAudiences: { ...prev.targetAudiences, ageRange: e.target.value },
                    }))
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '语言', 'Languages')}
                </label>
                <input
                  type="text"
                  value={activeProject.targetAudiences.languages}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      targetAudiences: { ...prev.targetAudiences, languages: e.target.value },
                    }))
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-3 space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '兴趣与职业特征', 'Interests & Occupations')}
                </label>
                <input
                  type="text"
                  value={activeProject.targetAudiences.interests}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      targetAudiences: { ...prev.targetAudiences, interests: e.target.value },
                    }))
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, '已有认知假设', 'Existing Perception Hypothesis')}
                </label>
                <textarea
                  rows={2}
                  value={activeProject.targetAudiences.existingPerception}
                  onChange={(e) =>
                    updateProject(activeProject.id, (prev) => ({
                      ...prev,
                      targetAudiences: { ...prev.targetAudiences, existingPerception: e.target.value },
                    }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* D. Communication Platforms per Market */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'D. 分市场传播平台', 'D. Platforms by Target Market')}
            </h2>
            {activeProject.markets.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                {t(lang, '请先在左侧选择目标市场。', 'Select at least one target market first.')}
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
                  {activeProject.markets.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPlatformConfigMarketId(m.id)}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        effectivePlatformMarketId === m.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lang === 'zh' ? m.labelZh : m.labelEn}
                    </button>
                  ))}
                </div>

                <div className="mt-3 space-y-2.5">
                  <div className="text-xs font-medium text-slate-500">
                    {t(lang, '国内常用平台', 'Domestic Platforms')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DOMESTIC_PLATFORMS.map((plat) => {
                      const active = (activeProject.platforms[effectivePlatformMarketId] || []).includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => togglePlatformForMarket(effectivePlatformMarketId, plat)}
                          className={`rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {plat}
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-xs font-medium text-slate-500 pt-1">
                    {t(lang, '海外常用平台', 'Overseas Platforms')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {OVERSEAS_PLATFORMS.map((plat) => {
                      const active = (activeProject.platforms[effectivePlatformMarketId] || []).includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => togglePlatformForMarket(effectivePlatformMarketId, plat)}
                          className={`rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {plat}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={customPlatformInput}
                      onChange={(e) => setCustomPlatformInput(e.target.value)}
                      placeholder={t(lang, '自定义平台名称...', 'Custom platform...')}
                      className="h-8 flex-1 rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customPlatformInput.trim()) {
                          togglePlatformForMarket(effectivePlatformMarketId, customPlatformInput.trim());
                          setCustomPlatformInput('');
                        }
                      }}
                      className="h-8 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {t(lang, '添加', 'Add')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* E. Goals */}
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'E. 核心传播目标', 'E. Communication Goals')}
            </h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {PRESET_GOALS.map((g) => {
                const active = activeProject.goals.includes(g.zh);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleGoal(g.zh)}
                    className={`rounded border px-2.5 py-1 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 font-medium text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'zh' ? g.zh : g.en}
                  </button>
                );
              })}
              {activeProject.goals
                .filter((g) => !PRESET_GOALS.some((p) => p.zh === g))
                .map((custom) => (
                  <button
                    key={custom}
                    type="button"
                    onClick={() => toggleGoal(custom)}
                    className="inline-flex items-center gap-1 rounded border border-indigo-600 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 cursor-pointer"
                  >
                    <span>{custom}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={customGoalInput}
                onChange={(e) => setCustomGoalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customGoalInput.trim()) {
                    toggleGoal(customGoalInput.trim());
                    setCustomGoalInput('');
                  }
                }}
                placeholder={t(lang, '添加其他自定义传播目标...', 'Add custom goal...')}
                className="h-8 flex-1 rounded-md border border-slate-200 px-2.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (customGoalInput.trim()) {
                    toggleGoal(customGoalInput.trim());
                    setCustomGoalInput('');
                  }
                }}
                className="h-8 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, '添加', 'Add')}
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* AI Generated Project Context */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                {t(lang, 'AI 结构化项目背景分析', 'Structured Project Context')}
              </h2>
              <DemoDataTag lang={lang} isDemo={ctx?.isDemo} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {t(
                lang,
                '严格区分「已有资料支持的事实」「初步推断」与「待验证的研究假设」，不将推断包装成事实。',
                'Explicitly separates supported facts, preliminary inferences, and hypotheses requiring verification.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {loadingContext && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t(lang, '取消请求', 'Cancel')}
              </button>
            )}
            <button
              type="button"
              disabled={loadingContext}
              onClick={handleGenerateContext}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {loadingContext ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {ctx
                ? t(lang, '重新生成项目背景', 'Regenerate Context')
                : t(lang, '生成项目背景', 'Generate Project Context')}
            </button>
          </div>
        </div>

        {!ctx ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {t(
              lang,
              '填写上方 Brief 后点击「生成项目背景」，即可自动生成分市场传播环境、认知断层及初步研究挑战。',
              'Complete the Brief above and click "Generate Project Context" to synthesize market contexts and hypotheses.'
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Sub-navigation Tabs */}
            <div className="flex items-center gap-1 border-b border-slate-200">
              {(
                [
                  { id: 'overview', zh: '核心概览与挑战', en: 'Overview & Challenges' },
                  { id: 'markets', zh: '分市场传播环境', en: 'Market Contexts' },
                  { id: 'boundaries', zh: '事实 / 推断 / 假设边界', en: 'Evidence Boundaries' },
                ] as const
              ).map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveContextTab(tb.id)}
                  className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeContextTab === tb.id
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'zh' ? tb.zh : tb.en}
                </button>
              ))}
            </div>

            {activeContextTab === 'overview' && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, '1. 传播主体概述', '1. Subject Overview')}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800">{ctx.subjectOverview}</p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, '2. 项目核心传播任务', '2. Core Communication Task')}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800">{ctx.coreTask}</p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, '跨市场差异总结', 'Cross-Market Summary')}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800">{ctx.crossMarketSummary}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, '7. 初步传播挑战', '7. Preliminary Challenges')}
                    </div>
                    <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-sm text-slate-700">
                      {ctx.preliminaryChallenges.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      {t(lang, '8. 需要进一步核实的关键信息', '8. Key Information to Verify')}
                    </div>
                    <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-sm text-slate-700">
                      {ctx.keyInfoToVerify.map((k, i) => (
                        <li key={i}>{k}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {activeContextTab === 'markets' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {ctx.marketEnvironments.map((env) => (
                  <div key={env.marketId} className="rounded-md border border-slate-200 p-4 space-y-2.5">
                    <div className="text-sm font-semibold text-slate-900">{env.marketLabel}</div>
                    <div>
                      <span className="text-xs font-medium text-slate-500">
                        {t(lang, '3. 传播环境：', 'Environment: ')}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-700">{env.communicationEnvironment}</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-slate-500">
                        {t(lang, '4. 社会文化背景：', 'Sociocultural: ')}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-700">{env.socioculturalBackground}</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-slate-500">
                        {t(lang, '5. 已有认知：', 'Existing Awareness: ')}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-700">{env.existingAwareness}</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-slate-500">
                        {t(lang, '6. 潜在认知差异：', 'Cognitive Gaps: ')}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-700">{env.potentialCognitiveGaps}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeContextTab === 'boundaries' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-md border border-emerald-200 bg-emerald-50/40 p-4">
                  <div className="text-xs font-semibold text-emerald-800">
                    {t(lang, '已有资料支持的事实', 'Supported Facts')}
                  </div>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                    {ctx.knowledgeBoundaries.facts.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-md border border-indigo-200 bg-indigo-50/40 p-4">
                  <div className="text-xs font-semibold text-indigo-800">
                    {t(lang, '基于现有信息的初步推断', 'Preliminary Inferences')}
                  </div>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                    {ctx.knowledgeBoundaries.inferences.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-md border border-amber-200 bg-amber-50/40 p-4">
                  <div className="text-xs font-semibold text-amber-800">
                    {t(lang, '待进一步验证的研究假设', 'Hypotheses to Verify')}
                  </div>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                    {ctx.knowledgeBoundaries.hypotheses.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI Recommended Research Tasks */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t(lang, 'AI 推荐研究任务清单 (Research Plan)', 'Recommended Research Plan')}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {t(
                lang,
                '包含对应目标市场原生检索关键词与中文解释。确认后的任务自动传递至 STEP 2 研究证据库。',
                'Includes local-language search queries with explanations. Accepted tasks sync automatically to Step 2.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAddingTaskOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t(lang, '新增任务', 'Add Task')}
            </button>
            {activeProject.researchTasks.some((tsk) => tsk.status === 'recommended') && (
              <button
                type="button"
                onClick={acceptAllTasks}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t(lang, '接受全部推荐任务', 'Accept All Recommended')}
              </button>
            )}
            {loadingTasks && (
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
              disabled={loadingTasks}
              onClick={handleGenerateResearchPlan}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {loadingTasks ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {activeProject.researchTasks.length > 0
                ? t(lang, '重新生成任务', 'Regenerate Plan')
                : t(lang, '生成研究任务', 'Generate Research Plan')}
            </button>
          </div>
        </div>

        {/* Manual Add Task Drawer */}
        {addingTaskOpen && (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder={t(lang, '研究任务名称...', 'Research task title...')}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs sm:col-span-2"
              />
              <select
                value={newTaskMarketId || activeProject.markets[0]?.id || ''}
                onChange={(e) => setNewTaskMarketId(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs"
              >
                {activeProject.markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {lang === 'zh' ? m.labelZh : m.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newTaskPurpose}
              onChange={(e) => setNewTaskPurpose(e.target.value)}
              placeholder={t(lang, '研究目的与拟回答问题...', 'Purpose & key question...')}
              className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
            />
            <input
              type="text"
              value={newTaskKeywords}
              onChange={(e) => setNewTaskKeywords(e.target.value)}
              placeholder={t(lang, '推荐检索词（逗号分隔）...', 'Search keywords (comma-separated)...')}
              className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingTaskOpen(false)}
                className="rounded px-3 py-1 text-xs text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                {t(lang, '取消', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleAddCustomTask}
                className="rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
              >
                {t(lang, '确认添加', 'Save Task')}
              </button>
            </div>
          </div>
        )}

        {activeProject.researchTasks.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {t(
              lang,
              '点击「生成研究任务」或手动「新增任务」，确认后的任务将自动同步到 STEP 2 研究证据库。',
              'Click "Generate Research Plan" or add manually. Accepted tasks sync to Step 2.'
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {activeProject.researchTasks.map((task, idx) => (
              <div
                key={task.id}
                className="rounded-md border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    {/* Unboxed Metadata */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-tabular font-semibold text-slate-700">#{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-indigo-700">{getMarketLabel(task.marketId)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t(lang, '优先级：', 'Priority: ')}
                        {task.priority === 'high' ? t(lang, '高', 'High') : task.priority === 'low' ? t(lang, '低', 'Low') : t(lang, '中', 'Medium')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          task.status === 'accepted' || task.status === 'completed'
                            ? 'font-medium text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {task.status === 'completed'
                          ? t(lang, '已完成', 'Completed')
                          : task.status === 'accepted'
                          ? t(lang, '已确认（已同步至 Step 2）', 'Accepted (Synced to Step 2)')
                          : task.status === 'in_progress'
                          ? t(lang, '调研中', 'In Progress')
                          : t(lang, '待确认推荐任务', 'Recommended')}
                      </span>
                      {task.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Demo Data</span>
                        </>
                      )}
                    </div>

                    <input
                      type="text"
                      value={task.title}
                      onChange={(e) =>
                        updateProject(activeProject.id, (prev) => ({
                          ...prev,
                          researchTasks: prev.researchTasks.map((tk) =>
                            tk.id === task.id ? { ...tk, title: e.target.value } : tk
                          ),
                        }))
                      }
                      className="mt-1.5 w-full border-0 bg-transparent p-0 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-0"
                    />
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{task.purpose}</p>

                    {task.questions.length > 0 && (
                      <div className="mt-2.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-700">
                          {t(lang, '核心研究问题：', 'Questions: ')}
                        </span>
                        {task.questions.join(' / ')}
                      </div>
                    )}

                    {/* Search Keywords */}
                    {task.searchKeywords.length > 0 && (
                      <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5">
                        <div className="text-xs font-medium text-slate-500">
                          {t(lang, '推荐搜索关键词（目标市场语言 + 中文解释）', 'Search Keywords')}
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                          {task.searchKeywords.map((kw, kIdx) => (
                            <div key={kIdx} className="rounded bg-slate-50 px-2.5 py-1.5 text-xs">
                              <div className="font-mono-tabular font-medium text-slate-900">{kw.query}</div>
                              <div className="text-slate-500">{kw.zhExplanation}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Task Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    {task.status === 'recommended' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateProject(activeProject.id, (prev) => ({
                            ...prev,
                            researchTasks: prev.researchTasks.map((tk) =>
                              tk.id === task.id ? { ...tk, status: 'accepted' } : tk
                            ),
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                        {t(lang, '接受', 'Accept')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => moveTask(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTask(idx, 1)}
                      disabled={idx === activeProject.researchTasks.length - 1}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject(activeProject.id, (prev) => ({
                          ...prev,
                          researchTasks: prev.researchTasks.filter((tk) => tk.id !== task.id),
                        }))
                      }
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
