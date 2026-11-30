import { MODEL_ID, isGeminiConfigured } from './_lib/aiEngine.ts';

export default function handler(_req: any, res: any) {
  res.status(200).json({
    ok: true,
    aiConfigured: isGeminiConfigured(),
    model: MODEL_ID,
  });
}
