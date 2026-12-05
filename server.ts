import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  Channel,
  DojoDebriefRequest,
  DojoHistoryItem,
  DojoScenarioId,
  DojoTurnRequest,
  InputKind,
  PressureScores,
  ScamHighlight,
  Situation,
} from './shared/types.ts';
import { SAMPLE_MESSAGES } from './server/samples.ts';
import {
  buildReadAloudSummary,
  buildSituationAdvice,
  buildWhatHappensNext,
  isGenuineBankAlertWithoutOtpOrLink,
  runRulesEngine,
  scoreToVerdict,
} from './server/rulesEngine.ts';
import { analyzeWithGemini } from './server/geminiAnalyzer.ts';
import { runDojoDebrief, runDojoTurn } from './server/dojoEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_TEXT_CHARS = 4000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

const VALID_CHANNELS = new Set<Channel>([
  'sms',
  'whatsapp',
  'call',
  'email',
  'website',
]);

const VALID_SITUATIONS = new Set<Situation>([
  'not_sure',
  'got_message',
  'on_call',
  'opened_link',
  'already_acted',
]);

const VALID_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const VALID_DOJO_SCENARIOS = new Set<DojoScenarioId>([
  'digital_arrest',
  'fake_kyc',
  'courier_parcel',
  'relative_trouble',
]);
const MAX_DOJO_MSG_CHARS = 300;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateLimitStore.size > 5000) {
    for (const [key, entry] of rateLimitStore.entries()) {
      if (entry.resetAt <= now) rateLimitStore.delete(key);
    }
  }

  const existing = rateLimitStore.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(ip, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= RATE_LIMIT_MAX) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function limitToTwoSentences(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const sentences = cleaned.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
  if (sentences.length <= 2) return cleaned;
  return sentences.slice(0, 2).join(' ').trim();
}

function formatThreeLines(text: string, fallback: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 3) return lines.join('\n');
  if (lines.length > 3) return lines.slice(0, 3).join('\n');
  return fallback;
}

function mergeHighlights(
  inputText: string,
  ruleHighlights: ScamHighlight[],
  geminiHighlights: ScamHighlight[],
): ScamHighlight[] {
  if (!inputText) return [];
  const combined: ScamHighlight[] = [];
  const seen = new Set<string>();

  for (const item of [...geminiHighlights, ...ruleHighlights]) {
    if (!item.phrase || !inputText.includes(item.phrase)) continue;
    const key = item.phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(item);
    if (combined.length >= 8) break;
  }
  return combined;
}

function blendResults(
  effectiveText: string,
  rulesResult: AnalyzeResponse,
  geminiResult: Awaited<ReturnType<typeof analyzeWithGemini>>,
): AnalyzeResponse {
  if (!geminiResult) {
    return {
      ...rulesResult,
      limited: true,
    };
  }

  const modelScore = geminiResult.riskScore;
  const rulesScore = rulesResult.riskScore;
  let finalScore: number;
  let scoreReason = (geminiResult.scoreReason || rulesResult.scoreReason).trim();

  if (Math.abs(modelScore - rulesScore) > 40) {
    finalScore = Math.max(0, Math.min(100, Math.round(modelScore)));
    const diffNote =
      'Our pattern check and context review differed by more than 40 points, so this score trusts the fuller context review.';
    scoreReason = scoreReason
      ? `${scoreReason.replace(/\.+$/, '')}. ${diffNote}`
      : diffNote;
  } else {
    finalScore = Math.max(
      0,
      Math.min(100, Math.round(0.6 * modelScore + 0.4 * rulesScore)),
    );
  }

  if (isGenuineBankAlertWithoutOtpOrLink(effectiveText)) {
    finalScore = Math.min(finalScore, 35);
  }

  const resolvedSituation: Situation =
    rulesResult.situation === 'already_acted' ||
    geminiResult.situation === 'already_acted'
      ? 'already_acted'
      : geminiResult.situation !== 'not_sure'
        ? geminiResult.situation
        : rulesResult.situation;

  const resolvedInputKind: InputKind =
    geminiResult.inputKind !== 'other'
      ? geminiResult.inputKind
      : rulesResult.inputKind;

  if (
    resolvedSituation === 'already_acted' &&
    finalScore < 70 &&
    !isGenuineBankAlertWithoutOtpOrLink(effectiveText)
  ) {
    finalScore = Math.max(finalScore, 75);
  }

  const verdict = scoreToVerdict(finalScore);

  const highlights = mergeHighlights(
    effectiveText,
    rulesResult.highlights,
    geminiResult.highlights,
  );

  const fallbackPlan = buildSituationAdvice({
    text: effectiveText,
    verdict,
    inputKind: resolvedInputKind,
    situation: resolvedSituation,
    mismatchNote: rulesResult.advice.extra,
  });

  const geminiAdviceValid =
    geminiResult.advice.doNow.length >= 3 &&
    geminiResult.advice.neverDo.length === 3 &&
    geminiResult.situation === resolvedSituation;

  const advice = geminiAdviceValid
    ? {
        ...geminiResult.advice,
        extra: geminiResult.advice.extra || rulesResult.advice.extra,
      }
    : fallbackPlan.advice;

  // Enforce sayThis ONLY for live calls with warning/scam risk
  const sayThis =
    resolvedSituation === 'on_call' && verdict !== 'likely_safe'
      ? geminiResult.sayThis || fallbackPlan.sayThis
      : null;

  // Enforce familyAlert only when relevant (risky or already acted)
  const shouldShowFamilyAlert =
    verdict !== 'likely_safe' || resolvedSituation === 'already_acted';
  const rawFamily = geminiResult.familyAlert || fallbackPlan.familyAlert;
  const familyAlert =
    shouldShowFamilyAlert && rawFamily
      ? formatThreeLines(rawFamily, fallbackPlan.familyAlert ?? rawFamily)
      : null;

  const clamp0100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const trustModelForPressure = Math.abs(modelScore - rulesScore) > 40;
  const blendAxis = (mVal: number, rVal: number) => {
    const raw = trustModelForPressure ? mVal : 0.6 * mVal + 0.4 * rVal;
    const clamped = clamp0100(raw);
    return verdict === 'likely_safe' && resolvedSituation !== 'already_acted'
      ? Math.min(clamped, 8)
      : clamped;
  };

  const pressure: PressureScores = {
    urgency: blendAxis(
      geminiResult.pressure.urgency,
      rulesResult.pressure.urgency,
    ),
    fear: blendAxis(geminiResult.pressure.fear, rulesResult.pressure.fear),
    authority: blendAxis(
      geminiResult.pressure.authority,
      rulesResult.pressure.authority,
    ),
    secrecy: blendAxis(
      geminiResult.pressure.secrecy,
      rulesResult.pressure.secrecy,
    ),
    greed: blendAxis(geminiResult.pressure.greed, rulesResult.pressure.greed),
  };

  const fallbackNext = buildWhatHappensNext({
    text: effectiveText,
    verdict,
    inputKind: resolvedInputKind,
    situation: resolvedSituation,
  });

  const whatHappensNext =
    verdict === 'likely_safe' && resolvedSituation !== 'already_acted'
      ? []
      : geminiResult.whatHappensNext.length === 3
        ? geminiResult.whatHappensNext
        : fallbackNext;

  const geminiMatchedVerdict =
    scoreToVerdict(geminiResult.riskScore) === verdict &&
    geminiResult.situation === resolvedSituation;

  const readAloud =
    geminiMatchedVerdict && geminiResult.readAloud.length > 0
      ? geminiResult.readAloud
      : buildReadAloudSummary({
          verdict,
          scoreReason,
          firstDoNow: advice.doNow[0],
          situation: resolvedSituation,
        });

  return {
    verdict,
    riskScore: finalScore,
    scoreReason,
    scamType: geminiResult.scamType || rulesResult.scamType,
    summary: limitToTwoSentences(geminiResult.summary || rulesResult.summary),
    inputKind: resolvedInputKind,
    situation: resolvedSituation,
    highlights,
    advice,
    sayThis,
    familyAlert,
    pressure,
    whatHappensNext,
    readAloud,
    extractedText: geminiResult.extractedText || undefined,
  };
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '6mb' }));

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (
        err &&
        typeof err === 'object' &&
        'type' in err &&
        (err as { type?: string }).type === 'entity.too.large'
      ) {
        res.status(413).json({
          error:
            'That screenshot or message is too large. Please upload an image under 4 MB.',
        });
        return;
      }
      next(err);
    },
  );

  app.get('/api/samples', (_req, res) => {
    res.json({ samples: SAMPLE_MESSAGES });
  });

  app.post('/api/analyze', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error:
          'You have checked many messages in a short time. Please pause for a few minutes and try again, or call 1930 if this is urgent.',
      });
      return;
    }

    const body = (req.body ?? {}) as AnalyzeRequest;

    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (body.text !== undefined && typeof body.text !== 'string') {
      res.status(400).json({
        error: 'Please enter plain text for the message you want to check.',
      });
      return;
    }
    if (rawText.length > MAX_TEXT_CHARS) {
      res.status(400).json({
        error: `Please keep the pasted message under ${MAX_TEXT_CHARS} characters.`,
      });
      return;
    }

    let channel: Channel | undefined;
    if (body.channel !== undefined) {
      if (!VALID_CHANNELS.has(body.channel)) {
        res.status(400).json({
          error: 'Please choose a valid channel: SMS, WhatsApp, Call, Email, or Website.',
        });
        return;
      }
      channel = body.channel;
    }

    let situation: Situation = 'not_sure';
    if (body.situation !== undefined) {
      if (!VALID_SITUATIONS.has(body.situation)) {
        res.status(400).json({
          error: 'Please choose a valid situation option.',
        });
        return;
      }
      situation = body.situation;
    }

    let cleanBase64: string | undefined;
    let mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | undefined;

    if (body.imageBase64 !== undefined && body.imageBase64 !== '') {
      if (typeof body.imageBase64 !== 'string') {
        res.status(400).json({ error: 'The uploaded image format could not be read.' });
        return;
      }
      if (!body.mimeType || !VALID_MIME_TYPES.has(body.mimeType)) {
        res.status(400).json({
          error: 'Please upload a PNG, JPEG, or WebP screenshot.',
        });
        return;
      }

      const stripped = body.imageBase64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        '',
      );
      if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) {
        res.status(400).json({
          error: 'The uploaded screenshot appears unreadable. Please try another image.',
        });
        return;
      }

      const byteSize = Buffer.byteLength(stripped, 'base64');
      if (byteSize > MAX_IMAGE_BYTES) {
        res.status(400).json({
          error: 'That screenshot is over 4 MB. Please choose a smaller image.',
        });
        return;
      }

      cleanBase64 = stripped;
      mimeType = body.mimeType;
    }

    if (!rawText && !cleanBase64) {
      res.status(400).json({
        error: 'Please paste a message or upload a screenshot before checking.',
      });
      return;
    }

    const geminiResult = await analyzeWithGemini({
      text: rawText || undefined,
      imageBase64: cleanBase64,
      mimeType,
      channel,
      situation,
    });

    const effectiveText = [rawText, geminiResult?.extractedText?.trim()]
      .filter(Boolean)
      .join('\n');

    const rulesResult = runRulesEngine(effectiveText, channel, situation);
    const finalResponse = blendResults(
      effectiveText,
      rulesResult,
      geminiResult,
    );

    res.setHeader('Cache-Control', 'no-store');
    res.json(finalResponse);
  });

  app.post('/api/dojo/turn', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`dojo:${ip}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error:
          'You have practiced many rounds in a short time. Please pause for a few minutes and try again.',
      });
      return;
    }

    const body = (req.body ?? {}) as Partial<DojoTurnRequest>;
    if (!body.scenario || !VALID_DOJO_SCENARIOS.has(body.scenario)) {
      res.status(400).json({ error: 'Please choose one of the 4 practice scenarios.' });
      return;
    }

    if (body.history !== undefined && !Array.isArray(body.history)) {
      res.status(400).json({ error: 'Invalid conversation history.' });
      return;
    }

    const sanitizedHistory: DojoHistoryItem[] = [];
    for (const item of (body.history ?? []).slice(0, 18)) {
      if (
        item &&
        (item.role === 'scammer' || item.role === 'user') &&
        typeof item.text === 'string'
      ) {
        const clean = item.text.trim();
        if (clean.length > 0 && clean.length <= MAX_DOJO_MSG_CHARS) {
          sanitizedHistory.push({ role: item.role, text: clean });
        }
      }
    }

    if (typeof body.userMessage !== 'string') {
      res.status(400).json({ error: 'Please enter a text reply.' });
      return;
    }
    const cleanUserMsg = body.userMessage.trim();
    if (cleanUserMsg.length > MAX_DOJO_MSG_CHARS) {
      res.status(400).json({
        error: `Please keep your reply under ${MAX_DOJO_MSG_CHARS} characters.`,
      });
      return;
    }
    if (sanitizedHistory.length > 0 && !cleanUserMsg) {
      res.status(400).json({ error: 'Please type a short reply before sending.' });
      return;
    }

    const turnResult = await runDojoTurn({
      scenario: body.scenario,
      history: sanitizedHistory,
      userMessage: cleanUserMsg,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json(turnResult);
  });

  app.post('/api/dojo/debrief', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`dojo:${ip}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error:
          'You have practiced many rounds in a short time. Please pause for a few minutes and try again.',
      });
      return;
    }

    const body = (req.body ?? {}) as Partial<DojoDebriefRequest>;
    if (!body.scenario || !VALID_DOJO_SCENARIOS.has(body.scenario)) {
      res.status(400).json({ error: 'Please choose one of the 4 practice scenarios.' });
      return;
    }
    if (!Array.isArray(body.history)) {
      res.status(400).json({ error: 'Conversation history is required for review.' });
      return;
    }

    const sanitizedHistory: DojoHistoryItem[] = [];
    for (const item of body.history.slice(0, 20)) {
      if (
        item &&
        (item.role === 'scammer' || item.role === 'user') &&
        typeof item.text === 'string'
      ) {
        const clean = item.text.trim().slice(0, MAX_DOJO_MSG_CHARS);
        if (clean.length > 0) {
          sanitizedHistory.push({ role: item.role, text: clean });
        }
      }
    }

    const debrief = await runDojoDebrief({
      scenario: body.scenario,
      history: sanitizedHistory,
      finalScore: typeof body.finalScore === 'number' ? body.finalScore : undefined,
      outcome:
        body.outcome === 'safe' || body.outcome === 'fooled'
          ? body.outcome
          : undefined,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json(debrief);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pause server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
