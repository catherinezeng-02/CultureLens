import { AppMode, Language } from '../types';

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
  | 'AI_INTERNAL_ERROR'
  | 'DEMO_MODE_ACTIVE'
  | 'INVALID_REQUEST';

export type ServerApiState = 'checking' | 'available' | 'unreachable' | 'error';
export type KeyConfigState = 'checking' | 'configured' | 'missing' | 'unknown';
export type ModelConnectionState = 'untested' | 'testing' | 'connected' | 'failed';
export type SearchGroundingState =
  | 'untested'
  | 'testing'
  | 'available'
  | 'unsupported'
  | 'quota_or_permission'
  | 'error';

export interface AiHealthStatus {
  ok: boolean;
  serverState: ServerApiState;
  keyState: KeyConfigState;
  aiConfigured: boolean;
  keySource?: string;
  model: string;
  fallbackModel?: string;
  environment?: string;
  checkedAt?: string;
  httpStatus?: number;
  errorDetail?: string;
}

export interface AiDiagnosticsState {
  modelState: ModelConnectionState;
  modelUsed?: string;
  modelLatencyMs?: number;
  modelReply?: string;
  modelErrorCode?: AiErrorCode;
  modelErrorDetail?: string;
  searchState: SearchGroundingState;
  searchChunkCount?: number;
  searchSampleTitle?: string;
  searchErrorCode?: AiErrorCode;
  searchErrorDetail?: string;
  lastTestedAt?: string;
}

export interface AiConnectionTestResult {
  connected: boolean;
  reply: string;
  modelUsed: string;
  latencyMs: number;
}

export interface AiSearchGroundingTestResult {
  searchAvailable: boolean;
  status: 'available' | 'unsupported' | 'quota_or_permission' | 'error';
  chunkCount: number;
  sampleTitle?: string;
  modelUsed: string;
  errorCode?: AiErrorCode;
  detail?: string;
}

export class AiClientError extends Error {
  code?: AiErrorCode;
  status?: number;
  requestId?: string;

  constructor(message: string, code?: AiErrorCode, status?: number, requestId?: string) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

export async function checkAiHealth(): Promise<AiHealthStatus> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch('/api/health', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text().catch(() => '');

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = JSON.parse(rawText);
        if (errJson?.error) detail = String(errJson.error);
      } catch {
        if (rawText.trim().startsWith('<')) {
          detail = `HTTP ${res.status} (HTML error response)`;
        }
      }
      return {
        ok: false,
        serverState: 'error',
        keyState: 'unknown',
        aiConfigured: false,
        model: 'gemini-4-hydrogen',
        httpStatus: res.status,
        errorDetail: detail,
        checkedAt: new Date().toISOString(),
      };
    }

    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        serverState: 'error',
        keyState: 'unknown',
        aiConfigured: false,
        model: 'gemini-4-hydrogen',
        httpStatus: res.status,
        errorDetail: contentType.includes('text/html')
          ? 'Received HTML instead of JSON from /api/health'
          : 'Invalid JSON returned from /api/health',
        checkedAt: new Date().toISOString(),
      };
    }

    if (!data || typeof data.aiConfigured !== 'boolean') {
      return {
        ok: false,
        serverState: 'error',
        keyState: 'unknown',
        aiConfigured: false,
        model: 'gemini-4-hydrogen',
        httpStatus: res.status,
        errorDetail: 'Unexpected health payload shape',
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: Boolean(data.ok),
      serverState: 'available',
      keyState: data.aiConfigured ? 'configured' : 'missing',
      aiConfigured: Boolean(data.aiConfigured),
      keySource: typeof data.keySource === 'string' ? data.keySource : undefined,
      model: typeof data.model === 'string' && data.model ? data.model : 'gemini-4-hydrogen',
      fallbackModel: typeof data.fallbackModel === 'string' ? data.fallbackModel : undefined,
      environment: typeof data.environment === 'string' ? data.environment : undefined,
      checkedAt: typeof data.checkedAt === 'string' ? data.checkedAt : new Date().toISOString(),
      httpStatus: res.status,
    };
  } catch (err: any) {
    clearTimeout(timeout);
    return {
      ok: false,
      serverState: 'unreachable',
      keyState: 'unknown',
      aiConfigured: false,
      model: 'gemini-4-hydrogen',
      errorDetail:
        err?.name === 'AbortError'
          ? 'Health check timed out'
          : err?.message || 'Network error while reaching /api/health',
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function fetchUrlContent(
  url: string
): Promise<{ ok: boolean; title?: string; content?: string; error?: string }> {
  try {
    const res = await fetch('/api/fetch-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `Failed to fetch URL (${res.status}).` };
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
    throw new AiClientError(
      options.lang === 'zh'
        ? '当前正在查看 Demo 示例项目模式。如需针对当前输入执行真实 Gemini AI 分析，请切换至 Live AI Mode。'
        : 'Demo Mode is active for viewing example projects. Switch to Live AI Mode to run live Gemini analysis.',
      'DEMO_MODE_ACTIVE',
      400
    );
  }

  let res: Response;
  try {
    res = await fetch('/api/ai/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload, lang: options.lang }),
      signal: options.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    throw new AiClientError(
      options.lang === 'zh'
        ? '无法连接服务端接口（/api/ai/run）。请检查网络或 Vercel Serverless 部署状态。'
        : 'Could not reach server AI endpoint (/api/ai/run). Check network or deployment status.',
      'AI_NETWORK_ERROR',
      0
    );
  }

  const rawText = await res.text().catch(() => '');
  let data: any = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const errMsg =
      data?.error ||
      (rawText.trim().startsWith('<')
        ? options.lang === 'zh'
          ? `服务端接口返回非 JSON 异常响应（HTTP ${res.status}）。请检查 Vercel Function 日志。`
          : `Server returned non-JSON error response (HTTP ${res.status}).`
        : `AI request failed (HTTP ${res.status})`);
    const errCode: AiErrorCode =
      data?.code || (res.status >= 500 ? 'AI_UPSTREAM_ERROR' : 'INVALID_REQUEST');
    throw new AiClientError(errMsg, errCode, res.status, data?.requestId);
  }

  return data.result as T;
}

export async function testAiConnection(lang: Language): Promise<AiConnectionTestResult> {
  return invokeAiModule<AiConnectionTestResult>(
    'testConnection',
    {},
    { lang, mode: 'live' }
  );
}

export async function testAiSearchGrounding(lang: Language): Promise<AiSearchGroundingTestResult> {
  return invokeAiModule<AiSearchGroundingTestResult>(
    'testSearchGrounding',
    {},
    { lang, mode: 'live' }
  );
}
