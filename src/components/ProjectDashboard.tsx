import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { MARKET_CATALOG, NAV_ITEMS, t } from '../i18n';
import { CommunicationScope, Market, Project } from '../types';
import { DEMO_PROJECTS } from '../data/demoProjects';
import { invokeAiModule } from '../services/aiService';
import { AiActionErrorBanner, SectionHeader } from './ui/WorkspacePrimitives';

interface ParsedBriefResponse {
  name?: string;
  theme?: string;
  subjectIntro?: string;
  scope?: string;
  markets?: Array<{
    id: string;
    region: string;
    countryOrSubmarket: string;
    language: string;
    labelZh: string;
    labelEn: string;
  }>;
  audienceTags?: string[];
  ageRange?: string;
  audienceLanguages?: string;
  interests?: string;
  existingPerception?: string;
  platformsByMarket?: Array<{
    marketId: string;
    platforms: string[];
  }>;
  goals?: string[];
  contentFormat?: string;
  brandTone?: string;
}

function normalizeMarketFromCatalog(m: {
  id: string;
  region: string;
  countryOrSubmarket: string;
  language: string;
  labelZh: string;
  labelEn: string;
}): Market {
  for (const reg of MARKET_CATALOG) {
    const found = reg.submarkets.find((s) => s.id === m.id);
    if (found) {
      return {
        id: found.id,
        region: reg.regionZh,
        countryOrSubmarket: found.labelZh,
        language: found.language,
        labelZh: found.labelZh,
        labelEn: found.labelEn,
      };
    }
  }
  return {
    id: m.id || `custom_${Date.now()}`,
    region: m.region || '自定义市场',
    countryOrSubmarket: m.countryOrSubmarket || m.labelZh || m.labelEn,
    language: m.language || 'Local / Multi',
    labelZh: m.labelZh || m.countryOrSubmarket || m.id,
    labelEn: m.labelEn || m.countryOrSubmarket || m.id,
    isCustom: !m.id || m.id.startsWith('custom_'),
  };
}

export function ProjectDashboard() {
  const {
    projects,
    activeProjectId,
    lang,
    mode,
    aiHealth,
    setActiveProjectId,
    setNavSection,
    createProject,
    loadDemoProject,
    updateProject,
    duplicateProject,
    deleteProject,
    showToast,
  } = useCultureLens();

  const [promptInput, setPromptInput] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentText, setAttachmentText] = useState('');
  const [startingResearch, setStartingResearch] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseErrorCode, setParseErrorCode] = useState<string | null>(null);
  const [abortCtrl, setAbortCtrl] = useState<AbortController | null>(null);

  const [showExamplesModal, setShowExamplesModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'custom' | 'demo'>('all');

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachmentName(file.name);
    if (file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAttachmentText(reader.result.slice(0, 6000));
          showToast(t(lang, `已附带补充资料：${file.name}`, `Attached: ${file.name}`), 'success');
        }
      };
      reader.readAsText(file);
    } else {
      setAttachmentText(`[Attached file: ${file.name}]`);
      showToast(
        t(lang, `已记录文件名 ${file.name}（文本解析支持 TXT/MD/CSV）`, `Attached ${file.name}`),
        'info'
      );
    }
    e.target.value = '';
  };

  const handleStartResearch = async () => {
    const cleanPrompt = promptInput.trim();
    if (!cleanPrompt && !attachmentText.trim()) {
      setParseErrorCode(null);
      setParseError(
        t(
          lang,
          '请先描述你的传播需求（例如传播主体、目标市场、受众与平台），或上传补充说明文件。',
          'Please describe what you want to communicate or attach a brief file.'
        )
      );
      return;
    }

    setParseError(null);
    setParseErrorCode(null);
    const controller = new AbortController();
    setAbortCtrl(controller);
    setStartingResearch(true);

    try {
      const parsed = await invokeAiModule<ParsedBriefResponse>(
        'parseBriefFromPrompt',
        {
          prompt: cleanPrompt,
          attachmentText,
        },
        { lang, mode: 'live', signal: controller.signal }
      );

      const now = new Date().toISOString();
      const rawMarkets = Array.isArray(parsed.markets) ? parsed.markets : [];
      const markets: Market[] =
        rawMarkets.length > 0
          ? rawMarkets.map(normalizeMarketFromCatalog)
          : [
              {
                id: 'uk',
                region: '欧洲',
                countryOrSubmarket: '英国',
                language: 'English',
                labelZh: '英国',
                labelEn: 'United Kingdom',
              },
            ];

      const platformsMap: Record<string, string[]> = {};
      if (Array.isArray(parsed.platformsByMarket)) {
        for (const item of parsed.platformsByMarket) {
          if (item.marketId && Array.isArray(item.platforms)) {
            platformsMap[item.marketId] = item.platforms;
          }
        }
      }
      markets.forEach((m) => {
        if (!platformsMap[m.id]) {
          platformsMap[m.id] = m.id.startsWith('cn_') ? ['抖音', '小红书'] : ['TikTok', 'Instagram'];
        }
      });

      const validScope: CommunicationScope =
        parsed.scope === 'domestic' || parsed.scope === 'overseas' || parsed.scope === 'both'
          ? parsed.scope
          : markets.some((m) => m.id.startsWith('cn_')) && markets.some((m) => !m.id.startsWith('cn_'))
          ? 'both'
          : markets.every((m) => m.id.startsWith('cn_'))
          ? 'domestic'
          : 'overseas';

      const newProject: Project = {
        id: `proj-${Date.now()}`,
        name:
          parsed.name?.trim() ||
          cleanPrompt.slice(0, 36) ||
          t(lang, '未命名跨文化传播项目', 'Untitled Communication Project'),
        theme: parsed.theme?.trim() || cleanPrompt.slice(0, 80),
        subjectIntro:
          parsed.subjectIntro?.trim() ||
          [cleanPrompt, attachmentText ? `\n[${attachmentName}]\n${attachmentText}` : ''].filter(Boolean).join('\n'),
        backgroundNotes: attachmentName
          ? t(lang, `初始补充资料：${attachmentName}`, `Initial attachment: ${attachmentName}`)
          : '',
        scope: validScope,
        markets,
        targetAudiences: {
          tags:
            Array.isArray(parsed.audienceTags) && parsed.audienceTags.length > 0
              ? parsed.audienceTags
              : ['年轻消费者'],
          ageRange: parsed.ageRange || '',
          languages: parsed.audienceLanguages || markets.map((m) => m.language).join(' / '),
          interests: parsed.interests || '',
          occupations: '',
          existingPerception: parsed.existingPerception || '',
        },
        platforms: platformsMap,
        goals:
          Array.isArray(parsed.goals) && parsed.goals.length > 0
            ? parsed.goals
            : ['提升文化认知'],
        constraints: {
          contentFormat: parsed.contentFormat || '',
          videoDuration: '',
          budget: '',
          availableAssets: attachmentName ? attachmentName : '',
          publishTimeline: '',
          brandTone: parsed.brandTone || '',
          taboosOrRestrictions: '',
          otherConstraints: '',
        },
        currentStep: 'step1',
        completedSteps: [],
        isDemo: false,
        staleModules: {},
        createdAt: now,
        updatedAt: now,
        researchTasks: [],
        researchSources: [],
        audienceInsights: [],
        culturalElements: [],
        trendCases: [],
        opportunities: [],
        assetPool: [],
        creativeConcepts: [],
        validations: [],
      };

      createProject(newProject, 'step1');
      setPromptInput('');
      setAttachmentName('');
      setAttachmentText('');
      showToast(
        t(
          lang,
          'AI 已识别您的传播需求并填入 Project Brief，请确认或微调后生成研究规划。',
          'AI parsed your brief into Step 1. Please review and confirm.'
        ),
        'success'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setParseError(err?.message || 'Failed to parse brief.');
        setParseErrorCode(err?.code || null);
      }
    } finally {
      setStartingResearch(false);
      setAbortCtrl(null);
    }
  };

  const handleCreateBlankProject = () => {
    const now = new Date().toISOString();
    const newProject: Project = {
      id: `proj-${Date.now()}`,
      name: t(lang, '未命名跨文化传播项目', 'Untitled Communication Project'),
      theme: '',
      subjectIntro: '',
      backgroundNotes: '',
      scope: 'overseas',
      markets: [],
      targetAudiences: {
        tags: [],
        ageRange: '',
        languages: '',
        interests: '',
        occupations: '',
        existingPerception: '',
      },
      platforms: {},
      goals: [],
      constraints: {
        contentFormat: '',
        videoDuration: '',
        budget: '',
        availableAssets: '',
        publishTimeline: '',
        brandTone: '',
        taboosOrRestrictions: '',
        otherConstraints: '',
      },
      currentStep: 'step1',
      completedSteps: [],
      isDemo: false,
      staleModules: {},
      createdAt: now,
      updatedAt: now,
      researchTasks: [],
      researchSources: [],
      audienceInsights: [],
      culturalElements: [],
      trendCases: [],
      opportunities: [],
      assetPool: [],
      creativeConcepts: [],
      validations: [],
    };
    createProject(newProject, 'step1');
  };

  const handleOpenProject = (proj: Project, targetStep?: Project['currentStep']) => {
    setActiveProjectId(proj.id);
    setNavSection(targetStep || proj.currentStep || 'step1');
  };

  const filteredProjects = projects.filter((p) => {
    if (filterType === 'demo' && !p.isDemo) return false;
    if (filterType === 'custom' && p.isDemo) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.theme.toLowerCase().includes(q) ||
        p.markets.some(
          (m) => m.labelZh.toLowerCase().includes(q) || m.labelEn.toLowerCase().includes(q)
        )
      );
    }
    return true;
  });

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t(lang, '跨文化传播研究与创意工作台', 'Cross-Cultural Communication Workspace')}
        subtitle={t(
          lang,
          '传播主体元素 × 目标受众洞察 × 可迁移的流行机制 = 潜在传播机会。输入真实传播需求，启动五阶段 AI 研究与创意决策流。',
          'Subject Elements × Audience Insights × Transferable Viral Mechanisms = Communication Opportunities.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowExamplesModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
              {t(lang, '示例项目', 'Example Projects')}
            </button>
            <button
              type="button"
              onClick={handleCreateBlankProject}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t(lang, '手动创建项目', 'Manual Blank Project')}
            </button>
          </div>
        }
      />

      {/* Central Natural-Language Intake Hero */}
      <section className="rounded-xl border border-indigo-200/80 bg-white p-6 md:p-8 shadow-xs">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              {t(lang, '你想向世界传播什么？', 'What do you want to communicate to the world?')}
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {aiHealth.serverState === 'checking'
                ? t(lang, '正在检测服务端状态...', 'Checking server status...')
                : aiHealth.serverState !== 'available'
                ? t(lang, '服务端状态未知（请至 Settings 诊断）', 'Server status unknown (check Settings)')
                : aiHealth.keyState === 'configured'
                ? t(lang, `Live AI 就绪 · ${aiHealth.model}`, `Live AI Ready · ${aiHealth.model}`)
                : t(lang, '未检测到服务端 GEMINI_API_KEY', 'Server GEMINI_API_KEY not configured')}
            </span>
          </div>

          <p className="text-sm text-slate-600">
            {t(
              lang,
              '用自然语言描述传播主题、目标国家/市场、目标受众、发布平台及传播目标，AI 将自动识别字段填入 Project Brief 供您确认与微调。',
              'Describe your subject, target markets, audience, platforms, and goals in natural language. AI will parse them into Step 1 Project Brief for review.'
            )}
          </p>

          <AiActionErrorBanner
            error={parseError}
            errorCode={parseErrorCode}
            lang={lang}
            onRetry={handleStartResearch}
            onDismiss={() => {
              setParseError(null);
              setParseErrorCode(null);
            }}
          />

          <div className="space-y-3">
            <textarea
              rows={4}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={t(
                lang,
                '例如：我希望向英国18—30岁的年轻人介绍中国苏绣，主要通过 TikTok 和 Instagram 短视频进行传播。',
                'e.g., I want to introduce Chinese Suzhou embroidery to UK young adults aged 18–30, mainly through TikTok and Instagram short videos.'
              )}
              className="w-full rounded-lg border border-slate-300 bg-slate-50/40 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />

            {attachmentName && (
              <div className="flex items-center justify-between rounded-md border border-indigo-200 bg-indigo-50/50 px-3 py-1.5 text-xs text-indigo-800">
                <span className="truncate">
                  {t(lang, '已附带补充资料：', 'Attached material: ')}
                  <strong>{attachmentName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentName('');
                    setAttachmentText('');
                  }}
                  className="ml-2 text-indigo-600 hover:text-indigo-900 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-slate-500" />
                  <span>{t(lang, '上传补充资料 (TXT/MD/CSV)', 'Upload Supplemental File')}</span>
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    onChange={handleAttachmentUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleCreateBlankProject}
                  className="rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  {t(lang, '或手动填写空白 Brief', 'Or create blank project manually')}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {startingResearch && abortCtrl && (
                  <button
                    type="button"
                    onClick={() => abortCtrl.abort()}
                    className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {t(lang, '取消', 'Cancel')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={startingResearch}
                  onClick={handleStartResearch}
                  className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {startingResearch ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {startingResearch
                    ? t(lang, '正在识别 Brief 并初始化研究...', 'Parsing Brief...')
                    : t(lang, '开始研究', 'Start Research')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Status Summary Strip */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-5 md:grid-cols-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {t(lang, '默认 AI 运行模式', 'Default Runtime Mode')}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {mode === 'demo'
              ? t(lang, 'Demo 查看模式（当前激活示例项目）', 'Demo View Mode (Example Active)')
              : t(lang, 'Live AI Mode（真实实时分析）', 'Live AI Mode (Default Real AI)')}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {mode === 'demo'
              ? t(
                  lang,
                  '当前正在查看预置示例项目；创建或打开自建项目时将自动使用 Live AI Mode。',
                  'Viewing preset example project. Custom projects always use Live AI Mode.'
                )
              : aiHealth.serverState === 'checking'
              ? t(lang, '正在检测服务端模型与密钥配置状态...', 'Checking server AI & key status...')
              : aiHealth.serverState !== 'available'
              ? t(
                  lang,
                  '当前无法确认服务端状态（接口未正常响应），请前往 Settings 点击「测试 AI 连接」查看详细诊断。',
                  'Unable to verify server AI status right now. Visit Settings to run diagnostics.'
                )
              : aiHealth.keyState === 'configured'
              ? t(
                  lang,
                  `已连接服务端 ${aiHealth.model}，支持 Google Search 联网资料检索与动态分析。`,
                  `Connected to ${aiHealth.model} with Google Search Grounding.`
                )
              : t(
                  lang,
                  '未检测到服务端 GEMINI_API_KEY。请在环境变量配置后运行 Live AI 分析。',
                  'Server GEMINI_API_KEY missing. Configure it in server environment variables.'
                )}
          </p>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">
            {t(lang, '核心传播方法论', 'Core Methodology')}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {t(lang, '主体元素 × 受众洞察 × 机制迁移', 'Subject × Insight × Mechanism')}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {t(
              lang,
              '证据检索与分析由真实 AI 驱动，所有创意选择、文化把关与最终表达由您主导。',
              'Real AI powers research & validation; strategists lead creative choices.'
            )}
          </p>
        </div>

        <div className="flex items-center justify-between md:justify-end md:gap-8">
          <div>
            <div className="text-xs text-slate-500">{t(lang, '当前工作台项目', 'Workspace Projects')}</div>
            <div className="mt-0.5 font-mono-tabular text-2xl font-semibold text-slate-900">
              {projects.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{t(lang, '当前工作进度', 'Active Progress')}</div>
            <div className="mt-0.5 font-mono-tabular text-2xl font-semibold text-slate-900">
              {projects.find((p) => p.id === activeProjectId)?.completedSteps.length ?? 0}/5
            </div>
          </div>
        </div>
      </div>

      {/* Existing Projects Section */}
      {projects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            {t(lang, '当前工作台为空（0 个项目 · 进度 0/5）', 'Blank Workspace (0 projects · 0/5 progress)')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {t(
              lang,
              '请在上方输入框描述您的传播需求点击「开始研究」，或点击右上角「示例项目」主动加载预设演示案例。',
              'Enter your communication brief above to start live research, or open "Example Projects" to inspect presets.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 self-start">
              {(
                [
                  { id: 'all', zh: '全部项目', en: 'All' },
                  { id: 'custom', zh: '我的项目', en: 'My Projects' },
                  { id: 'demo', zh: '示例项目', en: 'Examples' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterType(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filterType === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'zh' ? tab.zh : tab.en}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                lang,
                '搜索项目名称、主题或目标市场...',
                'Search project, theme, or market...'
              )}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none sm:w-72"
            />
          </div>

          {filteredProjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {t(lang, '暂无匹配的项目。', 'No matching projects.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredProjects.map((proj) => {
                const isSelected = proj.id === activeProjectId;
                const currentStageInfo = NAV_ITEMS.find((n) => n.id === proj.currentStep);
                const isEditing = editingId === proj.id;

                return (
                  <div
                    key={proj.id}
                    className={`flex flex-col justify-between rounded-lg border bg-white transition-colors ${
                      isSelected ? 'border-indigo-300' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex flex-col sm:flex-row">
                        <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-t-lg bg-slate-100 sm:h-auto sm:w-44 sm:rounded-tl-lg sm:rounded-tr-none">
                          {proj.coverImage ? (
                            <img
                              src={proj.coverImage}
                              alt={proj.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-50/60 p-4 text-slate-400">
                              <Layers className="h-7 w-7 text-indigo-400" />
                              <span className="mt-2 text-xs font-medium text-slate-500">
                                CultureLens
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span>
                                {proj.isDemo
                                  ? t(lang, '示例项目 · Demo Data', 'Example Project · Demo Data')
                                  : t(lang, 'Live AI 项目', 'Live AI Project')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {proj.completedSteps.length}/5 {t(lang, '已完成', 'Done')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{formatDate(proj.updatedAt)}</span>
                            </div>

                            {isEditing ? (
                              <div className="mt-2 flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                  className="h-8 flex-1 rounded border border-indigo-400 px-2.5 text-sm font-semibold text-slate-900 focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingName.trim()) {
                                      updateProject(proj.id, (prev) => ({
                                        ...prev,
                                        name: editingName.trim(),
                                      }));
                                    }
                                    setEditingId(null);
                                  }}
                                  className="rounded bg-indigo-600 p-1.5 text-white hover:bg-indigo-700 cursor-pointer"
                                  aria-label="Save name"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 cursor-pointer"
                                  aria-label="Cancel rename"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                                {proj.name}
                              </h2>
                            )}

                            <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                              {proj.theme ||
                                t(
                                  lang,
                                  '尚未填写传播主题，点击继续完善项目 Brief。',
                                  'No communication theme yet.'
                                )}
                            </p>
                          </div>

                          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                            <div className="flex items-baseline gap-2">
                              <span className="shrink-0 font-medium text-slate-500">
                                {t(lang, '目标市场：', 'Markets: ')}
                              </span>
                              <span className="truncate">
                                {proj.markets
                                  .map((m) => (lang === 'zh' ? m.labelZh : m.labelEn))
                                  .join(' / ') || '—'}
                              </span>
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className="shrink-0 font-medium text-slate-500">
                                {t(lang, '传播目标：', 'Goals: ')}
                              </span>
                              <span className="truncate">{proj.goals.join(' · ') || '—'}</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                              <span className="shrink-0 font-medium text-slate-500">
                                {t(lang, '当前阶段：', 'Stage: ')}
                              </span>
                              <span className="font-medium text-indigo-700">
                                {currentStageInfo
                                  ? lang === 'zh'
                                    ? currentStageInfo.zh
                                    : currentStageInfo.en
                                  : 'Step 1'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditingName(proj.name);
                          }}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          {t(lang, '重命名', 'Rename')}
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateProject(proj.id)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {t(lang, '复制', 'Duplicate')}
                        </button>
                        {confirmDeleteId === proj.id ? (
                          <div className="flex items-center gap-1 pl-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteProject(proj.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-rose-600 px-2 py-1 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap cursor-pointer"
                            >
                              {t(lang, '确认删除', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                            >
                              {t(lang, '取消', 'Cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t(lang, '删除', 'Delete')}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenProject(proj, 'step1')}
                          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {t(lang, '查看 Brief', 'Brief')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProject(proj)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap cursor-pointer"
                        >
                          {t(lang, '继续工作', 'Continue')}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Example Projects Modal */}
      {showExamplesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {t(lang, '示例项目 (Example Projects)', 'Example Projects (Demo Mode)')}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {t(
                    lang,
                    '以下项目包含预设模拟研究数据，仅用于演示五阶段工作流；实际新项目分析请直接在首页使用 Live AI Mode。',
                    'These presets contain simulated demo data to showcase the 5-stage workflow.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExamplesModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {DEMO_PROJECTS.map((demo) => (
                <div
                  key={demo.id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-medium text-amber-700">
                      {t(lang, 'Demo Data · 预设示例', 'Demo Data · Preset')} ·{' '}
                      <span className="font-mono-tabular">{demo.completedSteps.length}/5</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{demo.name}</div>
                    <p className="text-xs text-slate-600 line-clamp-2">{demo.theme}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadDemoProject(demo.id);
                      setShowExamplesModal(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t(lang, '加载示例', 'Load Example')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
