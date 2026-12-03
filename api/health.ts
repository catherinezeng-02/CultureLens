import {
  FALLBACK_MODEL_ID,
  MODEL_ID,
  getRuntimeEnvironment,
  logAiConfig,
  resolveGeminiApiKey,
} from './_lib/env.js';

export default function handler(_req: any, res: any) {
  const startedAt = Date.now();
  const requestId = `hlth-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');

  logAiConfig('health');
  const { configured, keySource } = resolveGeminiApiKey();

  console.info('[AI_HEALTH_CHECK]', {
    requestId,
    ok: true,
    aiConfigured: configured,
    keySource,
    model: MODEL_ID,
    durationMs: Date.now() - startedAt,
  });

  res.status(200).json({
    ok: true,
    status: 'ok',
    aiConfigured: configured,
    keySource,
    model: MODEL_ID,
    fallbackModel: FALLBACK_MODEL_ID,
    environment: getRuntimeEnvironment(),
    checkedAt: new Date().toISOString(),
  });
}
