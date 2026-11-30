import { MODEL_ID, formatGeminiError, isGeminiConfigured, runAiModule } from '../_lib/aiEngine.ts';
import { checkRateLimit, extractClientIp } from '../_lib/rateLimit.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const ip = extractClientIp(req.headers || {});
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    res.status(429).json({
      code: 'RATE_LIMITED',
      error: `Too many requests. Please retry in ${limit.retryAfterSeconds}s.`,
    });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { action, payload, lang = 'zh' } = body;

  if (!action || typeof action !== 'string') {
    res.status(400).json({ error: 'Missing AI action name.' });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({
      code: 'API_KEY_MISSING',
      error:
        lang === 'en'
          ? `Server GEMINI_API_KEY is not configured (${MODEL_ID}). Set GEMINI_API_KEY in your environment variables.`
          : `服务端尚未配置 GEMINI_API_KEY（模型：${MODEL_ID}）。请在部署环境变量或 Secrets 中设置后再试。`,
    });
    return;
  }

  const resolvedLang = lang === 'en' ? 'en' : 'zh';
  try {
    const result = await runAiModule(action, payload ?? {}, resolvedLang);
    res.status(200).json({ ok: true, result });
  } catch (err: any) {
    const formatted = formatGeminiError(err, resolvedLang);
    res.status(formatted.status).json({
      code: formatted.code,
      error: formatted.message,
    });
  }
}
