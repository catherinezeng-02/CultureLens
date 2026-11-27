import { AppMode, Language, Project } from '../types';

export interface AiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  model: string;
}

export async function checkAiHealth(): Promise<AiHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiConfigured: false, model: 'gemini-4-hydrogen' };
    return await res.json();
  } catch {
    return { ok: false, aiConfigured: false, model: 'gemini-4-hydrogen' };
  }
}

export async function fetchUrlContent(url: string): Promise<{ ok: boolean; title?: string; content?: string; error?: string }> {
  try {
    const res = await fetch('/api/fetch-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to fetch URL.' };
    }
    return data;
  } catch {
    return { ok: false, error: 'Network error while fetching URL.' };
  }
}

export async function invokeAiModule<T = any>(
  action: string,
  payload: Record<string, any>,
  options: { lang: Language; mode: AppMode; signal?: AbortSignal }
): Promise<T> {
  if (options.mode === 'demo') {
    throw new Error(
      options.lang === 'zh'
        ? '当前处于 Demo Mode：为避免将固定演示结果伪装为新主题实时分析，请切换至 Live AI Mode 执行动态大模型分析，或使用人工编辑功能。'
        : 'Currently in Demo Mode: To avoid disguising fixed demo data as live analysis, switch to Live AI Mode for dynamic LLM analysis or edit manually.'
    );
  }

  const res = await fetch('/api/ai/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload, lang: options.lang }),
    signal: options.signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error || `AI request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data.result as T;
}

// Transparent, clearly labeled structural scaffold for offline/demo-mode workflow testing
// Never pretends to be real AI research or fabricated evidence.
export function buildDemoTemplateContext(project: Project, lang: Language) {
  const marketEnvs = project.markets.map((m) => ({
    marketId: m.id,
    marketLabel: lang === 'zh' ? m.labelZh : m.labelEn,
    communicationEnvironment:
      lang === 'zh'
        ? `[Demo 模板草稿] 针对「${m.labelZh}」市场（平台：${(project.platforms[m.id] || []).join('、') || '待指定'}），请先导入该市场真实评论或媒体资料后再切换 Live AI 深度生成。`
        : `[Demo Template Draft] For ${m.labelEn} (Platforms: ${(project.platforms[m.id] || []).join(', ') || 'TBD'}), import real sources first or run Live AI Mode.`,
    socioculturalBackground:
      lang === 'zh'
        ? `[待核实假设] 「${project.theme}」在${m.labelZh}受众中的文化理解背景尚待补充一手资料。`
        : `[Hypothesis] Cultural background for "${project.theme}" in ${m.labelEn} requires source verification.`,
    existingAwareness: lang === 'zh' ? '证据不足：待搜集受众既有认知样本。' : 'Insufficient evidence: pending awareness sources.',
    potentialCognitiveGaps: lang === 'zh' ? '待验证：跨文化认知断层需结合受众讨论确认。' : 'To verify: cognitive gaps pending discussion samples.',
  }));

  return {
    id: `ctx-${Date.now()}`,
    projectId: project.id,
    subjectOverview:
      lang === 'zh'
        ? `[Demo 模板整理] 传播主体「${project.name}」聚焦主题：${project.theme}。${project.subjectIntro.slice(0, 120)}`
        : `[Demo Template] Subject "${project.name}" centered on ${project.theme}.`,
    coreTask:
      lang === 'zh'
        ? `围绕目标「${project.goals.join('、') || '待明确'}」建立跨市场可理解表达，目前为模板占位，建议开启 Live AI Mode 生成深度分析。`
        : `Deliver goals (${project.goals.join(', ') || 'TBD'}). Template scaffold only; enable Live AI Mode for full synthesis.`,
    marketEnvironments: marketEnvs,
    crossMarketSummary:
      lang === 'zh'
        ? `当前已选 ${project.markets.length} 个市场，请通过研究任务搜集各市场独立证据后再做对比。`
        : `${project.markets.length} target markets selected. Gather independent per-market evidence via Research Tasks.`,
    knowledgeBoundaries: {
      facts: [
        lang === 'zh' ? `用户设定传播主题：${project.theme}` : `User-defined theme: ${project.theme}`,
        lang === 'zh' ? `选定目标市场：${project.markets.map((m) => m.labelZh).join('、')}` : `Target markets: ${project.markets.map((m) => m.labelEn).join(', ')}`,
      ],
      inferences: [
        lang === 'zh' ? '[模板提示] 尚未接入 Live AI 推演，此处不生成未经依据的文化推断。' : '[Template Notice] Live AI not invoked; no unverified inferences fabricated.',
      ],
      hypotheses: [
        lang === 'zh' ? `需验证目标受众（${project.targetAudiences.tags.join('、') || '普通公众'}）对传播主体的真实第一印象。` : `Verify initial perception among target audience.`,
      ],
    },
    preliminaryChallenges: [
      lang === 'zh' ? '尚缺少一手受众评论与本地案例证据支持。' : 'Lacks primary audience comments and local evidence.',
    ],
    keyInfoToVerify: [
      lang === 'zh' ? '目标受众在当地主要平台上的真实讨论高频词。' : 'Real discussion keywords on local target platforms.',
    ],
    isDemo: true,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDemoTemplateTasks(project: Project, lang: Language) {
  const now = new Date().toISOString();
  return project.markets.map((m, idx) => ({
    id: `task-tpl-${Date.now()}-${idx}`,
    projectId: project.id,
    title:
      lang === 'zh'
        ? `[研究任务模板] ${m.labelZh}受众对「${project.theme}」的已有认知与兴趣点调研`
        : `[Template Task] ${m.labelEn} audience awareness & interest in "${project.theme}"`,
    marketId: m.id,
    purpose:
      lang === 'zh'
        ? `收集${m.labelZh}真实社媒评论或报道，替代主观猜测。`
        : `Collect real social comments or articles in ${m.labelEn}.`,
    goalAlignment: project.goals.slice(0, 2).join(' · ') || (lang === 'zh' ? '传播目标对齐' : 'Goal Alignment'),
    questions: [
      lang === 'zh' ? `${m.labelZh}受众目前如何理解该主题？` : `How do ${m.labelEn} audiences currently perceive this theme?`,
      lang === 'zh' ? '存在哪些误解或文化理解门槛？' : 'What misunderstandings or cultural barriers exist?',
    ],
    recommendedSourceTypes: [lang === 'zh' ? '社交媒体评论' : 'Social comments', lang === 'zh' ? '行业媒体文章' : 'Media articles'],
    recommendedPlatforms: project.platforms[m.id]?.length ? project.platforms[m.id] : ['TikTok', 'YouTube'],
    searchKeywords: [
      {
        query: `${project.theme} ${m.countryOrSubmarket}`,
        zhExplanation: `在 ${m.labelZh}（${m.language}）平台检索受众讨论的起点关键词（建议切换 Live AI 自动翻译为地道本地语）`,
      },
    ],
    priority: idx === 0 ? ('high' as const) : ('medium' as const),
    status: 'recommended' as const,
    order: idx + 1,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  }));
}
