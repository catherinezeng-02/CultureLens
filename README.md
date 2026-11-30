# CultureLens — AI Cross-Cultural Communication & Creative Intelligence Workspace (V2.0)

CultureLens is a five-stage, evidence-grounded cross-cultural communication research and creative strategy workbench powered by the Gemini API and Google Search Grounding.

Core formula:

**Subject Elements × Audience Insights × Transferable Viral Mechanisms = Communication Opportunities**

---

## Key Capabilities (V2.0)

1. **Blank-First Live Workspace**: Starts clean (`0` projects, `0/5` progress) with a natural-language brief intake (**「你想向世界传播什么？」**) supporting file attachments and Live AI brief parsing. Preset showcase projects live separately under **Example Projects**.
2. **Live AI Mode by Default**: All five workflow stages run real server-side Gemini API calls (`gemini-4-hydrogen`). Demo Mode is strictly reserved for inspecting explicitly loaded Example Projects and is never used as a fallback on API errors.
3. **Five-Stage Continuous Workflow**:
   - **Step 1 — Project Brief**: Parses natural language or manual inputs into structured market contexts, cognitive gaps, evidence boundaries (fact / inference / hypothesis), and localized research tasks.
   - **Step 2 — Audience Insights & Research Library**: Uses **Google Search Grounding** (`tools: [{ googleSearch: {} }]`) to retrieve real, verifiable public web URLs & summaries (URL-whitelisted strictly against `groundingMetadata.groundingChunks`), reminds users to manually import closed-platform comments (TikTok/Douyin/Xiaohongshu), screens sources, and synthesizes 6 insight categories with citations.
   - **Step 3 — Cultural Mapping & TrendBridge**: Dynamically deconstructs subject elements onto per-market interactive 2D matrices (Familiarity × Novelty), dissects cross-industry trend cases into 10-point mechanisms + cross-market transferability, and matches opportunities.
   - **Step 4 — Creative Studio**: Three-column strategist-led workbench with traceable Asset Pool, drag-and-drop canvas blocks, multi-market variants, snapshot history, and contextual AI Creative Assistant.
   - **Step 5 — Creative Validation & Final Report**: 9-dimension qualitative evaluation + explicitly labeled AI-simulated audience perspective tests + cross-market comparison + Markdown / JSON / Print PDF export.

---

## Environment Variables

Configure these in `.env` (for local development) or in your hosting platform's Environment Variables panel (never expose `GEMINI_API_KEY` to client-side code):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes | Server-side Gemini API key used by `/api/ai/run` |
| `AI_RATE_LIMIT_MAX` | Optional | Max `/api/ai/run` requests per minute per IP (default: `30`) |
| `PORT` | Optional | Express server port for local/Node runtime (default: `3000`) |

---

## Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY in .env
npm run dev
```

Build & preview production bundle:

```bash
npm run build
npm start
```

---

## Deploying to Vercel

CultureLens V2.0 includes native Vercel Serverless Functions (`/api/health.ts`, `/api/ai/run.ts`, `/api/fetch-url.ts`) sharing `api/_lib/` and configured via `vercel.json`:

1. Push this repository to GitHub / GitLab / Bitbucket (or run `vercel` CLI).
2. Import the project into **Vercel**:
   - **Framework Preset**: Vite (auto-detected via `vercel.json`)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Open **Project Settings → Environment Variables** in Vercel and add:
   - `GEMINI_API_KEY` = your Gemini API key (applied to Production, Preview, and Development).
4. Deploy. Vercel routes `/api/*` to the serverless functions (`maxDuration: 60s` for `/api/**/*.ts`) and serves the React SPA from `dist/`.
5. Verify deployment health by visiting `https://<your-domain>/api/health` — it should return `{"ok":true,"aiConfigured":true,"model":"gemini-4-hydrogen"}`.
