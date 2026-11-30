import { fetchPublicUrlText } from './_lib/aiEngine.ts';
import { checkRateLimit, extractClientIp } from './_lib/rateLimit.ts';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const ip = extractClientIp(req.headers || {});
  const limit = checkRateLimit(`url:${ip}`, 20, 60_000);
  if (!limit.allowed) {
    res.status(429).json({ error: `Rate limit exceeded. Retry in ${limit.retryAfterSeconds}s.` });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { url } = body;
  if (!url || typeof url !== 'string') {
    res.status(400).json({ error: 'Invalid URL.' });
    return;
  }

  const result = await fetchPublicUrlText(url);
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(200).json({ ok: true, title: result.title, content: result.content });
}
