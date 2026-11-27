import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Edit3,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useCultureLens } from '../store/useCultureLensStore';
import { t, NAV_ITEMS } from '../i18n';
import { Project } from '../types';
import { SectionHeader } from './ui/WorkspacePrimitives';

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
    updateProject,
    duplicateProject,
    deleteProject,
  } = useCultureLens();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'demo' | 'custom'>('all');

  const handleCreateBlankProject = () => {
    const now = new Date().toISOString();
    const newProject: Project = {
      id: `proj-${Date.now()}`,
      name: t(lang, '未命名跨文化传播项目', 'Untitled Communication Project'),
      theme: '',
      subjectIntro: '',
      backgroundNotes: '',
      scope: 'overseas',
      markets: [
        {
          id: 'us',
          region: '北美',
          countryOrSubmarket: '美国',
          language: 'English',
          labelZh: '美国',
          labelEn: 'United States',
        },
      ],
      targetAudiences: {
        tags: ['普通公众', '年轻消费者'],
        ageRange: '18–35',
        languages: 'English',
        interests: '',
        occupations: '',
        existingPerception: '',
      },
      platforms: {
        us: ['TikTok', 'Instagram'],
      },
      goals: ['提升品牌知名度'],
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
    createProject(newProject);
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
        p.markets.some((m) => m.labelZh.toLowerCase().includes(q) || m.labelEn.toLowerCase().includes(q))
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
          '传播主体元素 × 目标受众洞察 × 可迁移的流行机制 = 潜在传播机会。从项目规划到方案验证的连续决策流。',
          'Subject Elements × Audience Insights × Transferable Viral Mechanisms = Communication Opportunities.'
        )}
        actions={
          <button
            type="button"
            onClick={handleCreateBlankProject}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {t(lang, '新建传播项目', 'New Project')}
          </button>
        }
      />

      {/* Mode & Methodology Summary Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-5 md:grid-cols-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {t(lang, '当前工作模式', 'Current Mode')}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {mode === 'demo'
              ? t(lang, 'Demo Mode（演示数据与本地编辑）', 'Demo Mode (Preset Data & Local Editing)')
              : t(lang, 'Live AI Mode（实时大模型分析）', 'Live AI Mode (Dynamic Server LLM)')}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {mode === 'demo'
              ? t(
                  lang,
                  '预置深圳 AI 机器人五阶段完整案例，所有模拟资料均明确标注。',
                  'Includes complete 5-stage Shenzhen Robotics demo; simulated data clearly tagged.'
                )
              : aiHealth.aiConfigured
              ? t(lang, `已连接服务端模型 ${aiHealth.model}`, `Connected to server model ${aiHealth.model}`)
              : t(
                  lang,
                  '未检测到服务端 GEMINI_API_KEY，请在 Secrets 面板配置或切换 Demo Mode。',
                  'Server GEMINI_API_KEY not configured. Set it in Secrets or switch to Demo Mode.'
                )}
          </p>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500">
            {t(lang, '核心传播公式', 'Core Methodology')}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {t(lang, '主体解构 × 受众证据 × 机制迁移', 'Subject × Evidence × Mechanism')}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {t(
              lang,
              'AI 负责资料整理与结构化匹配，最终创意决策与文化把关由策划者主导。',
              'AI structures evidence and surfaces opportunities; strategists lead final creative judgment.'
            )}
          </p>
        </div>

        <div className="flex items-center justify-between md:justify-end md:gap-8">
          <div>
            <div className="text-xs text-slate-500">{t(lang, '工作台项目', 'Projects')}</div>
            <div className="mt-0.5 font-mono-tabular text-2xl font-semibold text-slate-900">
              {projects.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{t(lang, '证据溯源阶段', 'Workflow Stages')}</div>
            <div className="mt-0.5 font-mono-tabular text-2xl font-semibold text-slate-900">
              5
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 self-start">
          {(
            [
              { id: 'all', zh: '全部项目', en: 'All' },
              { id: 'demo', zh: '演示项目', en: 'Demo' },
              { id: 'custom', zh: '自建项目', en: 'Custom' },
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
          placeholder={t(lang, '搜索项目名称、主题或目标市场...', 'Search project, theme, or market...')}
          className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none sm:w-72"
        />
      </div>

      {/* Project Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm text-slate-600">
            {t(lang, '暂无匹配的项目。', 'No projects match your current filter.')}
          </p>
          <button
            type="button"
            onClick={handleCreateBlankProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t(lang, '创建新项目', 'Create New Project')}
          </button>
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
                  {/* Cover Thumbnail + Header */}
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
                          <span className="mt-2 text-xs font-medium text-slate-500">CultureLens</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        {/* Quiet Unboxed Metadata */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{proj.isDemo ? 'Demo Project · 模拟演示数据' : t(lang, '自定义项目', 'Custom Project')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {proj.completedSteps.length}/5 {t(lang, '已完成', 'Done')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{formatDate(proj.updatedAt)}</span>
                        </div>

                        {/* Title / Inline Rename */}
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
                          {proj.theme || t(lang, '尚未填写传播主题，点击继续完善项目 Brief。', 'No communication theme yet.')}
                        </p>
                      </div>

                      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                        <div className="flex items-baseline gap-2">
                          <span className="shrink-0 font-medium text-slate-500">
                            {t(lang, '目标市场：', 'Markets: ')}
                          </span>
                          <span className="truncate">
                            {proj.markets.map((m) => (lang === 'zh' ? m.labelZh : m.labelEn)).join(' / ') || '—'}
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
                            {currentStageInfo ? (lang === 'zh' ? currentStageInfo.zh : currentStageInfo.en) : 'Step 1'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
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
  );
}
