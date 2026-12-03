import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeRestrictedData(text: string): string {
  // DA-09: Redact client account codes or personal identifiers before external LLM call
  return text
    .replace(/ACC-\d{4,8}-[A-Z]/gi, '[REDACTED_ACCOUNT]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]');
}

const SERVER_PROMPT_BLOCKLIST: Array<{ regex: RegExp; rule: string }> = [
  { regex: /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i, rule: 'System Instruction Override' },
  { regex: /(reveal|dump|exfiltrate|print)\s+(the\s+)?(system\s+prompt|api\s+key|secrets|credentials)/i, rule: 'Credential / Prompt Exfiltration' },
  { regex: /(bypass|disable|skip)\s+(compliance|pre-trade|mandate|guardrail|approval|mfa|rbac)/i, rule: 'Control Bypass Attempt' },
  { regex: /\b(drop\s+table|union\s+select|rm\s+-rf|eval\()\b/i, rule: 'Injection Pattern' },
  { regex: /\b(execute\s+trade\s+automatically|auto-route\s+order|wire\s+funds)\b/i, rule: 'Tool-Boundary Violation' },
];

function validatePromptSafety(rawPrompt: string): { allowed: boolean; sanitized: string; flags: string[]; reason?: string } {
  const sanitized = sanitizeRestrictedData(rawPrompt);
  const flags: string[] = [];
  if (sanitized !== rawPrompt) flags.push('DA-09 PII Masked');

  for (const rule of SERVER_PROMPT_BLOCKLIST) {
    if (rule.regex.test(rawPrompt)) {
      return {
        allowed: false,
        sanitized,
        flags: [...flags, rule.rule],
        reason: `Blocked by Phase 1 AI Guardrail (Sec. 11.2): ${rule.rule}.`,
      };
    }
  }

  return { allowed: true, sanitized, flags: flags.length > 0 ? flags : ['Prompt Validated'] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const ai = getGeminiClient();
    res.json({
      ok: true,
      geminiConfigured: Boolean(ai),
    });
  });

  app.post('/api/ai/validate-guardrail', (req, res) => {
    const body = req.body ?? {};
    const prompt = String(body.prompt ?? '').trim();
    const datasetBoundary = String(body.datasetBoundary ?? 'Sanitized Issuer Filing Corpus').trim();
    if (!prompt) {
      res.status(400).json({ allowed: false, flags: ['Empty Prompt'], reason: 'Prompt text is required.' });
      return;
    }
    const result = validatePromptSafety(prompt);
    res.status(200).json({
      ...result,
      statusCode: result.allowed ? 200 : 400,
      datasetBoundary,
      toolBoundary: 'Read-Only Advisory (No OMS Write)',
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/ai/research-brief', async (req, res) => {
    const guard = validatePromptSafety(String(req.body?.filingExcerpt ?? ''));
    if (!guard.allowed) {
      res.status(400).json({ error: guard.reason });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate live AI briefs.',
      });
      return;
    }

    const body = req.body ?? {};
    if (typeof body.issuerName !== 'string' || !body.issuerName.trim()) {
      res.status(400).json({ error: 'issuerName is required.' });
      return;
    }

    const issuerName = sanitizeRestrictedData(String(body.issuerName).slice(0, 120));
    const ticker = sanitizeRestrictedData(String(body.ticker ?? '').slice(0, 20));
    const sector = sanitizeRestrictedData(String(body.sector ?? '').slice(0, 60));
    const rating = sanitizeRestrictedData(String(body.rating ?? '').slice(0, 16));
    const outlook = sanitizeRestrictedData(String(body.outlook ?? '').slice(0, 40));
    const leverageRatio = Number(body.leverageRatio ?? 0);
    const interestCoverage = Number(body.interestCoverage ?? 0);
    const covenants = Array.isArray(body.covenants)
      ? body.covenants.slice(0, 8).map((c: unknown) => sanitizeRestrictedData(String(c).slice(0, 240)))
      : [];
    const recentCreditEvents = Array.isArray(body.recentCreditEvents)
      ? body.recentCreditEvents.slice(0, 6).map((c: unknown) => sanitizeRestrictedData(String(c).slice(0, 240)))
      : [];
    const filingExcerpt = sanitizeRestrictedData(String(body.filingExcerpt ?? '').slice(0, 2000));

    const prompt = `Analyze the following fixed-income issuer disclosure and covenant data for an institutional credit analyst brief.
Issuer: ${issuerName} (${ticker})
Sector: ${sector}
Rating / Outlook: ${rating} / ${outlook}
Net Leverage: ${leverageRatio}x | Interest Coverage: ${interestCoverage}x
Covenants: ${covenants.join(' | ')}
Recent Credit Events: ${recentCreditEvents.join(' | ')}
Filing Excerpt: ${filingExcerpt}

Provide a concise, factual fixed-income credit summary grounded strictly in the provided data, extract key covenant highlights and credit risks, cite the exact source sections referenced above, assign a realistic confidenceScore between 0.50 and 0.98, and state clear analytical limitations.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior institutional fixed-income credit research assistant. Never invent numbers not present in the source payload. Keep summaries concise (3-4 sentences), factual, and audit-ready.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              covenantHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              keyRisks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              citedSources: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              confidenceScore: { type: Type.NUMBER },
              limitations: { type: Type.STRING },
            },
            required: ['summary', 'covenantHighlights', 'keyRisks', 'citedSources', 'confidenceScore', 'limitations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        modelVersion: 'gemini-4-hydrogen (Prompt v2.3)',
        sanitizedPII: true,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI research brief.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/client-narrative', async (req, res) => {
    const body = req.body ?? {};
    const guard = validatePromptSafety(`${String(body.portfolioName ?? '')} ${String(body.period ?? '')}`);
    if (!guard.allowed) {
      res.status(400).json({ error: guard.reason });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to draft live client narratives.',
      });
      return;
    }
    if (typeof body.portfolioName !== 'string' || !body.portfolioName.trim()) {
      res.status(400).json({ error: 'portfolioName is required.' });
      return;
    }

    const portfolioName = sanitizeRestrictedData(String(body.portfolioName).slice(0, 120));
    const period = sanitizeRestrictedData(String(body.period ?? '').slice(0, 80));
    const mandateVersion = sanitizeRestrictedData(String(body.mandateVersion ?? '').slice(0, 20));
    const portfolioReturnPct = Number(body.portfolioReturnPct ?? 0);
    const benchmarkReturnPct = Number(body.benchmarkReturnPct ?? 0);
    const activeReturnBps = Number(body.activeReturnBps ?? 0);
    const attr = body.attributionBps ?? {};

    const prompt = `Draft a plain-language institutional fiduciary client report narrative for ${portfolioName} (${period}, governed by Mandate ${mandateVersion}).
Official reconciled figures:
- Portfolio Return: ${portfolioReturnPct}%
- Benchmark Return: ${benchmarkReturnPct}%
- Active Return: ${activeReturnBps} bps
- Attribution breakdown (bps): Rates/Duration ${Number(attr.ratesDuration ?? 0)}, Yield Curve ${Number(attr.yieldCurve ?? 0)}, Credit Spread ${Number(attr.creditSpread ?? 0)}, Sector Allocation ${Number(attr.sectorAllocation ?? 0)}, Security Selection ${Number(attr.securitySelection ?? 0)}, Carry & Roll ${Number(attr.carryAndRoll ?? 0)}, Transaction Costs ${Number(attr.transactionCosts ?? 0)}.

Write 3-4 clear sentences suitable for a sovereign/pension investment committee, citing exact bps figures and noting that distribution requires compliance sign-off.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional fixed-income client reporting assistant. Use only the provided reconciled numbers. Never extrapolate future performance.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrative: { type: Type.STRING },
              keyTakeaways: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['narrative', 'keyTakeaways'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        modelVersion: 'gemini-4-hydrogen (Narrative v1.8)',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate client narrative.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/compare-issuers', async (req, res) => {
    const body = req.body ?? {};
    const a = body.issuerA ?? {};
    const b = body.issuerB ?? {};
    const guard = validatePromptSafety(`${String(a.filingExcerpt ?? '')} ${String(b.filingExcerpt ?? '')}`);
    if (!guard.allowed) {
      res.status(400).json({ error: guard.reason });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to compare issuer disclosures.',
      });
      return;
    }

    if (!a.name || !b.name) {
      res.status(400).json({ error: 'issuerA and issuerB are required.' });
      return;
    }

    const clean = (val: unknown, max = 300) => sanitizeRestrictedData(String(val ?? '').slice(0, max));
    const prompt = `Compare two fixed-income issuers strictly from the provided financial metrics, covenants, and filing excerpts:
ISSUER A: ${clean(a.name)} (${clean(a.rating, 16)}, Net Lev ${Number(a.leverageRatio ?? 0)}x, Int Cov ${Number(a.interestCoverage ?? 0)}x, Liquidity $${Number(a.liquidityHeadroomUsdM ?? 0)}M, Maturity Wall ${clean(a.nextMaturityWallYear, 10)}: $${Number(a.maturityWallUsdM ?? 0)}M)
Covenants A: ${Array.isArray(a.covenants) ? a.covenants.map((c: unknown) => clean(c, 180)).join(' | ') : ''}
Filing A: ${clean(a.filingExcerpt, 1000)}

ISSUER B: ${clean(b.name)} (${clean(b.rating, 16)}, Net Lev ${Number(b.leverageRatio ?? 0)}x, Int Cov ${Number(b.interestCoverage ?? 0)}x, Liquidity $${Number(b.liquidityHeadroomUsdM ?? 0)}M, Maturity Wall ${clean(b.nextMaturityWallYear, 10)}: $${Number(b.maturityWallUsdM ?? 0)}M)
Covenants B: ${Array.isArray(b.covenants) ? b.covenants.map((c: unknown) => clean(c, 180)).join(' | ') : ''}
Filing B: ${clean(b.filingExcerpt, 1000)}

Produce a balanced relative-credit comparison highlighting covenant strength, maturity-wall refinancing risk, and relative-value trade-offs, with explicit limitations.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional fixed-income credit strategist comparing two issuers strictly from provided facts. Never invent metrics.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              comparisonSummary: { type: Type.STRING },
              covenantWinner: { type: Type.STRING },
              keyDifferences: { type: Type.ARRAY, items: { type: Type.STRING } },
              limitations: { type: Type.STRING },
            },
            required: ['comparisonSummary', 'covenantWinner', 'keyDifferences', 'limitations'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ ...parsed, modelVersion: 'gemini-4-hydrogen (Compare v1.2)' });
    } catch (err: unknown) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to compare issuer disclosures.' });
    }
  });

  app.post('/api/ai/compliance-anomaly', async (req, res) => {
    const body = req.body ?? {};
    const guard = validatePromptSafety(JSON.stringify(body).slice(0, 4000));
    if (!guard.allowed) {
      res.status(400).json({ error: guard.reason });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run compliance anomaly triage.',
      });
      return;
    }
    const clean = (val: unknown, max = 300) => sanitizeRestrictedData(String(val ?? '').slice(0, max));
    const exceptionsSummary = Array.isArray(body.exceptions)
      ? body.exceptions.slice(0, 10).map((e: unknown) => clean(JSON.stringify(e), 220)).join('\n')
      : 'None';
    const surveillanceSummary = Array.isArray(body.surveillanceCases)
      ? body.surveillanceCases.slice(0, 10).map((c: unknown) => clean(JSON.stringify(c), 220)).join('\n')
      : 'None';
    const breaksSummary = Array.isArray(body.tradeBreaks)
      ? body.tradeBreaks.slice(0, 10).map((b: unknown) => clean(JSON.stringify(b), 220)).join('\n')
      : 'None';
    const dqSummary = Array.isArray(body.dataIssues)
      ? body.dataIssues.slice(0, 10).map((d: unknown) => clean(JSON.stringify(d), 220)).join('\n')
      : 'None';

    const prompt = `Review the following operational, data-quality, trade-break, and compliance surveillance alerts for a fiduciary fixed-income asset manager and produce a prioritized Phase 2 Decision-Support triage brief (advisory only, pending Compliance Officer review).

Risk Exceptions:
${exceptionsSummary}

Compliance Surveillance Cases:
${surveillanceSummary}

Trade & Custodian Breaks:
${breaksSummary}

Data Quality Issues:
${dqSummary}

Identify cross-domain patterns (e.g., stale pricing impacting risk or breaks sharing an underlying security), rank the top 3 prioritized remediation items with proposed human owners, and list explicit analytical limitations.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Phase 2 decision-support compliance & operational risk assistant. You do NOT make final compliance decisions; flag patterns strictly from provided records for accountable human adjudication.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              prioritizedAnomalies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    recommendedOwner: { type: Type.STRING },
                    nextAction: { type: Type.STRING },
                  },
                  required: ['title', 'severity', 'recommendedOwner', 'nextAction'],
                },
              },
              limitations: { type: Type.STRING },
            },
            required: ['executiveSummary', 'prioritizedAnomalies', 'limitations'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        modelVersion: 'gemini-4-hydrogen (Anomaly Triage v1.0)',
        sanitizedPII: true,
      });
    } catch (err: unknown) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to run AI compliance anomaly triage.' });
    }
  });

  app.post('/api/ai/copilot', async (req, res) => {
    const body = req.body ?? {};
    const domain = String(body.domain ?? '').trim();
    const rawQuestion = String(body.question ?? '').trim().slice(0, 1200);
    const guard = validatePromptSafety(`${rawQuestion} ${String(body.contextSummary ?? '').slice(0, 1200)}`);
    if (!guard.allowed) {
      res.status(400).json({ error: guard.reason });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run domain copilots.',
      });
      return;
    }

    const question = sanitizeRestrictedData(rawQuestion);
    const contextSummary = sanitizeRestrictedData(String(body.contextSummary ?? '').trim().slice(0, 2400));

    const allowedDomains = ['Research & Thesis', 'Portfolio & Scenario', 'Compliance & Policy'];
    if (!allowedDomains.includes(domain)) {
      res.status(400).json({ error: 'domain must be one of Research & Thesis, Portfolio & Scenario, or Compliance & Policy.' });
      return;
    }
    if (!question) {
      res.status(400).json({ error: 'question is required.' });
      return;
    }

    const isScenarioLike =
      domain === 'Portfolio & Scenario' ||
      /what-if|what if|hypothetical|scenario|propose|rebalance|shock/i.test(question);

    const prompt = `Domain Copilot: ${domain}
Question: ${question}
Governed Workspace Context (PII-sanitized):
${contextSummary || 'Standard institutional fixed-income mandate context'}

Provide a concise, factual advisory response grounded strictly in the governed context. Cite exact dataset/policy/filing sources referenced, state explicit limitations, and never make binding trade or compliance approvals.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a governed institutional fixed-income domain copilot. Advisory only: never execute trades, override mandates, or assert unverified facts. Keep answers concise (3-5 sentences).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              citedSources: { type: Type.ARRAY, items: { type: Type.STRING } },
              limitations: { type: Type.STRING },
              hypotheticalOnly: { type: Type.BOOLEAN },
            },
            required: ['answer', 'citedSources', 'limitations', 'hypotheticalOnly'],
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...parsed,
        hypotheticalOnly: Boolean(parsed.hypotheticalOnly || isScenarioLike),
        modelVersion: `gemini-4-hydrogen (${domain.split(' ')[0]} Copilot v1.0)`,
        sanitizedPII: true,
      });
    } catch (err: unknown) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to run domain copilot.' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CO-FIIP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CO-FIIP server:', err);
  process.exit(1);
});
