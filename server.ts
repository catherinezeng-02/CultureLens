import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-4-hydrogen';

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() !== '' && key !== 'MY_GEMINI_API_KEY');
}

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getCoreSystemPolicy(lang: 'zh' | 'en'): string {
  const outputLang = lang === 'en' ? 'English' : 'Simplified Chinese (简体中文), keeping native-language search queries or market-specific terms where appropriate';
  return [
    'You are the structured analytical engine inside CultureLens, a professional cross-cultural communication and creative strategy workbench.',
    `Output language: ${outputLang}.`,
    'STRICT EPISTEMIC & EVIDENCE RULES:',
    '1. NEVER fabricate research sources, user comments, URLs, view counts, engagement metrics, or audience statistics.',
    '2. NEVER present unverified cultural inferences as established facts. Explicitly separate supported facts, preliminary inferences, and hypotheses requiring verification.',
    '3. NEVER stereotype an entire country or region as culturally homogeneous; acknowledge subgroup and context differences.',
    '4. NEVER invent arbitrary 0-100 percentage scores or predicted viral success rates.',
    '5. When source evidence is thin or missing, still provide helpful hypotheses or directional guidance, but clearly label evidenceStatus as "hypothesis" or "insufficient" and state limitations.',
    '6. Return strictly valid JSON matching the requested schema.',
  ].join('\n');
}

async function runAiModule(action: string, payload: Record<string, any>, lang: 'zh' | 'en') {
  const ai = getAiClient();
  const systemInstruction = getCoreSystemPolicy(lang);

  if (action === 'generateProjectContext') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Analyze this communication project brief and produce structured project context:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subjectOverview: { type: Type.STRING },
            coreTask: { type: Type.STRING },
            marketEnvironments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  marketId: { type: Type.STRING },
                  marketLabel: { type: Type.STRING },
                  communicationEnvironment: { type: Type.STRING },
                  socioculturalBackground: { type: Type.STRING },
                  existingAwareness: { type: Type.STRING },
                  potentialCognitiveGaps: { type: Type.STRING },
                },
                required: ['marketId', 'marketLabel', 'communicationEnvironment', 'socioculturalBackground', 'existingAwareness', 'potentialCognitiveGaps'],
              },
            },
            crossMarketSummary: { type: Type.STRING },
            knowledgeBoundaries: {
              type: Type.OBJECT,
              properties: {
                facts: { type: Type.ARRAY, items: { type: Type.STRING } },
                inferences: { type: Type.ARRAY, items: { type: Type.STRING } },
                hypotheses: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['facts', 'inferences', 'hypotheses'],
            },
            preliminaryChallenges: { type: Type.ARRAY, items: { type: Type.STRING } },
            keyInfoToVerify: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['subjectOverview', 'coreTask', 'marketEnvironments', 'crossMarketSummary', 'knowledgeBoundaries', 'preliminaryChallenges', 'keyInfoToVerify'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  if (action === 'generateResearchPlan') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Generate an actionable, market-specific Research Plan (4-8 tasks covering all selected target markets) based on this project brief and context. Generate searchKeywords in the target market's local language along with a concise Chinese explanation (zhExplanation):\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  marketId: { type: Type.STRING },
                  purpose: { type: Type.STRING },
                  goalAlignment: { type: Type.STRING },
                  questions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendedSourceTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendedPlatforms: { type: Type.ARRAY, items: { type: Type.STRING } },
                  searchKeywords: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        query: { type: Type.STRING },
                        zhExplanation: { type: Type.STRING },
                      },
                      required: ['query', 'zhExplanation'],
                    },
                  },
                  priority: { type: Type.STRING },
                },
                required: ['title', 'marketId', 'purpose', 'goalAlignment', 'questions', 'recommendedSourceTypes', 'recommendedPlatforms', 'searchKeywords', 'priority'],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });
    return JSON.parse((response.text ?? '{"tasks":[]}').trim());
  }

  if (action === 'evaluateResearchSource') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Screen and evaluate this research source objectively for the project. Do NOT automatically exclude sources merely because they contradict user expectations; evaluate sample bias, timeliness, quality, and duplication honestly:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            goalRelevance: { type: Type.STRING },
            audienceMatch: { type: Type.STRING },
            timeliness: { type: Type.STRING },
            sourceQuality: { type: Type.STRING },
            researchValue: { type: Type.STRING },
            sampleBias: { type: Type.STRING },
            duplicationNote: { type: Type.STRING },
          },
          required: ['goalRelevance', 'audienceMatch', 'timeliness', 'sourceQuality', 'researchValue', 'sampleBias', 'duplicationNote'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  if (action === 'analyzeAudience') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Synthesize structured Audience Insights across the 6 required categories ("awareness", "gaps", "triggers", "sentiment", "barriers", "consumption") for the target market(s), strictly grounded in the provided included research sources. Cite actual source IDs and verbatim quotes only from the provided sources. If evidence for a category or market is sparse, mark evidenceStatus as "hypothesis" or "insufficient":\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            insights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  marketId: { type: Type.STRING },
                  category: { type: Type.STRING },
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                  projectImplication: { type: Type.STRING },
                  supportingSourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sourceQuotes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        sourceId: { type: Type.STRING },
                        quote: { type: Type.STRING },
                      },
                      required: ['sourceId', 'quote'],
                    },
                  },
                  evidenceStatus: { type: Type.STRING },
                  limitations: { type: Type.STRING },
                  verificationSuggestion: { type: Type.STRING },
                },
                required: ['marketId', 'category', 'title', 'content', 'projectImplication', 'supportingSourceIds', 'sourceQuotes', 'evidenceStatus', 'limitations', 'verificationSuggestion'],
              },
            },
          },
          required: ['insights'],
        },
      },
    });
    return JSON.parse((response.text ?? '{"insights":[]}').trim());
  }

  if (action === 'deconstructCulturalElements') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Deconstruct the communication subject into 5-8 distinct content/cultural elements for the specified target market, positioning each qualitatively (low/medium/high) on Audience Familiarity (familiarityPos 10-90) and Content Novelty (noveltyPos 10-90) for the Cultural Opportunity Matrix:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            elements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  marketId: { type: Type.STRING },
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  category: { type: Type.STRING },
                  familiarity: { type: Type.STRING },
                  familiarityPos: { type: Type.NUMBER },
                  novelty: { type: Type.STRING },
                  noveltyPos: { type: Type.NUMBER },
                  interestHook: { type: Type.STRING },
                  culturalBarrier: { type: Type.STRING },
                  communicationValue: { type: Type.STRING },
                  supportingSourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  risks: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['marketId', 'name', 'description', 'category', 'familiarity', 'familiarityPos', 'novelty', 'noveltyPos', 'interestHook', 'culturalBarrier', 'communicationValue', 'supportingSourceIds', 'risks', 'rationale'],
              },
            },
          },
          required: ['elements'],
        },
      },
    });
    return JSON.parse((response.text ?? '{"elements":[]}').trim());
  }

  if (action === 'analyzeTrendMechanism' || action === 'evaluateTrendTransferability') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Deconstruct this trend reference case into its 10-part viral mechanism and evaluate cross-market transferability for each requested target market. Clearly distinguish explanatory hypotheses from verified causal proof, and never invent engagement numbers:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mechanism: {
              type: Type.OBJECT,
              properties: {
                coreMechanism: { type: Type.STRING },
                mechanismTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                narrativeStructure: { type: Type.STRING },
                emotionalTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
                languageDependency: { type: Type.STRING },
                languageDependencyNote: { type: Type.STRING },
                culturalDependency: { type: Type.STRING },
                culturalDependencyNote: { type: Type.STRING },
                visualIndependence: { type: Type.STRING },
                visualIndependenceNote: { type: Type.STRING },
                transferableElements: { type: Type.ARRAY, items: { type: Type.STRING } },
                localizationBarriers: { type: Type.ARRAY, items: { type: Type.STRING } },
                platformAdaptability: { type: Type.STRING },
                evidenceAndLimitations: { type: Type.STRING },
              },
              required: ['coreMechanism', 'mechanismTags', 'narrativeStructure', 'emotionalTriggers', 'languageDependency', 'languageDependencyNote', 'culturalDependency', 'culturalDependencyNote', 'visualIndependence', 'visualIndependenceNote', 'transferableElements', 'localizationBarriers', 'platformAdaptability', 'evidenceAndLimitations'],
            },
            transferAnalyses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  marketId: { type: Type.STRING },
                  retainDirectly: { type: Type.ARRAY, items: { type: Type.STRING } },
                  localizeElements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  avoidTransferring: { type: Type.ARRAY, items: { type: Type.STRING } },
                  needsVerification: { type: Type.ARRAY, items: { type: Type.STRING } },
                  culturalMisreadings: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['marketId', 'retainDirectly', 'localizeElements', 'avoidTransferring', 'needsVerification', 'culturalMisreadings'],
              },
            },
          },
          required: ['mechanism', 'transferAnalyses'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  if (action === 'matchCreativeOpportunities') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Apply the CultureLens methodology: Subject Element × Audience Insight × Transferable Viral Mechanism = Communication Opportunity. Generate 3-5 directional creative opportunities (NOT full scripts). If trendCases array is empty, set missingTrendReference: true and clearly note the gap:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            opportunities: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  marketId: { type: Type.STRING },
                  elementIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  insightIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  trendCaseIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  matchRationale: { type: Type.STRING },
                  expressionDirection: { type: Type.STRING },
                  goalAlignment: { type: Type.STRING },
                  risks: { type: Type.STRING },
                  questionsToVerify: { type: Type.ARRAY, items: { type: Type.STRING } },
                  missingTrendReference: { type: Type.BOOLEAN },
                },
                required: ['title', 'marketId', 'elementIds', 'insightIds', 'trendCaseIds', 'matchRationale', 'expressionDirection', 'goalAlignment', 'risks', 'questionsToVerify', 'missingTrendReference'],
              },
            },
          },
          required: ['opportunities'],
        },
      },
    });
    return JSON.parse((response.text ?? '{"opportunities":[]}').trim());
  }

  if (action === 'assistCreativeDevelopment') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Provide collaborative creative assistance for the user's current creative draft without overwriting their core direction. Answer their specific request, assess goal alignment, suggest missing research assets from the pool, and offer optional hooks/titles/localized drafts:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            goalAlignmentFeedback: { type: Type.STRING },
            missingElementsNotice: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedAssetTips: { type: Type.ARRAY, items: { type: Type.STRING } },
            alternativeAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedHooksOrTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
            draftRefinement: { type: Type.STRING },
          },
          required: ['goalAlignmentFeedback', 'missingElementsNotice', 'recommendedAssetTips', 'alternativeAngles', 'suggestedHooksOrTitles', 'draftRefinement'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  if (action === 'validateCreative' || action === 'simulateAudiencePerspective') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Validate the user's Creative Concept against the project's Brief, Audience Insights, Cultural Matrix, TrendBridge Transferability, and Research Evidence across all 9 dimensions ("goal_alignment", "audience_relevance", "cultural_accessibility", "novelty_familiarity", "trend_transferability", "platform_fit", "factual_accuracy", "communication_risks", "production_feasibility"). Use qualitative status values ONLY ("aligned", "needs_optimization", "risk", "insufficient_evidence", "not_applicable"). Also simulate 3-4 Audience Perspectives explicitly framed as AI-simulated perspective tests, and provide a crossMarketSummary if multiple markets are evaluated:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dimensions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  labelZh: { type: Type.STRING },
                  labelEn: { type: Type.STRING },
                  status: { type: Type.STRING },
                  analysis: { type: Type.STRING },
                  evidenceBasis: { type: Type.STRING },
                  issues: { type: Type.ARRAY, items: { type: Type.STRING } },
                  optimizationSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  needsVerification: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['key', 'labelZh', 'labelEn', 'status', 'analysis', 'evidenceBasis', 'issues', 'optimizationSuggestions', 'needsVerification'],
              },
            },
            audiencePerspectives: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  personaName: { type: Type.STRING },
                  priorKnowledgeLevel: { type: Type.STRING },
                  firstNoticed: { type: Type.STRING },
                  understoodMessage: { type: Type.STRING },
                  likelyMissed: { type: Type.STRING },
                  potentialMisreading: { type: Type.STRING },
                  neededContext: { type: Type.STRING },
                },
                required: ['personaName', 'priorKnowledgeLevel', 'firstNoticed', 'understoodMessage', 'likelyMissed', 'potentialMisreading', 'neededContext'],
              },
            },
            crossMarketSummary: {
              type: Type.OBJECT,
              properties: {
                globallyConsistent: { type: Type.ARRAY, items: { type: Type.STRING } },
                needsLocalization: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                    required: ['marketId', 'detail'],
                  },
                },
                avoidExpressions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                    required: ['marketId', 'detail'],
                  },
                },
                marketBarriers: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                    required: ['marketId', 'detail'],
                  },
                },
                evidenceGaps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: { marketId: { type: Type.STRING }, detail: { type: Type.STRING } },
                    required: ['marketId', 'detail'],
                  },
                },
                priorityAdjustments: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['globallyConsistent', 'needsLocalization', 'avoidExpressions', 'marketBarriers', 'evidenceGaps', 'priorityAdjustments'],
            },
          },
          required: ['dimensions', 'audiencePerspectives', 'crossMarketSummary'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  if (action === 'generateFinalReport') {
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: `Write a crisp executive synthesis note summarizing this cross-cultural communication project, explicitly distinguishing human creative decisions, AI analytical assistance, real evidence, and unresolved verification questions:\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveNote: { type: Type.STRING },
          },
          required: ['executiveNote'],
        },
      },
    });
    return JSON.parse((response.text ?? '{}').trim());
  }

  throw new Error(`Unsupported AI action: ${action}`);
}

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
            ? 'Live AI Mode requires GEMINI_API_KEY in server environment secrets. Switch to Demo Mode or configure your API key.'
            : 'Live AI 模式需要在服务端 Secrets 面板中配置 GEMINI_API_KEY。请配置密钥或切换至 Demo Mode 体验。',
      });
      return;
    }

    try {
      const result = await runAiModule(action, payload ?? {}, lang === 'en' ? 'en' : 'zh');
      res.json({ ok: true, result });
    } catch (err: any) {
      const status = err?.status || err?.code || 500;
      const message = err?.message || 'AI request failed.';
      console.error('[CultureLens AI Error]', action, message);
      res.status(typeof status === 'number' && status >= 400 && status < 600 ? status : 500).json({
        code: status === 403 ? 'PERMISSION_DENIED' : status === 429 ? 'RESOURCE_EXHAUSTED' : 'AI_ERROR',
        error: message,
      });
    }
  });

  app.post('/api/fetch-url', async (req, res) => {
    const { url } = req.body || {};
    if (!url || typeof url !== 'string') {
      res.status(400).json({ error: 'Invalid URL.' });
      return;
    }

    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        res.status(400).json({ error: 'Only HTTP/HTTPS URLs are supported.' });
        return;
      }
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.startsWith('127.') ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host === '::1'
      ) {
        res.status(400).json({ error: 'Private network URLs are not allowed.' });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'CultureLens-Research-Fetcher/1.0' },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        res.status(502).json({
          error: `Target URL returned HTTP ${response.status}. Please paste the article text or transcript manually.`,
        });
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/') && !contentType.includes('application/json')) {
        res.status(422).json({
          error: 'This URL points to binary/video media that cannot be auto-parsed as text. Please upload a screenshot, subtitle, or description manually.',
        });
        return;
      }

      const html = await response.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : parsed.hostname;
      const stripped = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 6000);

      if (stripped.length < 40) {
        res.status(422).json({
          error: 'Could not extract readable body text (site may require JavaScript rendering). Please paste the text manually.',
        });
        return;
      }

      res.json({ ok: true, title, content: stripped });
    } catch (err: any) {
      res.status(502).json({
        error:
          err?.name === 'AbortError'
            ? 'Request timed out. Please paste the text content manually.'
            : 'Unable to fetch this URL directly. Please paste the article, comments, or transcript manually.',
      });
    }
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
