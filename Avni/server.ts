import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/analyze-hazard', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Switch to Offline Field Simulation or add an API key.',
      });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      sectorHint?: unknown;
    };

    if (
      typeof body?.imageBase64 !== 'string' ||
      body.imageBase64.trim().length < 32
    ) {
      res.status(400).json({ error: 'A valid base64-encoded image is required.' });
      return;
    }

    const rawMime =
      typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
    if (!ALLOWED_MIME_TYPES.has(rawMime)) {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.',
      });
      return;
    }

    const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const cleanBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/, '');
    const sectorHint =
      typeof body.sectorHint === 'string' && body.sectorHint.trim()
        ? body.sectorHint.trim().slice(0, 120)
        : 'Noamundi Iron Ore Mine Field Sector';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: `Analyze this on-site operational safety and environmental compliance photograph from Tata Steel's Noamundi Iron Ore Mine (${sectorHint}). Return a structured inspection diagnostic referencing Indian DGMS (Metalliferous Mines Regulations 1961) and IBM MEMC standards.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a senior DGMS & IBM MEMC mine safety and environmental auditor at Noamundi Iron Ore Mine (West Singhbhum, Jharkhand). Inspect field photos objectively for haul road fugitive dust, bench safety berms/bunds, PPE compliance (chin-strap helmet, high-visibility vest, boots), garland drain siltation, and slope stability. Keep detectedIssues concise (2 to 4 bullets) and recommendedAction actionable for a shift supervisor.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Short inspection title (e.g., Sector C Haulage — Fugitive Dust).',
              },
              severity: {
                type: Type.STRING,
                description: 'Must be exactly one of: Critical, Moderate, Compliant.',
              },
              dgmsReference: {
                type: Type.STRING,
                description: 'Relevant DGMS MMR 1961 or IBM environmental norm reference.',
              },
              detectedIssues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2 to 4 concise field observations from the photograph.',
              },
              recommendedAction: {
                type: Type.STRING,
                description: 'Clear single-action operational directive for shift supervisor.',
              },
              ticketLabel: {
                type: Type.STRING,
                description: 'Short dispatch button summary label.',
              },
              waterSavedLiters: {
                type: Type.NUMBER,
                description: 'Estimated water saved in liters if targeted dust control applies, else 0.',
              },
              finesRecoveredTonnes: {
                type: Type.NUMBER,
                description: 'Estimated sub-grade iron fines recoverable in tonnes if silt recovery applies, else 0.',
              },
            },
            required: [
              'title',
              'severity',
              'dgmsReference',
              'detectedIssues',
              'recommendedAction',
              'ticketLabel',
              'waterSavedLiters',
              'finesRecoveredTonnes',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini Vision returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        title: string;
        severity: string;
        dgmsReference: string;
        detectedIssues: string[];
        recommendedAction: string;
        ticketLabel: string;
        waterSavedLiters: number;
        finesRecoveredTonnes: number;
      };

      const normalizedSeverity =
        parsed.severity === 'Critical' ||
        parsed.severity === 'Moderate' ||
        parsed.severity === 'Compliant'
          ? parsed.severity
          : 'Moderate';

      res.json({
        title: parsed.title || 'Site Photo Inspection',
        severity: normalizedSeverity,
        dgmsReference: parsed.dgmsReference || 'MMR 1961 & IBM MEMC Field Protocol',
        detectedIssues: Array.isArray(parsed.detectedIssues)
          ? parsed.detectedIssues.slice(0, 4)
          : ['Visual inspection completed; verify site perimeter controls.'],
        recommendedAction:
          parsed.recommendedAction || 'Assign shift safety officer for field verification.',
        ticketLabel: parsed.ticketLabel || 'Dispatch Shift Action',
        waterSavedLiters: Number(parsed.waterSavedLiters) || 0,
        finesRecoveredTonnes: Number(parsed.finesRecoveredTonnes) || 0,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to inspect photo with Gemini Vision.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : message.includes('403') || message.includes('PERMISSION_DENIED')
            ? 403
            : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Avani server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
