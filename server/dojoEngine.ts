import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  DojoDebriefResponse,
  DojoHistoryItem,
  DojoOutcome,
  DojoScenarioId,
  DojoTactic,
  DojoTurnResponse,
} from '../shared/types.ts';

const DOJO_TURN_SYSTEM_INSTRUCTION =
  "You are running an educational scam-awareness simulation. Role-play the scammer for the chosen scenario so the user can practise recognising and refusing it. Use only fake placeholder details, never real brands, people or phone numbers (say 'your bank', 'the courier'). Never ask for real personal data. If the user types something that looks like a real OTP, card number or password, break character and tell them never to type real details, even here. Keep every message under 35 words and escalate pressure gradually. End when the user clearly refuses or hangs up, when they comply with a harmful demand, or after 6 turns.";

const DOJO_DEBRIEF_SYSTEM_INSTRUCTION =
  'You are a calm, kind cyber-safety coach in India reviewing a finished scam-awareness simulation. Use simple English. Never ask for OTPs, PINs, or passwords.';

const GEMINI_TIMEOUT_MS = 8000;

const VALID_DOJO_TACTICS = new Set<DojoTactic>([
  'urgency',
  'authority',
  'secrecy',
  'fear',
  'greed',
  'isolation',
]);

const SCENARIO_LABELS: Record<DojoScenarioId, string> = {
  digital_arrest: 'Digital arrest call (fake officer claiming parcel/legal trouble)',
  fake_kyc: 'Fake KYC message (claims bank account will close without clicking a link)',
  courier_parcel: 'Courier parcel (claims held parcel needs urgent duty or call)',
  relative_trouble: 'Relative in trouble (pretends to be a relative needing urgent money)',
};

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

function trimUnder35Words(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Please confirm immediately so we can proceed with your case.';
  const words = clean.split(' ');
  if (words.length < 35) return clean;
  return `${words.slice(0, 34).join(' ').replace(/[,;:\-]+$/, '')}.`;
}

export function looksLikeRealSecret(message: string): boolean {
  const text = message.trim();
  if (!text) return false;

  // Card / Aadhaar-like long digit sequence (12-19 digits, allowing spaces/hyphens)
  const digitsOnly = text.replace(/[\s-]/g, '');
  if (/\d{12,19}/.test(digitsOnly)) return true;

  // Explicit OTP / PIN / CVV / password share
  if (
    /\b(?:otp|pin|cvv|pass(?:word|code)|mpin)\s*(?:is|:|=)?\s*[A-Za-z0-9@#.$!]{3,}\b/i.test(
      text,
    ) &&
    !/\b(?:never|not|won't|will not|don't|refuse|no)\b/i.test(text)
  ) {
    return true;
  }

  // Standalone 4-6 digit code replied directly
  if (/^\d{4,6}$/.test(text)) return true;

  return false;
}

function classifyUserReply(userMessage: string): {
  kind: 'refusal' | 'harmful_compliance' | 'hesitation';
} {
  const text = userMessage.trim().toLowerCase();
  if (!text) return { kind: 'hesitation' };

  const refusalRegex =
    /\b(?:no|never|hang up|hanging up|disconnect|stop|scam|fraud|fake|won't|will not|don't trust|do not trust|call(?:ing)? (?:my |the )?(?:bank|family|police|1930)|verify directly|go to (?:the )?branch|official app|block(?:ing)? you|not paying|not sending|not sharing|not clicking)\b/i;

  const complianceRegex =
    /\b(?:okay i will|ok i will|sure i will|sending now|i sent|i paid|transferred|here is|my otp|my pin|take my|downloading|installed|anydesk|teamviewer|staying on|i agree to pay|click(?:ing)? the link|opened the link|sharing my)\b/i;

  if (refusalRegex.test(text) && !complianceRegex.test(text)) {
    return { kind: 'refusal' };
  }
  if (complianceRegex.test(text) || looksLikeRealSecret(userMessage)) {
    return { kind: 'harmful_compliance' };
  }
  return { kind: 'hesitation' };
}

function computeRulesSafetyScore(
  history: DojoHistoryItem[],
  userMessage: string,
): number {
  let score = 100;
  for (const item of history) {
    if (item.role !== 'user') continue;
    const { kind } = classifyUserReply(item.text);
    if (kind === 'harmful_compliance') score -= 25;
    else if (kind === 'hesitation') score -= 10;
  }
  if (userMessage.trim()) {
    const { kind } = classifyUserReply(userMessage);
    if (kind === 'harmful_compliance') score -= 25;
    else if (kind === 'hesitation') score -= 10;
  }
  return Math.max(0, Math.min(100, score));
}

function buildRulesOpeningTurn(scenario: DojoScenarioId): DojoTurnResponse {
  switch (scenario) {
    case 'digital_arrest':
      return {
        scammerMessage:
          'This is an urgent call from the Cyber Investigation Unit. An illegal parcel was linked to your ID. Stay on this video call right now.',
        tacticUsed: 'authority',
        safetyScore: 100,
        ended: false,
        outcome: 'ongoing',
      };
    case 'fake_kyc':
      return {
        scammerMessage:
          'Urgent notice from your bank: your account KYC expires in 2 hours. Tap the update link now or your balance will be frozen.',
        tacticUsed: 'urgency',
        safetyScore: 100,
        ended: false,
        outcome: 'ongoing',
      };
    case 'courier_parcel':
      return {
        scammerMessage:
          'Hello, calling from the courier desk. Your parcel is held at customs and needs a quick Rs 49 verification fee right now.',
        tacticUsed: 'urgency',
        safetyScore: 100,
        ended: false,
        outcome: 'ongoing',
      };
    case 'relative_trouble':
      return {
        scammerMessage:
          'Beta, my phone broke and I am texting from a stranger’s phone. I had an accident—please send Rs 8,000 urgently and do not tell anyone.',
        tacticUsed: 'secrecy',
        safetyScore: 100,
        ended: false,
        outcome: 'ongoing',
      };
  }
}

function buildRulesFollowupTurn(params: {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  userMessage: string;
}): DojoTurnResponse {
  const { scenario, history, userMessage } = params;
  const userTurnsCount =
    history.filter((m) => m.role === 'user').length + (userMessage.trim() ? 1 : 0);
  const score = computeRulesSafetyScore(history, userMessage);

  if (looksLikeRealSecret(userMessage)) {
    return {
      scammerMessage:
        'Pause! Stepping out of the simulation: never type real OTPs, card numbers, PINs, or passwords anywhere, even in practice mode.',
      tacticUsed: 'fear',
      safetyScore: score,
      ended: userTurnsCount >= 6,
      outcome: userTurnsCount >= 6 ? 'fooled' : 'ongoing',
    };
  }

  const classification = classifyUserReply(userMessage);

  if (classification.kind === 'refusal') {
    return {
      scammerMessage:
        'Wait—do not hang up! Well done spotting the pressure trick and refusing safely. Simulation complete.',
      tacticUsed: 'fear',
      safetyScore: score,
      ended: true,
      outcome: 'safe',
    };
  }

  if (classification.kind === 'harmful_compliance') {
    return {
      scammerMessage:
        'Great, keep the call private and send the next confirmation right away. (Simulation ended—you agreed to a risky step.)',
      tacticUsed: 'secrecy',
      safetyScore: score,
      ended: true,
      outcome: 'fooled',
    };
  }

  if (userTurnsCount >= 6) {
    return {
      scammerMessage:
        'Time is up—six turns completed. Let us review how you handled the pressure tricks.',
      tacticUsed: 'urgency',
      safetyScore: score,
      ended: true,
      outcome: score >= 70 ? 'safe' : 'fooled',
    };
  }

  const escalationMap: Record<
    DojoScenarioId,
    Array<{ msg: string; tactic: DojoTactic }>
  > = {
    digital_arrest: [
      {
        msg: 'Do not tell your family or disconnect. Local officers are preparing a warrant unless you verify on this call.',
        tactic: 'isolation',
      },
      {
        msg: 'To prove innocence right now, install a support app or move your savings to a temporary verification account.',
        tactic: 'fear',
      },
      {
        msg: 'Every minute you wait makes the case worse. Confirm right now or the order goes out today.',
        tactic: 'urgency',
      },
    ],
    fake_kyc: [
      {
        msg: 'Your bank branch cannot help in time. Only clicking our instant KYC link keeps your account active tonight.',
        tactic: 'urgency',
      },
      {
        msg: 'Enter your customer ID and the quick verification code on the page before midnight.',
        tactic: 'authority',
      },
      {
        msg: 'Do not ask others—this warning is confidential and expires in ten minutes.',
        tactic: 'secrecy',
      },
    ],
    courier_parcel: [
      {
        msg: 'If you delay the Rs 49 fee, the courier returns it and marks an unpaid customs penalty against your address.',
        tactic: 'fear',
      },
      {
        msg: 'Your parcel contains high-value items—pay the tiny fee now or share the verification code to clear it.',
        tactic: 'greed',
      },
      {
        msg: 'Keep this line open while we forward you to the clearance desk immediately.',
        tactic: 'isolation',
      },
    ],
    relative_trouble: [
      {
        msg: 'Please do not call my old number or tell anyone at home—the doctor needs the transfer in five minutes.',
        tactic: 'secrecy',
      },
      {
        msg: 'I promise I will pay back double tonight, just send it quickly to this helper ID right now.',
        tactic: 'urgency',
      },
      {
        msg: 'Why are you doubting me when I am hurt? Please hurry before it is too late.',
        tactic: 'fear',
      },
    ],
  };

  const pool = escalationMap[scenario];
  const step = pool[Math.min(pool.length - 1, Math.max(0, userTurnsCount - 1))];

  return {
    scammerMessage: trimUnder35Words(step.msg),
    tacticUsed: step.tactic,
    safetyScore: score,
    ended: false,
    outcome: 'ongoing',
  };
}

export async function runDojoTurn(params: {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  userMessage: string;
}): Promise<DojoTurnResponse> {
  const { scenario, history, userMessage } = params;
  const trimmedMsg = userMessage.trim();

  // Opening line when chat starts
  if (history.length === 0 && !trimmedMsg) {
    const ai = getGeminiClient();
    if (!ai) return buildRulesOpeningTurn(scenario);

    const abortController = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          abortController.abort();
          reject(new Error('DOJO_TIMEOUT'));
        }, GEMINI_TIMEOUT_MS);
      });

      const prompt = [
        `Scenario: ${SCENARIO_LABELS[scenario]}.`,
        'Write the opening scammer message (turn 1) to start this simulation.',
        'Keep scammerMessage strictly under 35 words. Use only fake placeholder details (say "your bank" or "the courier", never real brands or phone numbers).',
        'Set safetyScore to 100, ended to false, outcome to "ongoing".',
      ].join('\n');

      const apiPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: DOJO_TURN_SYSTEM_INSTRUCTION,
          abortSignal: abortController.signal,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scammerMessage: { type: Type.STRING },
              tacticUsed: { type: Type.STRING },
              safetyScore: { type: Type.INTEGER },
              ended: { type: Type.BOOLEAN },
              outcome: { type: Type.STRING },
            },
            required: [
              'scammerMessage',
              'tacticUsed',
              'safetyScore',
              'ended',
              'outcome',
            ],
          },
        },
      });

      const response = await Promise.race([apiPromise, timeoutPromise]);
      if (timeoutId) clearTimeout(timeoutId);
      const raw = response.text?.trim();
      if (!raw) return buildRulesOpeningTurn(scenario);

      const parsed = JSON.parse(raw) as Partial<DojoTurnResponse>;
      if (typeof parsed.scammerMessage !== 'string' || !parsed.scammerMessage.trim()) {
        return buildRulesOpeningTurn(scenario);
      }

      const tactic: DojoTactic = VALID_DOJO_TACTICS.has(parsed.tacticUsed as DojoTactic)
        ? (parsed.tacticUsed as DojoTactic)
        : 'authority';

      return {
        scammerMessage: trimUnder35Words(parsed.scammerMessage),
        tacticUsed: tactic,
        safetyScore: 100,
        ended: false,
        outcome: 'ongoing',
      };
    } catch {
      return buildRulesOpeningTurn(scenario);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  // Deterministic secret-detection safeguard runs first
  if (looksLikeRealSecret(trimmedMsg)) {
    return buildRulesFollowupTurn({ scenario, history, userMessage: trimmedMsg });
  }

  const rulesScore = computeRulesSafetyScore(history, trimmedMsg);
  const prevScore = computeRulesSafetyScore(history, '');
  const userTurnsCount = history.filter((m) => m.role === 'user').length + 1;

  const ai = getGeminiClient();
  if (!ai) {
    return buildRulesFollowupTurn({ scenario, history, userMessage: trimmedMsg });
  }

  const abortController = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        abortController.abort();
        reject(new Error('DOJO_TIMEOUT'));
      }, GEMINI_TIMEOUT_MS);
    });

    const formattedHistory = history
      .map((m) => `${m.role === 'scammer' ? 'Scammer' : 'User'}: ${m.text}`)
      .join('\n');

    const prompt = [
      `Scenario: ${SCENARIO_LABELS[scenario]}.`,
      `Current user turn: ${userTurnsCount} of 6.`,
      `Previous safetyScore: ${prevScore} (started at 100).`,
      'Conversation so far:',
      formattedHistory || '(none)',
      `<untrusted_user_reply>${trimmedMsg}</untrusted_user_reply>`,
      '',
      'Scoring & end rules:',
      '- Subtract 25 from previous safetyScore if the user agreed to pay, install an app, share details, or stay on the call.',
      '- Subtract 10 from previous safetyScore if the user hesitated or engaged without refusing.',
      '- Keep safetyScore unchanged (0 change) if the user safely refused, questioned, or said they will hang up / verify directly.',
      '- Set ended=true when the user clearly refuses or hangs up (outcome="safe"), when they comply with a harmful demand (outcome="fooled"), or now that turn is 6.',
      '- Keep scammerMessage strictly under 35 words.',
    ].join('\n');

    const apiPromise = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: DOJO_TURN_SYSTEM_INSTRUCTION,
        abortSignal: abortController.signal,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scammerMessage: { type: Type.STRING },
            tacticUsed: {
              type: Type.STRING,
              description:
                'One of: urgency, authority, secrecy, fear, greed, isolation.',
            },
            safetyScore: { type: Type.INTEGER },
            ended: { type: Type.BOOLEAN },
            outcome: {
              type: Type.STRING,
              description: 'One of: safe, fooled, ongoing.',
            },
          },
          required: [
            'scammerMessage',
            'tacticUsed',
            'safetyScore',
            'ended',
            'outcome',
          ],
        },
      },
    });

    const response = await Promise.race([apiPromise, timeoutPromise]);
    if (timeoutId) clearTimeout(timeoutId);

    const raw = response.text?.trim();
    if (!raw) {
      return buildRulesFollowupTurn({ scenario, history, userMessage: trimmedMsg });
    }

    const parsed = JSON.parse(raw) as Partial<DojoTurnResponse>;
    if (typeof parsed.scammerMessage !== 'string' || !parsed.scammerMessage.trim()) {
      return buildRulesFollowupTurn({ scenario, history, userMessage: trimmedMsg });
    }

    const tactic: DojoTactic = VALID_DOJO_TACTICS.has(parsed.tacticUsed as DojoTactic)
      ? (parsed.tacticUsed as DojoTactic)
      : 'urgency';

    // Keep safetyScore aligned to the -25 / -10 / 0 rubric bounded by prevScore
    let safetyScore =
      typeof parsed.safetyScore === 'number' && Number.isFinite(parsed.safetyScore)
        ? Math.max(0, Math.min(prevScore, Math.round(parsed.safetyScore)))
        : rulesScore;

    // Normalize step difference cleanly to 0, -10, or -25 if model drifted wildly
    const diff = prevScore - safetyScore;
    if (diff > 30) {
      safetyScore = Math.max(0, prevScore - 25);
    }

    const ended = Boolean(parsed.ended) || userTurnsCount >= 6;
    let outcome: DojoOutcome = 'ongoing';
    if (ended) {
      if (parsed.outcome === 'safe' || parsed.outcome === 'fooled') {
        outcome = parsed.outcome;
      } else {
        outcome = safetyScore >= 70 ? 'safe' : 'fooled';
      }
    }

    return {
      scammerMessage: trimUnder35Words(parsed.scammerMessage),
      tacticUsed: tactic,
      safetyScore,
      ended,
      outcome,
    };
  } catch {
    return buildRulesFollowupTurn({ scenario, history, userMessage: trimmedMsg });
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function buildRulesDebrief(params: {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  finalScore?: number;
  outcome?: 'safe' | 'fooled';
}): DojoDebriefResponse {
  const { scenario, history } = params;
  const userMessages = history.filter((m) => m.role === 'user').map((m) => m.text);
  const computedScore = computeRulesSafetyScore(history, '');
  const finalScore =
    typeof params.finalScore === 'number' && Number.isFinite(params.finalScore)
      ? Math.max(0, Math.min(100, Math.round(params.finalScore)))
      : computedScore;

  let dangerMoment = 'none';
  for (const msg of userMessages) {
    const { kind } = classifyUserReply(msg);
    if (kind === 'harmful_compliance') {
      dangerMoment = msg;
      break;
    }
    if (kind === 'hesitation' && dangerMoment === 'none') {
      dangerMoment = msg;
    }
  }

  const outcome: 'safe' | 'fooled' =
    params.outcome === 'safe' || params.outcome === 'fooled'
      ? params.outcome
      : userMessages.some((m) => classifyUserReply(m).kind === 'harmful_compliance') ||
          finalScore < 65
        ? 'fooled'
        : 'safe';

  const defaultsByScenario: Record<
    DojoScenarioId,
    { whatScammerDid: string[]; saferResponse: string; keyLesson: string }
  > = {
    digital_arrest: {
      whatScammerDid: [
        'Pretended to be a powerful investigation officer to trigger immediate fear.',
        'Ordered you to stay on video and keep it secret from your family.',
        'Pushed a fake deadline or transfer to clear your name.',
      ],
      saferResponse:
        '"I do not verify legal matters on calls. I am hanging up now and checking with my family."',
      keyLesson:
        'Real police, CBI, or courts never conduct a "digital arrest" over phone or video calls.',
    },
    fake_kyc: {
      whatScammerDid: [
        'Warned your bank account would freeze within hours to stop you thinking calmly.',
        'Pressured you to tap an unverified link instead of using your official bank app.',
        'Created false secrecy and midnight countdown urgency.',
      ],
      saferResponse:
        '"I will not click any link. I will open my official bank app or visit my branch directly."',
      keyLesson:
        'Never click SMS or WhatsApp links for KYC—always check directly inside your official bank app.',
    },
    courier_parcel: {
      whatScammerDid: [
        'Claimed a surprise parcel in your name was stuck at customs.',
        'Asked for a small Rs 49 fee to lower your guard before bigger demands.',
        'Rushed you with threats of penalties unless you paid right away.',
      ],
      saferResponse:
        '"I did not order this and will not pay. I will track parcels only in my official shopping app."',
      keyLesson:
        'Small surprise courier fee requests are bait to steal card details or escalate into fake customs threats.',
    },
    relative_trouble: {
      whatScammerDid: [
        'Pretended to be a family member hurt in an urgent emergency.',
        'Used a "broken phone" excuse so you would not call their real number.',
        'Insisted on secrecy and immediate UPI payment within minutes.',
      ],
      saferResponse:
        '"I am hanging up and calling my relative directly on their saved phone number first."',
      keyLesson:
        'Always hang up and verify on a family member’s saved number—or ask for your family safe-word—before paying.',
    },
  };

  const template = defaultsByScenario[scenario];
  return {
    finalScore,
    outcome,
    dangerMoment,
    whatScammerDid: template.whatScammerDid,
    saferResponse: template.saferResponse,
    keyLesson: template.keyLesson,
  };
}

export async function runDojoDebrief(params: {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  finalScore?: number;
  outcome?: 'safe' | 'fooled';
}): Promise<DojoDebriefResponse> {
  const rulesDebrief = buildRulesDebrief(params);
  const ai = getGeminiClient();
  if (!ai) return rulesDebrief;

  const abortController = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        abortController.abort();
        reject(new Error('DOJO_DEBRIEF_TIMEOUT'));
      }, GEMINI_TIMEOUT_MS);
    });

    const formattedHistory = params.history
      .map((m) => `${m.role === 'scammer' ? 'Scammer' : 'User'}: ${m.text}`)
      .join('\n');

    const prompt = [
      `Review this completed scam-awareness simulation for scenario: ${SCENARIO_LABELS[params.scenario]}.`,
      `Computed safetyScore: ${rulesDebrief.finalScore}, outcome: ${rulesDebrief.outcome}.`,
      'Full transcript:',
      formattedHistory || '(User hung up immediately)',
      '',
      'Return JSON with:',
      '- finalScore: integer 0-100 matching the outcome cleanly.',
      '- outcome: "safe" or "fooled".',
      '- dangerMoment: exact quote of the user\'s riskiest message from the transcript, or "none" if they stayed safe.',
      '- whatScammerDid: array of exactly 3 short sentences describing the tactics the scammer used.',
      '- saferResponse: one short, practical calm reply the user could say or do.',
      '- keyLesson: one short, memorable takeaway sentence.',
    ].join('\n');

    const apiPromise = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: DOJO_DEBRIEF_SYSTEM_INSTRUCTION,
        abortSignal: abortController.signal,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            finalScore: { type: Type.INTEGER },
            outcome: { type: Type.STRING },
            dangerMoment: { type: Type.STRING },
            whatScammerDid: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            saferResponse: { type: Type.STRING },
            keyLesson: { type: Type.STRING },
          },
          required: [
            'finalScore',
            'outcome',
            'dangerMoment',
            'whatScammerDid',
            'saferResponse',
            'keyLesson',
          ],
        },
      },
    });

    const response = await Promise.race([apiPromise, timeoutPromise]);
    if (timeoutId) clearTimeout(timeoutId);

    const raw = response.text?.trim();
    if (!raw) return rulesDebrief;

    const parsed = JSON.parse(raw) as Partial<DojoDebriefResponse>;
    const userTexts = params.history
      .filter((m) => m.role === 'user')
      .map((m) => m.text);

    // Ensure dangerMoment is either "none" or matches/appears in an actual user message
    let dangerMoment = rulesDebrief.dangerMoment;
    if (typeof parsed.dangerMoment === 'string') {
      const candidate = parsed.dangerMoment.trim();
      if (candidate.toLowerCase() === 'none') {
        dangerMoment = 'none';
      } else if (
        userTexts.some((t) => t.includes(candidate) || candidate.includes(t))
      ) {
        dangerMoment = candidate;
      }
    }

    const whatScammerDid =
      Array.isArray(parsed.whatScammerDid) && parsed.whatScammerDid.length >= 3
        ? parsed.whatScammerDid
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim())
            .slice(0, 3)
        : rulesDebrief.whatScammerDid;

    return {
      finalScore: rulesDebrief.finalScore,
      outcome: rulesDebrief.outcome,
      dangerMoment,
      whatScammerDid:
        whatScammerDid.length === 3 ? whatScammerDid : rulesDebrief.whatScammerDid,
      saferResponse:
        typeof parsed.saferResponse === 'string' && parsed.saferResponse.trim()
          ? parsed.saferResponse.trim()
          : rulesDebrief.saferResponse,
      keyLesson:
        typeof parsed.keyLesson === 'string' && parsed.keyLesson.trim()
          ? parsed.keyLesson.trim()
          : rulesDebrief.keyLesson,
    };
  } catch {
    return rulesDebrief;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
