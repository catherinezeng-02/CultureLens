import { GoogleGenAI, Type } from '@google/genai';
import {
  FALLBACK_MODEL_ID,
  MODEL_ID,
  SECONDARY_FALLBACK_MODEL_ID,
  isGeminiConfigured,
  resolveGeminiApiKey,
  sanitizeDiagnosticText,
} from './env.js';

export { FALLBACK_MODEL_ID, MODEL_ID, SECONDARY_FALLBACK_MODEL_ID, isGeminiConfigured };

export type AiErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_KEY_INVALID'
  | 'AI_PERMISSION_DENIED'
  | 'AI_QUOTA_EXCEEDED'
  | 'AI_MODEL_UNAVAILABLE'
  | 'AI_INITIALIZATION_FAILED'
  | 'AI_SEARCH_UNAVAILABLE'
  | 'AI_NETWORK_ERROR'
  | 'AI_REQUEST_TIMEOUT'
  | 'AI_UPSTREAM_ERROR'
  | 'AI_RESPONSE_PARSE_ERROR'
  | 'AI_INTERNAL_ERROR';

export class AiClientInitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiClientInitError';
  }
}

export class AiSearchGroundingError extends Error {
  searchStatus: 'unsupported' | 'quota_or_permission' | 'error';
  constructor(message: string, searchStatus: 'unsupported' | 'quota_or_permission' | 'error' = 'error') {
    super(message);
    this.name = 'AiSearchGroundingError';
    this.searchStatus = searchStatus;
  }
}

export class AiResponseParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiResponseParseError';
  }
}

export function inferStageFromAction(action: string): string {
  switch (action) {
    case 'parseBriefFromPrompt':
    case 'generateProjectContext':
    case 'generateResearchPlan':
      return 'step1_project_brief';
    case 'searchResearchSources':
    case 'evaluateResearchSource':
    case 'analyzeAudience':
      return 'step2_audience_insights';
    case 'deconstructCulturalElements':
    case 'analyzeTrendMechanism':
    case 'evaluateTrendTransferability':
    case 'matchCreativeOpportunities':
      return 'step3_cultural_trendbridge';
    case 'assistCreativeDevelopment':
      return 'step4_creative_studio';
    case 'validateCreative':
    case 'simulateAudiencePerspective':
      return 'step5_creative_validation';
    case 'generateFinalReport':
      return 'final_report';
    case 'testConnection':
    case 'testSearchGrounding':
      return 'settings_diagnostics';
    default:
      return 'unknown';
  }
}

export function getAiClient(requestId = 'internal'): GoogleGenAI {
  const { apiKey, keySource, configured } = resolveGeminiApiKey();
  if (!configured || !apiKey) {
    console.error('[AI_CLIENT_INIT]', {
      requestId,
      ok: false,
      model: MODEL_ID,
      keySource,
      errorCode: 'AI_NOT_CONFIGURED',
    });
    throw new Error('GEMINI_API_KEY is not configured');
  }

  try {
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    console.info('[AI_CLIENT_INIT]', {
      requestId,
      ok: true,
      model: MODEL_ID,
      keySource,
    });
    return client;
  } catch (err: any) {
    const safeMsg = sanitizeDiagnosticText(err?.message || 'SDK initialization failed');
    console.error('[AI_CLIENT_INIT]', {
      requestId,
      ok: false,
      model: MODEL_ID,
      keySource,
      errorCode: 'AI_INITIALIZATION_FAILED',
      detail: safeMsg,
    });
    throw new AiClientInitError(safeMsg);
  }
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

function safeJsonParse<T>(
  raw: string | undefined,
  _fallback: T,
  action = 'unknown',
  requestId = 'internal'
): T {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    console.error('[AI_RESPONSE_PARSE]', {
      requestId,
      action,
      hasText: false,
      jsonParsed: false,
      validStructure: false,
      errorCode: 'AI_RESPONSE_PARSE_ERROR',
    });
    throw new AiResponseParseError('Model returned an empty response when JSON was expected.');
  }
  try {
    const parsed = JSON.parse(trimmed) as T;
    console.info('[AI_RESPONSE_PARSE]', {
      requestId,
      action,
      hasText: true,
      jsonParsed: true,
      validStructure: parsed !== null && typeof parsed === 'object',
    });
    return parsed;
  } catch {
    const cleaned = trimmed
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    try {
      const parsed = JSON.parse(cleaned) as T;
      console.info('[AI_RESPONSE_PARSE]', {
        requestId,
        action,
        hasText: true,
        jsonParsed: true,
        validStructure: parsed !== null && typeof parsed === 'object',
      });
      return parsed;
    } catch (parseErr: any) {
      console.error('[AI_RESPONSE_PARSE]', {
        requestId,
        action,
        hasText: true,
        jsonParsed: false,
        validStructure: false,
        errorCode: 'AI_RESPONSE_PARSE_ERROR',
        detail: sanitizeDiagnosticText(parseErr?.message || 'JSON parse failed'),
      });
      throw new AiResponseParseError('Model output was not valid JSON.');
    }
  }
}

function extractRawErrorMeta(err: any): { status?: number; statusText?: string; message: string } {
  const rawMsg = sanitizeDiagnosticText(err?.message || 'AI request failed.');
  let parsedStatus: number | undefined =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.code === 'number'
      ? err.code
      : undefined;
  let statusText: string | undefined;
  let parsedMsg = rawMsg;

  if (rawMsg.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(rawMsg);
      if (obj?.error?.code) parsedStatus = Number(obj.error.code);
      if (obj?.error?.status) statusText = String(obj.error.status);
      if (obj?.error?.message) parsedMsg = sanitizeDiagnosticText(obj.error.message);
    } catch {
      // keep rawMsg
    }
  }

  return { status: parsedStatus, statusText, message: parsedMsg };
}

export function formatGeminiError(
  err: any,
  lang: 'zh' | 'en'
): { status: number; code: AiErrorCode; message: string } {
  if (err instanceof AiClientInitError) {
    return {
      status: 500,
      code: 'AI_INITIALIZATION_FAILED',
      message:
        lang === 'en'
          ? `Failed to initialize Gemini SDK: ${err.message}`
          : `Gemini SDK 初始化失败：${err.message}`,
    };
  }

  if (err instanceof AiSearchGroundingError) {
    return {
      status: err.searchStatus === 'quota_or_permission' ? 429 : 502,
      code: 'AI_SEARCH_UNAVAILABLE',
      message: err.message,
    };
  }

  if (err instanceof AiResponseParseError) {
    return {
      status: 502,
      code: 'AI_RESPONSE_PARSE_ERROR',
      message:
        lang === 'en'
          ? 'Gemini returned malformed structured output that could not be parsed as JSON. Please retry.'
          : 'Gemini 返回的结构化 JSON 解析失败，请点击重试。（该问题并非密钥未配置）',
    };
  }

  const { status: rawStatus, statusText, message: parsedMsg } = extractRawErrorMeta(err);
  const combined = `${rawStatus ?? ''} ${statusText ?? ''} ${parsedMsg}`.toLowerCase();

  if (combined.includes('not configured') || combined.includes('missing api key')) {
    return {
      status: 503,
      code: 'AI_NOT_CONFIGURED',
      message:
        lang === 'en'
          ? 'Server GEMINI_API_KEY is not configured.'
          : '服务端尚未检测到有效的 GEMINI_API_KEY。',
    };
  }

  if (
    rawStatus === 401 ||
    combined.includes('api_key_invalid') ||
    combined.includes('api key not valid') ||
    combined.includes('invalid api key') ||
    combined.includes('unauthenticated')
  ) {
    return {
      status: 401,
      code: 'AI_KEY_INVALID',
      message:
        lang === 'en'
          ? 'Gemini API key authentication failed (invalid or revoked key). Verify GEMINI_API_KEY in Google AI Studio and Vercel.'
          : 'Gemini API 密钥认证失败（密钥无效或已失效）。请在 Google AI Studio 与 Vercel 核对 GEMINI_API_KEY。',
    };
  }

  if (
    rawStatus === 403 ||
    combined.includes('permission_denied') ||
    combined.includes('consumer_suspended') ||
    combined.includes('access_token_scope_insufficient')
  ) {
    return {
      status: 403,
      code: 'AI_PERMISSION_DENIED',
      message:
        lang === 'en'
          ? `Gemini API permission denied (403). Verify API enablement and project permissions. (${parsedMsg.slice(0, 140)})`
          : `Gemini API 权限不足 (403)，请检查 Google Cloud 项目权限或 API 启用状态。(${parsedMsg.slice(0, 140)})`,
    };
  }

  if (
    rawStatus === 429 ||
    combined.includes('resource_exhausted') ||
    combined.includes('quota') ||
    combined.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'AI_QUOTA_EXCEEDED',
      message:
        lang === 'en'
          ? `Gemini API quota or rate limit reached (429). Please wait and retry or check quota in Google AI Studio. (${parsedMsg.slice(0, 140)})`
          : `Gemini API 调用额度或每分钟请求频率已达上限 (429)，请稍候重试或检查配额。(${parsedMsg.slice(0, 140)})`,
    };
  }

  const attemptedModel = err?.attemptedModel || MODEL_ID;

  if (
    rawStatus === 404 ||
    combined.includes('not_found') ||
    combined.includes('is not found for api version') ||
    combined.includes('not supported for generatecontent')
  ) {
    return {
      status: 404,
      code: 'AI_MODEL_UNAVAILABLE',
      message:
        lang === 'en'
          ? `Configured Gemini model (${attemptedModel}) is unavailable or unsupported for this project (404). (${parsedMsg.slice(0, 140)})`
          : `当前配置的 Gemini 模型（${attemptedModel}）不可用或项目无权访问 (404)。(${parsedMsg.slice(0, 140)})`,
    };
  }

  if (rawStatus === 503 || combined.includes('unavailable') || combined.includes('high demand')) {
    return {
      status: 503,
      code: 'AI_MODEL_UNAVAILABLE',
      message:
        lang === 'en'
          ? `Gemini model (${attemptedModel}) is temporarily overloaded (503). Please retry in a few seconds.`
          : `Gemini 模型（${attemptedModel}）当前处于高峰繁忙状态 (503)，已自动重试与切换备选模型仍繁忙，请稍候点击「重试」。`,
    };
  }

  if (combined.includes('timed out') || combined.includes('timeout') || err?.name === 'AbortError') {
    return {
      status: 504,
      code: 'AI_REQUEST_TIMEOUT',
      message:
        lang === 'en'
          ? 'Gemini upstream request timed out. Please retry.'
          : 'Gemini 上游请求超时，请点击重试。（服务端密钥已配置）',
    };
  }

  if (
    combined.includes('enotfound') ||
    combined.includes('econnrefused') ||
    combined.includes('econnreset') ||
    combined.includes('fetch failed') ||
    combined.includes('network')
  ) {
    return {
      status: 502,
      code: 'AI_NETWORK_ERROR',
      message:
        lang === 'en'
          ? `Network error connecting to Gemini API: ${parsedMsg.slice(0, 140)}`
          : `连接 Gemini 上游服务时发生网络异常：${parsedMsg.slice(0, 140)}`,
    };
  }

  if (rawStatus && rawStatus >= 500) {
    return {
      status: rawStatus,
      code: 'AI_UPSTREAM_ERROR',
      message:
        lang === 'en'
          ? `Gemini upstream service error (${rawStatus}): ${parsedMsg.slice(0, 160)}`
          : `Gemini 上游服务返回异常 (${rawStatus})：${parsedMsg.slice(0, 160)}`,
    };
  }

  return {
    status: rawStatus && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500,
    code: 'AI_INTERNAL_ERROR',
    message: parsedMsg || 'Internal AI execution error.',
  };
}

async function withTimeoutAndRetry<T>(
  fn: (modelId: string, attempt: number) => Promise<T>,
  options: { action: string; requestId: string; useGoogleSearch?: boolean; timeoutMs?: number }
): Promise<T> {
  const { action, requestId, useGoogleSearch = false, timeoutMs = 45000 } = options;

  const runOnce = (modelId: string, attempt: number) =>
    Promise.race([
      fn(modelId, attempt),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('AI request timed out. Please retry.')), timeoutMs)
      ),
    ]);

  const candidateModels = Array.from(
    new Set([MODEL_ID, FALLBACK_MODEL_ID, SECONDARY_FALLBACK_MODEL_ID].filter(Boolean))
  );
  const plan: Array<{ model: string; delayBeforeMs: number }> = [];
  candidateModels.forEach((model, idx) => {
    if (idx === 0) {
      plan.push({ model, delayBeforeMs: 0 });
      plan.push({ model, delayBeforeMs: 700 });
    } else if (idx === candidateModels.length - 1) {
      plan.push({ model, delayBeforeMs: 400 });
      plan.push({ model, delayBeforeMs: 900 });
    } else {
      plan.push({ model, delayBeforeMs: 400 });
    }
  });

  let lastErr: any;

  for (let attempt = 0; attempt < plan.length; attempt++) {
    const { model, delayBeforeMs } = plan[attempt];
    if (delayBeforeMs > 0) {
      await new Promise((r) => setTimeout(r, delayBeforeMs));
    }

    const startedAt = Date.now();
    console.info('[AI_UPSTREAM_REQUEST]', {
      requestId,
      action,
      model,
      useGoogleSearch,
      attempt: attempt + 1,
    });

    try {
      const res = await runOnce(model, attempt);
      console.info('[AI_UPSTREAM_RESPONSE]', {
        requestId,
        action,
        model,
        ok: true,
        status: 200,
        durationMs: Date.now() - startedAt,
      });
      return res;
    } catch (err: any) {
      lastErr = err;
      if (lastErr && typeof lastErr === 'object') {
        lastErr.attemptedModel = model;
      }
      const meta = extractRawErrorMeta(err);
      const lower = `${meta.status ?? ''} ${meta.statusText ?? ''} ${meta.message}`.toLowerCase();

      console.warn('[AI_UPSTREAM_RESPONSE]', {
        requestId,
        action,
        model,
        ok: false,
        status: meta.status || 500,
        durationMs: Date.now() - startedAt,
        errorCode: meta.statusText || 'UPSTREAM_ERROR',
        detail: meta.message.slice(0, 180),
      });

      const isInvalidKeyOrPerm =
        meta.status === 400 ||
        meta.status === 401 ||
        meta.status === 403 ||
        lower.includes('api_key_invalid') ||
        lower.includes('api key not valid') ||
        lower.includes('permission_denied');
      if (isInvalidKeyOrPerm) {
        throw err;
      }

      const canFallback =
        meta.status === 404 ||
        meta.status === 429 ||
        meta.status === 503 ||
        meta.status === 500 ||
        lower.includes('not_found') ||
        lower.includes('resource_exhausted') ||
        lower.includes('unavailable') ||
        lower.includes('high demand') ||
        lower.includes('timed out');

      if (!canFallback || attempt === plan.length - 1) {
        throw err;
      }

      // On 404/429 for primary model, skip second retry on same model and move straight to next model
      if (
        (meta.status === 404 || meta.status === 429 || lower.includes('not_found') || lower.includes('resource_exhausted')) &&
        plan[attempt + 1]?.model === model
      ) {
        attempt += 1;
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
  lang: 'zh' | 'en',
  requestId = `ai-${Date.now().toString(36)}`
): Promise<any> {
  const ai = getAiClient(requestId);
  const systemInstruction = getCoreSystemPolicy(lang);

  // Diagnostic 1: Minimal basic text generation test (no Search Grounding, no JSON schema)
  if (action === 'testConnection') {
    const startedAt = Date.now();
    let modelUsed = MODEL_ID;
    const response = await withTimeoutAndRetry(
      async (modelId) => {
        modelUsed = modelId;
        return ai.models.generateContent({
          model: modelId,
          contents: 'Reply with exactly: CultureLens AI connection successful.',
        });
      },
      { action, requestId, useGoogleSearch: false, timeoutMs: 25000 }
    );
    const reply = (response.text ?? '').trim();
    console.info('[AI_RESPONSE_PARSE]', {
      requestId,
      action,
      hasText: Boolean(reply),
      jsonParsed: true,
      validStructure: Boolean(reply),
    });
    return {
      connected: true,
      reply: reply || 'CultureLens AI connection successful.',
      modelUsed,
      latencyMs: Date.now() - startedAt,
    };
  }

  // Diagnostic 2: Separate Google Search Grounding capability test
  if (action === 'testSearchGrounding') {
    let modelUsed = MODEL_ID;
    try {
      const response = await withTimeoutAndRetry(
        async (modelId) => {
          modelUsed = modelId;
          return ai.models.generateContent({
            model: modelId,
            contents: 'Find 2 recent public articles on global cross-cultural consumer trends.',
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
        },
        { action, requestId, useGoogleSearch: true, timeoutMs: 30000 }
      );
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const webChunks = rawChunks
        .map((c: any) => c?.web)
        .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'));
      console.info('[AI_SEARCH_GROUNDING]', {
        requestId,
        enabled: true,
        ok: true,
        chunkCount: webChunks.length,
        verifiedSourceCount: webChunks.length,
      });
      return {
        searchAvailable: true,
        status: 'available',
        chunkCount: webChunks.length,
        sampleTitle: webChunks[0]?.title || webChunks[0]?.uri || '',
        modelUsed,
      };
    } catch (err: any) {
      const formatted = formatGeminiError(err, lang);
      const lower = formatted.message.toLowerCase();
      const status: 'unsupported' | 'quota_or_permission' | 'error' =
        formatted.code === 'AI_QUOTA_EXCEEDED' || formatted.code === 'AI_PERMISSION_DENIED'
          ? 'quota_or_permission'
          : lower.includes('not supported') || lower.includes('search') && formatted.status === 400
          ? 'unsupported'
          : 'error';
      console.warn('[AI_SEARCH_GROUNDING]', {
        requestId,
        enabled: true,
        ok: false,
        chunkCount: 0,
        verifiedSourceCount: 0,
        errorCode: formatted.code,
        searchStatus: status,
      });
      return {
        searchAvailable: false,
        status,
        chunkCount: 0,
        modelUsed,
        errorCode: formatted.code,
        detail: formatted.message,
      };
    }
  }

  // 0A. Parse natural-language homepage prompt into structured Project Brief
  if (action === 'parseBriefFromPrompt') {
    const promptText = String(payload.prompt || '').trim();
    const attachmentText = String(payload.attachmentText || '').trim();
    if (!promptText && !attachmentText) {
      throw new Error('Communication prompt is required.');
    }

    return withTimeoutAndRetry(
      async (modelId) => {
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
      return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId }
    );
  }

  // 0B. Google Search Grounding for Step 2 Research Library
  if (action === 'searchResearchSources') {
    const theme = String(payload.theme || '');
    const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
    const targetMarkets = Array.isArray(payload.targetMarkets) ? payload.targetMarkets : [];

    return withTimeoutAndRetry(
      async (modelId) => {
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

        let searchResponse: any;
        try {
          searchResponse = await ai.models.generateContent({
            model: modelId,
            contents: searchPrompt,
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
        } catch (searchErr: any) {
          const formatted = formatGeminiError(searchErr, lang);
          // Propagate invalid key / auth failure directly so it is not masked as search-only
          if (formatted.code === 'AI_KEY_INVALID' || formatted.code === 'AI_NOT_CONFIGURED') {
            throw searchErr;
          }
          const searchStatus: 'unsupported' | 'quota_or_permission' | 'error' =
            formatted.code === 'AI_QUOTA_EXCEEDED' || formatted.code === 'AI_PERMISSION_DENIED'
              ? 'quota_or_permission'
              : formatted.code === 'AI_MODEL_UNAVAILABLE'
              ? 'unsupported'
              : 'error';
          console.warn('[AI_SEARCH_GROUNDING]', {
            requestId,
            enabled: true,
            ok: false,
            chunkCount: 0,
            verifiedSourceCount: 0,
            errorCode: formatted.code,
            searchStatus,
          });
          throw new AiSearchGroundingError(
            lang === 'zh'
              ? `Google Search 实时联网检索暂不可用（${formatted.code}：${formatted.message}）。您仍可通过上方「抓取网页摘要」或手动导入资料，再执行基于用户资料的受众分析。`
              : `Google Search Grounding unavailable (${formatted.code}: ${formatted.message}). You can still import URLs or paste sources manually and run AI analysis.`,
            searchStatus
          );
        }

        const groundedText = searchResponse.text ?? '';
        const rawChunks =
          searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const webChunks = rawChunks
          .map((c: any) => c?.web)
          .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'))
          .slice(0, 12);

        console.info('[AI_SEARCH_GROUNDING]', {
          requestId,
          enabled: true,
          ok: true,
          chunkCount: rawChunks.length,
          verifiedSourceCount: webChunks.length,
        });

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
        { sources: [], platformAccessNotice: '' },
        action,
        requestId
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
      },
      { action, requestId, useGoogleSearch: true, timeoutMs: 55000 }
    );
  }

  if (action === 'generateProjectContext') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'generateResearchPlan') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, { tasks: [] }, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'evaluateResearchSource') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'analyzeAudience') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, { insights: [] }, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'deconstructCulturalElements') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, { elements: [] }, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'analyzeTrendMechanism' || action === 'evaluateTrendTransferability') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'matchCreativeOpportunities') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, { opportunities: [] }, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'assistCreativeDevelopment') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId }
    );
  }

  if (action === 'validateCreative' || action === 'simulateAudiencePerspective') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
        return safeJsonParse(response.text, {}, action, requestId);
      },
      { action, requestId, timeoutMs: 55000 }
    );
  }

  if (action === 'generateFinalReport') {
    return withTimeoutAndRetry(
      async (modelId) => {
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
      return safeJsonParse(response.text, { executiveNote: '' }, action, requestId);
    },
    { action, requestId }
  );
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
    const isPrivateV4 =
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    const isPrivateV6 =
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:') ||
      host.startsWith('[fc') ||
      host.startsWith('[fd') ||
      host.startsWith('[fe80:');
    if (isPrivateV4 || isPrivateV6 || host.endsWith('.local') || host.endsWith('.internal')) {
      return { ok: false, status: 400, error: 'Private or internal network URLs are not allowed.' };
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
