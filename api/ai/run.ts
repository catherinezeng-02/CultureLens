import { formatGeminiError, inferStageFromAction, runAiModule } from '../_lib/aiEngine.js';
import { MODEL_ID, isGeminiConfigured, logAiConfig } from '../_lib/env.js';
import { checkRateLimit, extractClientIp } from '../_lib/rateLimit.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ code: 'METHOD_NOT_ALLOWED', error: 'Method not allowed' });
    return;
  }

  const requestId = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const ip = extractClientIp(req.headers || {});
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    res.status(429).json({
      code: 'AI_QUOTA_EXCEEDED',
      error: `Too many requests. Please retry in ${limit.retryAfterSeconds}s.`,
      requestId,
    });
    return;
  }

  let body: any = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid JSON request body.', requestId });
    return;
  }

  const { action, payload, lang = 'zh' } = body;
  const resolvedLang: 'zh' | 'en' = lang === 'en' ? 'en' : 'zh';

  if (!action || typeof action !== 'string') {
    res.status(400).json({ code: 'INVALID_REQUEST', error: 'Missing AI action name.', requestId });
    return;
  }

  // Stricter rate limit for connection/search diagnostic actions
  if (action === 'testConnection' || action === 'testSearchGrounding') {
    const diagLimit = checkRateLimit(`diag:${ip}`, 8, 60_000);
    if (!diagLimit.allowed) {
      res.setHeader('Retry-After', String(diagLimit.retryAfterSeconds));
      res.status(429).json({
        code: 'AI_QUOTA_EXCEEDED',
        error:
          resolvedLang === 'en'
            ? `Diagnostic test rate limit reached. Retry in ${diagLimit.retryAfterSeconds}s.`
            : `连接诊断测试过于频繁，请在 ${diagLimit.retryAfterSeconds} 秒后重试。`,
        requestId,
      });
      return;
    }
  }

  logAiConfig('ai_run');
  console.info('[AI_REQUEST_RECEIVED]', {
    requestId,
    action,
    stage: inferStageFromAction(action),
    lang: resolvedLang,
    hasPayload: Boolean(payload && typeof payload === 'object'),
  });

  if (!isGeminiConfigured()) {
    console.warn('[AI_UPSTREAM_RESPONSE]', {
      requestId,
      action,
      ok: false,
      status: 503,
      errorCode: 'AI_NOT_CONFIGURED',
    });
    res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      error:
        resolvedLang === 'en'
          ? `Server GEMINI_API_KEY is not configured (${MODEL_ID}). Set GEMINI_API_KEY in your environment variables.`
          : `服务端尚未配置 GEMINI_API_KEY（模型：${MODEL_ID}）。请在部署环境变量或 Secrets 中设置后再试。`,
      requestId,
    });
    return;
  }

  try {
    const result = await runAiModule(action, payload ?? {}, resolvedLang, requestId);
    res.status(200).json({ ok: true, result, requestId });
  } catch (err: any) {
    const formatted = formatGeminiError(err, resolvedLang);
    console.error('[AI_UPSTREAM_RESPONSE]', {
      requestId,
      action,
      ok: false,
      status: formatted.status,
      errorCode: formatted.code,
    });
    res.status(formatted.status).json({
      code: formatted.code,
      error: formatted.message,
      requestId,
    });
  }
}
