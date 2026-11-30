import { AppMode, Language } from '../types';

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

export async function fetchUrlContent(
  url: string
): Promise<{ ok: boolean; title?: string; content?: string; error?: string }> {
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
        ? '当前正在查看 Demo 示例项目模式。如需针对当前输入执行真实 Gemini AI 分析，请切换至 Live AI Mode。'
        : 'Demo Mode is active for viewing example projects. Switch to Live AI Mode to run live Gemini analysis.'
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
