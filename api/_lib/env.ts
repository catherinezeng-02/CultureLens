export const MODEL_ID = (process.env.GEMINI_MODEL || '').trim() || 'gemini-4-hydrogen';
export const FALLBACK_MODEL_ID = (process.env.GEMINI_FALLBACK_MODEL || '').trim() || 'gemini-3.1-flash-lite';
export const SECONDARY_FALLBACK_MODEL_ID = 'gemini-3.5-flash-lite';

export type KeySource = 'GEMINI_API_KEY' | 'GOOGLE_API_KEY' | 'none';

export interface GeminiKeyResolution {
  apiKey: string;
  keySource: KeySource;
  configured: boolean;
}

const PLACEHOLDER_KEYS = new Set(['MY_GEMINI_API_KEY', 'YOUR_GEMINI_API_KEY', 'REPLACE_ME']);

/**
 * Resolves the server-side Gemini API key strictly at runtime.
 * Priority:
 *  1. process.env.GEMINI_API_KEY (official CultureLens / Vercel variable)
 *  2. process.env.GOOGLE_API_KEY (compatibility fallback)
 * Does NOT enforce legacy "AIza" prefix or 39-character length checks,
 * so both new "AQ." authorization keys and traditional keys are accepted.
 */
export function resolveGeminiApiKey(): GeminiKeyResolution {
  const primary = (process.env.GEMINI_API_KEY || '').trim();
  if (primary && !PLACEHOLDER_KEYS.has(primary)) {
    return { apiKey: primary, keySource: 'GEMINI_API_KEY', configured: true };
  }

  const secondary = (process.env.GOOGLE_API_KEY || '').trim();
  if (secondary && !PLACEHOLDER_KEYS.has(secondary)) {
    return { apiKey: secondary, keySource: 'GOOGLE_API_KEY', configured: true };
  }

  return { apiKey: '', keySource: 'none', configured: false };
}

export function getGeminiApiKey(): string {
  return resolveGeminiApiKey().apiKey;
}

export function isGeminiConfigured(): boolean {
  return resolveGeminiApiKey().configured;
}

export function getRuntimeEnvironment(): string {
  return process.env.VERCEL_ENV || process.env.NODE_ENV || 'development';
}

export function logAiConfig(scope: string): void {
  const { configured, keySource } = resolveGeminiApiKey();
  console.info('[AI_CONFIG]', {
    scope,
    hasGeminiApiKey: configured,
    keySource,
    model: MODEL_ID,
    fallbackModel: FALLBACK_MODEL_ID,
    secondaryFallbackModel: SECONDARY_FALLBACK_MODEL_ID,
    environment: getRuntimeEnvironment(),
    nodeVersion: process.version,
  });
}

export function sanitizeDiagnosticText(input: unknown): string {
  const str = String(input ?? '');
  return str
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key["'\s:=]+)[^\s"',}]+/gi, '$1[REDACTED]')
    .slice(0, 500);
}
