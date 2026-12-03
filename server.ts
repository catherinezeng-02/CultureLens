import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import { register } from 'node:module';
import path from 'path';
import { fileURLToPath } from 'url';

// Allow native `node server.ts` (Cloud Run) to resolve `.js` relative ESM imports to `.ts` source files
// while keeping Vercel NodeNext `.js` import specifiers intact inside `/api/`.
register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, nextResolve) {
      try {
        return await nextResolve(specifier, context);
      } catch (err) {
        if (
          err &&
          err.code === 'ERR_MODULE_NOT_FOUND' &&
          specifier.endsWith('.js') &&
          (specifier.startsWith('./') || specifier.startsWith('../'))
        ) {
          return await nextResolve(specifier.slice(0, -3) + '.ts', context);
        }
        throw err;
      }
    }
  `)}`
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const [
    { fetchPublicUrlText, formatGeminiError, inferStageFromAction, runAiModule },
    {
      FALLBACK_MODEL_ID,
      MODEL_ID,
      getRuntimeEnvironment,
      isGeminiConfigured,
      logAiConfig,
      resolveGeminiApiKey,
    },
    { checkRateLimit, extractClientIp },
  ] = await Promise.all([
    import('./api/_lib/aiEngine.js'),
    import('./api/_lib/env.js'),
    import('./api/_lib/rateLimit.js'),
  ]);

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  logAiConfig('server_startup');

  app.get('/api/health', (_req, res) => {
    const startedAt = Date.now();
    const requestId = `hlth-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');

    const { configured, keySource } = resolveGeminiApiKey();
    console.info('[AI_HEALTH_CHECK]', {
      requestId,
      ok: true,
      aiConfigured: configured,
      keySource,
      model: MODEL_ID,
      durationMs: Date.now() - startedAt,
    });

    res.json({
      ok: true,
      status: 'ok',
      aiConfigured: configured,
      keySource,
      model: MODEL_ID,
      fallbackModel: FALLBACK_MODEL_ID,
      environment: getRuntimeEnvironment(),
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/ai/run', async (req, res) => {
    const requestId = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const ip = extractClientIp(req.headers, req.ip || 'local');
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        code: 'AI_QUOTA_EXCEEDED',
        error: `请求过于频繁，请在 ${limit.retryAfterSeconds} 秒后重试。(Rate limit exceeded)`,
        requestId,
      });
      return;
    }

    const { action, payload, lang = 'zh' } = req.body || {};
    const resolvedLang: 'zh' | 'en' = lang === 'en' ? 'en' : 'zh';

    if (!action || typeof action !== 'string') {
      res.status(400).json({ code: 'INVALID_REQUEST', error: 'Missing AI action name.', requestId });
      return;
    }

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
            ? 'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets or your deployment environment.'
            : '服务端尚未配置 GEMINI_API_KEY。请在 Settings > Secrets 或部署环境变量中配置后再试。',
        requestId,
      });
      return;
    }

    try {
      const result = await runAiModule(action, payload ?? {}, resolvedLang, requestId);
      res.json({ ok: true, result, requestId });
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
  });

  app.post('/api/fetch-url', async (req, res) => {
    const ip = extractClientIp(req.headers, req.ip || 'local');
    const limit = checkRateLimit(`url:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      res.status(429).json({ error: `Rate limit exceeded. Retry in ${limit.retryAfterSeconds}s.` });
      return;
    }

    const { url } = req.body || {};
    if (!url || typeof url !== 'string') {
      res.status(400).json({ error: 'Invalid URL.' });
      return;
    }

    const result = await fetchPublicUrlText(url);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, title: result.title, content: result.content });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CultureLens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
