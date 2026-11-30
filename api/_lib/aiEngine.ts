import { GoogleGenAI, Type } from '@google/genai';

export const MODEL_ID = 'gemini-4-hydrogen';
export const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() !== '' && key !== 'MY_GEMINI_API_KEY');
}

export function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getCoreSystemPolicy(lang: 'zh' | 'en'): string {
  const outputLang =
    lang === 'en'
      ? 'English'
      : 'Simplified Chinese (简体中文), keeping native-language search queries or market-specific terms where appropriate';
  return [
    'You are the structured analytical engine inside CultureLens, a professional cross-cultural communication and creative strategy workbench.',
    `Output language: ${outputLang}.`,
    'STRICT EPISTEMIC & EVIDENCE RULES:',
    '1. NEVER fabricate research sources, user comments, URLs, view counts, engagement metrics, or audience statistics.',
    '2. NEVER present unverified cultural inferences as established facts. Explicitly separate supported facts, preliminary inferences, and hypotheses requiring verification.',
    '3. NEVER stereotype an entire country or region as culturally homogeneous; acknowledge subgroup and context differences.',
    '4. NEVER invent arbitrary 0-100 percentage scores or predicted viral success rates.',
    '5. When source evidence is thin or missing, still provide helpful hypotheses or directional guidance, but clearly label evidenceStatus as "hypothesis" or "insufficient" and state limitations.',
    '6. Return strictly valid JSON matching the requested schema.',
  ].join('\n');
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const cleaned = trimmed
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  }
}

export function formatGeminiError(err: any, lang: 'zh' | 'en'): { status: number; code: string; message: string } {
  const rawMsg = String(err?.message || 'AI request failed.');
  let parsedStatus: number | undefined = typeof err?.status === 'number' ? err.status : typeof err?.code === 'number' ? err.code : undefined;
  let parsedMsg = rawMsg;

  if (rawMsg.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(rawMsg);
      if (obj?.error?.code) parsedStatus = Number(obj.error.code);
      if (obj?.error?.message) parsedMsg = String(obj.error.message);
    } catch {
      // keep rawMsg
    }
  }

  const status = parsedStatus && parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500;
  if (status === 403 || rawMsg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message:
        lang === 'en'
          ? 'Gemini API key permission denied. Check GEMINI_API_KEY in server configuration.'
          : 'Gemini API 密钥权限不足或无效，请检查服务端 GEMINI_API_KEY 配置。',
    };
  }
  if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    const quotaHint = parsedMsg && parsedMsg !== rawMsg ? ` (${parsedMsg.slice(0, 140)})` : '';
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message:
        lang === 'en'
          ? `Gemini API quota or rate limit reached (429). Please wait a moment and retry, or check quota/billing in Settings.${quotaHint}`
          : `Gemini API 额度或每分钟请求频率已达上限 (429)，请稍等十几秒后重试，或检查 API 配额。${quotaHint}`,
    };
  }
  if (status === 503 || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
    return {
      status: 503,
      code: 'MODEL_UNAVAILABLE',
      message:
        lang === 'en'
          ? `Model (${MODEL_ID}) is temporarily experiencing high demand (503). Please retry in a few seconds.`
          : `Gemini 模型（${MODEL_ID}）当前处于高峰繁忙状态 (503)，已自动重试仍繁忙，请稍等几秒后点击「重试」。`,
    };
  }
  return { status, code: 'AI_ERROR', message: parsedMsg };
}

async function withTimeoutAndRetry<T>(fn: (modelId: string) => Promise<T>, timeoutMs = 45000): Promise<T> {
  const runOnce = (modelId: string) =>
    Promise.race([
      fn(modelId),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('AI request timed out. Please retry.')), timeoutMs)
      ),
    ]);

  const plan = [
    { model: MODEL_ID, delayBeforeMs: 0 },
    { model: MODEL_ID, delayBeforeMs: 1200 },
    { model: FALLBACK_MODEL_ID, delayBeforeMs: 1800 },
  ];
  let lastErr: any;

  for (let attempt = 0; attempt < plan.length; attempt++) {
    const { model, delayBeforeMs } = plan[attempt];
    if (delayBeforeMs > 0) {
      await new Promise((r) => setTimeout(r, delayBeforeMs));
    }
    try {
      return await runOnce(model);
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || '');
      const status = err?.status || err?.code;
      if (status === 400 || status === 403) {
        throw err;
      }
      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        // Jump straight to fallback model once if currently on primary model
        if (model === MODEL_ID) {
          attempt = plan.length - 2; // next iteration runs FALLBACK_MODEL_ID
          continue;
        }
        throw err;
      }
      const isTransient =
        status === 503 ||
        status === 500 ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('timed out');
      if (!isTransient || attempt === plan.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
}

const VALID_MARKET_IDS = [
  'cn_mainland', 'cn_tier1', 'cn_hk_mo_tw',
  'us', 'ca', 'uk', 'fr', 'de', 'eu_general',
  'sea_general', 'sg', 'my', 'th', 'id',
  'jp', 'kr', 'in', 'ae', 'sa', 'br', 'mx', 'za', 'au',
];

export async function runAiModule(
  action: string,
  payload: Record<string, any>,
  lang: 'zh' | 'en'
): Promise<any> {
  const ai = getAiClient();
  const systemInstruction = getCoreSystemPolicy(lang);

  // 0A. Parse natural-language homepage prompt into structured Project Brief
  if (action === 'parseBriefFromPrompt') {
    const promptText = String(payload.prompt || '').trim();
    const attachmentText = String(payload.attachmentText || '').trim();
    if (!promptText && !attachmentText) {
      throw new Error('Communication prompt is required.');
    }

    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: [
          `Parse the user's cross-cultural communication request into a structured Project Brief.`,
          `Allowed market IDs from catalog: ${VALID_MARKET_IDS.join(', ')}.`,
          `If a mentioned market matches one of those IDs (e.g., 英国/UK -> "uk", 美国/US -> "us", 中国/国内 -> "cn_mainland", 法国 -> "fr", 日本 -> "jp", 东南亚 -> "sea_general"), use that exact ID. If it is a country/region not in the list, set marketId to "custom_<slug>" and fill labelZh/labelEn/language.`,
          `User Request:\n${promptText}`,
          attachmentText ? `Uploaded Supplemental Context:\n${attachmentText.slice(0, 4000)}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Concise project name.' },
              theme: { type: Type.STRING, description: 'Core communication theme.' },
              subjectIntro: { type: Type.STRING, description: 'Structured subject description based on user input.' },
              scope: { type: Type.STRING, description: 'One of: domestic, overseas, both' },
              markets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    region: { type: Type.STRING },
                    countryOrSubmarket: { type: Type.STRING },
                    language: { type: Type.STRING },
                    labelZh: { type: Type.STRING },
                    labelEn: { type: Type.STRING },
                  },
                  required: ['id', 'region', 'countryOrSubmarket', 'language', 'labelZh', 'labelEn'],
                },
              },
              audienceTags: { type: Type.ARRAY, items: { type: Type.STRING } },
              ageRange: { type: Type.STRING },
              audienceLanguages: { type: Type.STRING },
              interests: { type: Type.STRING },
              existingPerception: { type: Type.STRING },
              platformsByMarket: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marketId: { type: Type.STRING },
                    platforms: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['marketId', 'platforms'],
                },
              },
              goals: { type: Type.ARRAY, items: { type: Type.STRING } },
              contentFormat: { type: Type.STRING },
              brandTone: { type: Type.STRING },
            },
            required: [
              'name',
              'theme',
              'subjectIntro',
              'scope',
              'markets',
              'audienceTags',
              'ageRange',
              'audienceLanguages',
              'interests',
              'existingPerception',
              'platformsByMarket',
              'goals',
              'contentFormat',
              'brandTone',
            ],
          },
        },
      });
      return safeJsonParse(response.text, {});
    });
  }

  // 0B. Google Search Grounding for Step 2 Research Library
  if (action === 'searchResearchSources') {
    const theme = String(payload.theme || '');
    const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
    const targetMarkets = Array.isArray(payload.targetMarkets) ? payload.targetMarkets : [];

    return withTimeoutAndRetry(async (modelId) => {
      const searchPrompt = [
        `You are a cross-cultural research assistant executing web research using Google Search for the project "${theme}".`,
        `Target Markets: ${targetMarkets.map((m: any) => `${m.labelEn} (${m.labelZh}, id=${m.id}, lang=${m.language})`).join('; ')}.`,
        `Research Tasks & Queries to investigate:\n${tasks
          .slice(0, 6)
          .map(
            (tk: any, idx: number) =>
              `${idx + 1}. [marketId=${tk.marketId}] ${tk.title} — Purpose: ${tk.purpose}. Suggested queries: ${(tk.searchKeywords || [])
                .map((k: any) => k.query)
                .join(', ')}`
          )
          .join('\n')}`,
        `INSTRUCTIONS:`,
        `- Use Google Search to find real, publicly accessible articles, reports, cultural analyses, news, or public forum discussions relevant to these tasks.`,
        `- Summarize the key findings you directly observed from the search results for each target market, noting publication/platform context, relevance to the project, and sample limitations.`,
        `- NEVER invent URLs, comments, or statistics not present in the search results. If closed social platforms (e.g., TikTok/Douyin/Xiaohongshu private comment threads) are not directly readable via web search, clearly state that limitation so the strategist can import screenshots or comment transcripts manually.`,
        `- Format your text response with clear headings per finding.`,
      ].join('\n\n');

      const searchResponse = await ai.models.generateContent({
        model: modelId,
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const groundedText = searchResponse.text ?? '';
      const rawChunks =
        searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const webChunks = rawChunks
        .map((c: any) => c?.web)
        .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'))
        .slice(0, 12);

      // Structure ONLY verified groundingChunks + groundedText into ResearchSource candidates
      const structuringPrompt = [
        `Convert the following grounded search synthesis and verified source list into structured research source items.`,
        `STRICT RULE: You may ONLY use URLs that appear verbatim in VERIFIED_WEB_SOURCES below. Never invent or alter any URL. Match each source to the closest marketId from [${targetMarkets.map((m: any) => m.id).join(', ')}] and closest taskId from [${tasks.map((tk: any) => tk.id).join(', ')}].`,
        `VERIFIED_WEB_SOURCES:\n${JSON.stringify(webChunks, null, 2)}`,
        `GROUNDED_RESEARCH_NOTES:\n${groundedText.slice(0, 10000)}`,
      ].join('\n\n');

      const structured = await ai.models.generateContent({
        model: modelId,
        contents: structuringPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sources: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    platform: { type: Type.STRING },
                    url: { type: Type.STRING },
                    authorOrOrg: { type: Type.STRING },
                    publishedAt: { type: Type.STRING },
                    marketId: { type: Type.STRING },
                    language: { type: Type.STRING },
                    sourceType: { type: Type.STRING },
                    content: { type: Type.STRING },
                    taskId: { type: Type.STRING },
                    relevanceNote: { type: Type.STRING },
                    limitations: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'platform',
                    'url',
                    'authorOrOrg',
                    'marketId',
                    'language',
                    'sourceType',
                    'content',
                    'relevanceNote',
                    'limitations',
                  ],
                },
              },
              platformAccessNotice: {
                type: Type.STRING,
                description: 'Honest note about which social platforms could not be accessed directly via public search and should be imported manually.',
              },
            },
            required: ['sources', 'platformAccessNotice'],
          },
        },
      });

      const parsed = safeJsonParse<{ sources: any[]; platformAccessNotice: string }>(
        structured.text,
        { sources: [], platformAccessNotice: '' }
      );

      // Enforce URL whitelist against actual groundingChunks so zero fabricated URLs can ever slip through
      const verifiedUriSet = new Set(webChunks.map((w: any) => w.uri));
      const cleanSources = (parsed.sources || [])
        .filter((s) => verifiedUriSet.has(s.url))
        .map((s) => ({
          ...s,
          sourceType: ['web_link', 'news_article', 'social_comments'].includes(s.sourceType)
            ? s.sourceType
            : 'web_link',
        }));

      // If model omitted any verified chunk or returned 0 structured items despite chunks existing, surface raw verified chunks honestly
      if (cleanSources.length === 0 && webChunks.length > 0) {
        return {
          sources: webChunks.map((w: any, i: number) => ({
            title: w.title || `Web Source #${i + 1}`,
            platform: (() => {
              try {
                return new URL(w.uri).hostname;
              } catch {
                return 'Web';
              }
            })(),
            url: w.uri,
            authorOrOrg: 'Google Search Grounding',
            publishedAt: new Date().toISOString().slice(0, 10),
            marketId: targetMarkets[0]?.id || 'us',
            language: targetMarkets[0]?.language || 'Multi',
            sourceType: 'web_link',
            content: groundedText.slice(0, 800) || w.title || w.uri,
            taskId: tasks[0]?.id || '',
            relevanceNote: 'Retrieved via Google Search Grounding',
            limitations: 'Public web snippet; open link to verify full context.',
          })),
          platformAccessNotice:
            parsed.platformAccessNotice ||
            (lang === 'zh'
              ? '封闭式短视频平台（如 TikTok/抖音/小红书评论区）无法直接通过公开网页抓取，如需精细受众评论请手动复制导入。'
              : 'Closed social comment threads (e.g. TikTok/Douyin/Xiaohongshu) cannot be scraped directly; please import specific comments manually.'),
        };
      }

      return {
        sources: cleanSources,
        platformAccessNotice:
          parsed.platformAccessNotice ||
          (lang === 'zh'
            ? '以上链接均来自真实 Google Search Grounding 检索结果；若涉及封闭社媒评论区，请手动复制或上传截图补充。'
            : 'All links above come directly from Google Search Grounding. Import closed social platform comments manually.'),
      };
    }, 55000);
  }

  if (action === 'generateProjectContext') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Analyze this communication project brief and produce structured project context:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectOverview: { type: Type.STRING },
              coreTask: { type: Type.STRING },
              marketEnvironments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marketId: { type: Type.STRING },
                    marketLabel: { type: Type.STRING },
                    communicationEnvironment: { type: Type.STRING },
                    socioculturalBackground: { type: Type.STRING },
                    existingAwareness: { type: Type.STRING },
                    potentialCognitiveGaps: { type: Type.STRING },
                  },
                  required: [
                    'marketId',
                    'marketLabel',
                    'communicationEnvironment',
                    'socioculturalBackground',
                    'existingAwareness',
                    'potentialCognitiveGaps',
                  ],
                },
              },
              crossMarketSummary: { type: Type.STRING },
              knowledgeBoundaries: {
                type: Type.OBJECT,
                properties: {
                  facts: { type: Type.ARRAY, items: { type: Type.STRING } },
                  inferences: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hypotheses: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['facts', 'inferences', 'hypotheses'],
              },
              preliminaryChallenges: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyInfoToVerify: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'subjectOverview',
              'coreTask',
              'marketEnvironments',
              'crossMarketSummary',
              'knowledgeBoundaries',
              'preliminaryChallenges',
              'keyInfoToVerify',
            ],
          },
        },
      });
      return safeJsonParse(response.text, {});
    });
  }

  if (action === 'generateResearchPlan') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Generate an actionable, market-specific Research Plan (4-8 tasks covering all selected target markets) based on this project brief and context. Generate searchKeywords in the target market's local language along with a concise Chinese explanation (zhExplanation):\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    marketId: { type: Type.STRING },
                    purpose: { type: Type.STRING },
                    goalAlignment: { type: Type.STRING },
                    questions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendedSourceTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendedPlatforms: { type: Type.ARRAY, items: { type: Type.STRING } },
                    searchKeywords: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          query: { type: Type.STRING },
                          zhExplanation: { type: Type.STRING },
                        },
                        required: ['query', 'zhExplanation'],
                      },
                    },
                    priority: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'marketId',
                    'purpose',
                    'goalAlignment',
                    'questions',
                    'recommendedSourceTypes',
                    'recommendedPlatforms',
                    'searchKeywords',
                    'priority',
                  ],
                },
              },
            },
            required: ['tasks'],
          },
        },
      });
      return safeJsonParse(response.text, { tasks: [] });
    });
  }

  if (action === 'evaluateResearchSource') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Screen and evaluate this research source objectively for the project. Do NOT automatically exclude sources merely because they contradict user expectations; evaluate sample bias, timeliness, quality, and duplication honestly:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              goalRelevance: { type: Type.STRING },
              audienceMatch: { type: Type.STRING },
              timeliness: { type: Type.STRING },
              sourceQuality: { type: Type.STRING },
              researchValue: { type: Type.STRING },
              sampleBias: { type: Type.STRING },
              duplicationNote: { type: Type.STRING },
            },
            required: [
              'goalRelevance',
              'audienceMatch',
              'timeliness',
              'sourceQuality',
              'researchValue',
              'sampleBias',
              'duplicationNote',
            ],
          },
        },
      });
      return safeJsonParse(response.text, {});
    });
  }

  if (action === 'analyzeAudience') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Synthesize structured Audience Insights across the 6 required categories ("awareness", "gaps", "triggers", "sentiment", "barriers", "consumption") for the target market(s), strictly grounded in the provided included research sources. Cite actual source IDs and verbatim quotes only from the provided sources. If evidence for a category or market is sparse, mark evidenceStatus as "hypothesis" or "insufficient":\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              insights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marketId: { type: Type.STRING },
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    content: { type: Type.STRING },
                    projectImplication: { type: Type.STRING },
                    supportingSourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    sourceQuotes: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          sourceId: { type: Type.STRING },
                          quote: { type: Type.STRING },
                        },
                        required: ['sourceId', 'quote'],
                      },
                    },
                    evidenceStatus: { type: Type.STRING },
                    limitations: { type: Type.STRING },
                    verificationSuggestion: { type: Type.STRING },
                  },
                  required: [
                    'marketId',
                    'category',
                    'title',
                    'content',
                    'projectImplication',
                    'supportingSourceIds',
                    'sourceQuotes',
                    'evidenceStatus',
                    'limitations',
                    'verificationSuggestion',
                  ],
                },
              },
            },
            required: ['insights'],
          },
        },
      });
      return safeJsonParse(response.text, { insights: [] });
    });
  }

  if (action === 'deconstructCulturalElements') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Deconstruct the communication subject into 5-8 distinct content/cultural elements for the specified target market, positioning each qualitatively (low/medium/high) on Audience Familiarity (familiarityPos 10-90) and Content Novelty (noveltyPos 10-90) for the Cultural Opportunity Matrix:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              elements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marketId: { type: Type.STRING },
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    category: { type: Type.STRING },
                    familiarity: { type: Type.STRING },
                    familiarityPos: { type: Type.NUMBER },
                    novelty: { type: Type.STRING },
                    noveltyPos: { type: Type.NUMBER },
                    interestHook: { type: Type.STRING },
                    culturalBarrier: { type: Type.STRING },
                    communicationValue: { type: Type.STRING },
                    supportingSourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    risks: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: [
                    'marketId',
                    'name',
                    'description',
                    'category',
                    'familiarity',
                    'familiarityPos',
                    'novelty',
                    'noveltyPos',
                    'interestHook',
                    'culturalBarrier',
                    'communicationValue',
                    'supportingSourceIds',
                    'risks',
                    'rationale',
                  ],
                },
              },
            },
            required: ['elements'],
          },
        },
      });
      return safeJsonParse(response.text, { elements: [] });
    });
  }

  if (action === 'analyzeTrendMechanism' || action === 'evaluateTrendTransferability') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Deconstruct this trend reference case into its 10-part viral mechanism and evaluate cross-market transferability for each requested target market. Clearly distinguish explanatory hypotheses from verified causal proof, and never invent engagement numbers:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mechanism: {
                type: Type.OBJECT,
                properties: {
                  coreMechanism: { type: Type.STRING },
                  mechanismTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  narrativeStructure: { type: Type.STRING },
                  emotionalTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  languageDependency: { type: Type.STRING },
                  languageDependencyNote: { type: Type.STRING },
                  culturalDependency: { type: Type.STRING },
                  culturalDependencyNote: { type: Type.STRING },
                  visualIndependence: { type: Type.STRING },
                  visualIndependenceNote: { type: Type.STRING },
                  transferableElements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  localizationBarriers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  platformAdaptability: { type: Type.STRING },
                  evidenceAndLimitations: { type: Type.STRING },
                },
                required: [
                  'coreMechanism',
                  'mechanismTags',
                  'narrativeStructure',
                  'emotionalTriggers',
                  'languageDependency',
                  'languageDependencyNote',
                  'culturalDependency',
                  'culturalDependencyNote',
                  'visualIndependence',
                  'visualIndependenceNote',
                  'transferableElements',
                  'localizationBarriers',
                  'platformAdaptability',
                  'evidenceAndLimitations',
                ],
              },
              transferAnalyses: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marketId: { type: Type.STRING },
                    retainDirectly: { type: Type.ARRAY, items: { type: Type.STRING } },
                    localizeElements: { type: Type.ARRAY, items: { type: Type.STRING } },
                    avoidTransferring: { type: Type.ARRAY, items: { type: Type.STRING } },
                    needsVerification: { type: Type.ARRAY, items: { type: Type.STRING } },
                    culturalMisreadings: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'marketId',
                    'retainDirectly',
                    'localizeElements',
                    'avoidTransferring',
                    'needsVerification',
                    'culturalMisreadings',
                  ],
                },
              },
            },
            required: ['mechanism', 'transferAnalyses'],
          },
        },
      });
      return safeJsonParse(response.text, {});
    });
  }

  if (action === 'matchCreativeOpportunities') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Apply the CultureLens methodology: Subject Element × Audience Insight × Transferable Viral Mechanism = Communication Opportunity. Generate 3-5 directional creative opportunities (NOT full scripts) grounded strictly in the provided elements, insights, and trendCases for this specific project. If trendCases array is empty, set missingTrendReference: true and clearly note the gap:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              opportunities: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    marketId: { type: Type.STRING },
                    elementIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    insightIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    trendCaseIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    matchRationale: { type: Type.STRING },
                    expressionDirection: { type: Type.STRING },
                    goalAlignment: { type: Type.STRING },
                    risks: { type: Type.STRING },
                    questionsToVerify: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingTrendReference: { type: Type.BOOLEAN },
                  },
                  required: [
                    'title',
                    'marketId',
                    'elementIds',
                    'insightIds',
                    'trendCaseIds',
                    'matchRationale',
                    'expressionDirection',
                    'goalAlignment',
                    'risks',
                    'questionsToVerify',
                    'missingTrendReference',
                  ],
                },
              },
            },
            required: ['opportunities'],
          },
        },
      });
      return safeJsonParse(response.text, { opportunities: [] });
    });
  }

  if (action === 'assistCreativeDevelopment') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Provide collaborative creative assistance for the user's current creative draft without overwriting their core direction. Answer their specific request, assess goal alignment against the project research, suggest missing research assets from the pool, and offer optional hooks/titles/localized drafts:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              goalAlignmentFeedback: { type: Type.STRING },
              missingElementsNotice: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedAssetTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              alternativeAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedHooksOrTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
              draftRefinement: { type: Type.STRING },
            },
            required: [
              'goalAlignmentFeedback',
              'missingElementsNotice',
              'recommendedAssetTips',
              'alternativeAngles',
              'suggestedHooksOrTitles',
              'draftRefinement',
            ],
          },
        },
      });
      return safeJsonParse(response.text, {});
    });
  }

  if (action === 'validateCreative' || action === 'simulateAudiencePerspective') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Validate the user's Creative Concept against the project's Brief, Audience Insights, Cultural Matrix, TrendBridge Transferability, and Research Evidence across all 9 dimensions ("goal_alignment", "audience_relevance", "cultural_accessibility", "novelty_familiarity", "trend_transferability", "platform_fit", "factual_accuracy", "communication_risks", "production_feasibility"). Use qualitative status values ONLY ("aligned", "needs_optimization", "risk", "insufficient_evidence", "not_applicable"). Also simulate 3-4 Audience Perspectives explicitly framed as AI-simulated perspective tests (NOT real user interviews), and provide a crossMarketSummary:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              dimensions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    labelZh: { type: Type.STRING },
                    labelEn: { type: Type.STRING },
                    status: { type: Type.STRING },
                    analysis: { type: Type.STRING },
                    evidenceBasis: { type: Type.STRING },
                    issues: { type: Type.ARRAY, items: { type: Type.STRING } },
                    optimizationSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    needsVerification: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'key',
                    'labelZh',
                    'labelEn',
                    'status',
                    'analysis',
                    'evidenceBasis',
                    'issues',
                    'optimizationSuggestions',
                    'needsVerification',
                  ],
                },
              },
              audiencePerspectives: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    personaName: { type: Type.STRING },
                    priorKnowledgeLevel: { type: Type.STRING },
                    firstNoticed: { type: Type.STRING },
                    understoodMessage: { type: Type.STRING },
                    likelyMissed: { type: Type.STRING },
                    potentialMisreading: { type: Type.STRING },
                    neededContext: { type: Type.STRING },
                  },
                  required: [
                    'personaName',
                    'priorKnowledgeLevel',
                    'firstNoticed',
                    'understoodMessage',
                    'likelyMissed',
                    'potentialMisreading',
                    'neededContext',
                  ],
                },
              },
              crossMarketSummary: {
                type: Type.OBJECT,
                properties: {
                  globallyConsistent: { type: Type.ARRAY, items: { type: Type.STRING } },
                  needsLocalization: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                      required: ['marketId', 'detail'],
                    },
                  },
                  avoidExpressions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                      required: ['marketId', 'detail'],
                    },
                  },
                  marketBarriers: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                      required: ['marketId', 'detail'],
                    },
                  },
                  evidenceGaps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                      required: ['marketId', 'detail'],
                    },
                  },
                  priorityAdjustments: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'globallyConsistent',
                  'needsLocalization',
                  'avoidExpressions',
                  'marketBarriers',
                  'evidenceGaps',
                  'priorityAdjustments',
                ],
              },
            },
            required: ['dimensions', 'audiencePerspectives', 'crossMarketSummary'],
          },
        },
      });
      return safeJsonParse(response.text, {});
    }, 55000);
  }

  if (action === 'generateFinalReport') {
    return withTimeoutAndRetry(async (modelId) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: `Write a crisp executive synthesis note summarizing this cross-cultural communication project, explicitly distinguishing human creative decisions, AI analytical assistance, real evidence, and unresolved verification questions:\n${JSON.stringify(payload, null, 2)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveNote: { type: Type.STRING },
            },
            required: ['executiveNote'],
          },
        },
      });
      return safeJsonParse(response.text, { executiveNote: '' });
    });
  }

  throw new Error(`Unsupported AI action: ${action}`);
}

export async function fetchPublicUrlText(url: string): Promise<{ ok: boolean; status: number; title?: string; content?: string; error?: string }> {
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { ok: false, status: 400, error: 'Only HTTP/HTTPS URLs are supported.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '::1'
    ) {
      return { ok: false, status: 400, error: 'Private network URLs are not allowed.' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'CultureLens-Research-Fetcher/1.0' },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return {
        ok: false,
        status: 502,
        error: `Target URL returned HTTP ${response.status}. Please paste the article text or transcript manually.`,
      };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/') && !contentType.includes('application/json')) {
      return {
        ok: false,
        status: 422,
        error: 'This URL points to binary/video media that cannot be auto-parsed as text. Please upload a screenshot, subtitle, or description manually.',
      };
    }

    const html = await response.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : parsed.hostname;
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);

    if (stripped.length < 40) {
      return {
        ok: false,
        status: 422,
        error: 'Could not extract readable body text (site may require JavaScript rendering). Please paste the text manually.',
      };
    }

    return { ok: true, status: 200, title, content: stripped };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      error:
        err?.name === 'AbortError'
          ? 'Request timed out. Please paste the text content manually.'
          : 'Unable to fetch this URL directly. Please paste the article, comments, or transcript manually.',
    };
  }
}
