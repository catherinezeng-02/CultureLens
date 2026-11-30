import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  MODEL_ID,
  fetchPublicUrlText,
  formatGeminiError,
  isGeminiConfigured,
  runAiModule,
} from './api/_lib/aiEngine.ts';
import { checkRateLimit, extractClientIp } from './api/_lib/rateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      model: MODEL_ID,
    });
  });

  app.post('/api/ai/run', async (req, res) => {
    const ip = extractClientIp(req.headers, req.ip || 'local');
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: `请求过于频繁，请在 ${limit.retryAfterSeconds} 秒后重试。(Rate limit exceeded)`,
      });
      return;
    }

    const { action, payload, lang = 'zh' } = req.body || {};
    if (!action || typeof action !== 'string') {
      res.status(400).json({ error: 'Missing AI action name.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error:
          lang === 'en'
            ? 'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets or your deployment environment.'
            : '服务端尚未配置 GEMINI_API_KEY。请在 Settings > Secrets 或部署环境变量中配置后再试。',
      });
      return;
    }

    const resolvedLang = lang === 'en' ? 'en' : 'zh';
    try {
      const result = await runAiModule(action, payload ?? {}, resolvedLang);
      res.json({ ok: true, result });
    } catch (err: any) {
      const formatted = formatGeminiError(err, resolvedLang);
      console.error('[CultureLens AI Error]', action, formatted.message);
      res.status(formatted.status).json({
        code: formatted.code,
        error: formatted.message,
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
