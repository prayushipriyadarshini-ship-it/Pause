import type {
  AnalyzeResponse,
  Channel,
  InputKind,
  PressureScores,
  ScamHighlight,
  Situation,
  SituationAdvice,
  Tactic,
  Verdict,
} from '../shared/types.ts';

interface RulePattern {
  regex: RegExp;
  tactic: Tactic;
  weight: number;
  category: string;
  why: string;
  ignoreIfPrecededBy?: RegExp;
}

const RULE_PATTERNS: RulePattern[] = [
  // Shortened or lookalike links
  {
    regex:
      /(?:https?:\/\/)?(?:www\.)?(?:bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|is\.gd|shorturl\.at|tiny\.cc|ow\.ly|goo\.gl|v\.gd|rebrand\.ly)\/[^\s,;)]+/gi,
    tactic: 'data_request',
    weight: 34,
    category: 'Suspicious Link',
    why: 'Shortened links hide the real website address. Banks and government offices in India do not ask for verification through shortened links.',
  },
  {
    regex:
      /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]*(?:sbi|hdfc|icici|axis|kotak|pnb|bob|paytm|phonepe|gpay|npci|rbi|trai|kyc|indiapost|customs|gov-in|parivahan|epfo)[a-z0-9-]*\.(?:xyz|top|click|buzz|loan|tk|ml|ga|cf|info|club|online|site|website|live|vip|co\.cc)[^\s,;)]*/gi,
    tactic: 'authority',
    weight: 40,
    category: 'Lookalike Website',
    why: 'This web address mimics a trusted Indian bank or government service using an unofficial domain.',
  },
  {
    regex: /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}[^\s,;)]*/gi,
    tactic: 'data_request',
    weight: 35,
    category: 'Suspicious Link',
    why: 'Official organizations never ask you to log in or pay through a raw IP number link.',
  },
  {
    regex: /upi:\/\/pay[^\s,;)]*/gi,
    tactic: 'money_request',
    weight: 38,
    category: 'UPI Collect / Payment Link',
    why: 'Opening a payment link or approving a collect request sends money out of your account—you never enter a PIN to receive money.',
  },

  // UPI collect requests
  {
    regex:
      /\b(?:approve (?:the )?(?:UPI )?(?:collect|payment|mandate)|UPI collect request|collect request|enter (?:your )?(?:UPI )?PIN to receive|scan QR to receive|receive (?:your )?(?:refund|cashback|money) by entering)\b/gi,
    tactic: 'money_request',
    weight: 42,
    category: 'UPI Collect Scam',
    why: 'You never need to enter your UPI PIN or approve a collect request to receive money. Doing so takes money from your account.',
  },

  // OTP / PIN / CVV / Password / Remote Access
  {
    regex:
      /\b(?:share|send|enter|tell|confirm|provide|verify|shared|gave)\s+(?:my\s+|your\s+)?(?:\d{4,6}-digit\s+)?(?:OTP|UPI PIN|ATM PIN|MPIN|PIN|CVV|password|passcode|netbanking)\b/gi,
    tactic: 'data_request',
    weight: 42,
    category: 'Credential Theft',
    why: 'No genuine bank, police officer, or delivery agent ever asks for your OTP, PIN, CVV, or password.',
    ignoreIfPrecededBy: /\b(?:never|do not|don't|not to)\s+$/i,
  },
  {
    regex:
      /\b(?:AnyDesk|TeamViewer|QuickSupport|RustDesk|screen\s*share|call forwarding|\*401\*|\*21\*)\b/gi,
    tactic: 'data_request',
    weight: 44,
    category: 'Remote Access Scam',
    why: 'Screen-sharing apps and call-forwarding codes let scammers see your bank screen and steal your OTPs.',
  },

  // Digital arrest, CBI, Customs, Police impersonation
  {
    regex: /\b(?:digital arrest|digital arrest warrant|arrest warrant)\b/gi,
    tactic: 'fear',
    weight: 50,
    category: 'Digital Arrest Scam',
    why: 'Indian police, CBI, and courts never conduct a "digital arrest" over phone or video calls. This is a known scam tactic.',
  },
  {
    regex:
      /\b(?:CBI|Mumbai Cyber Crime|Narcotics|NCB|Enforcement Directorate|TRAI|Customs)\b/gi,
    tactic: 'authority',
    weight: 28,
    category: 'Authority Impersonation',
    why: 'Scammers often pretend to be from CBI, Customs, TRAI, or Cyber Crime to frighten people into paying quickly.',
  },
  {
    regex:
      /\b(?:stay on the line|stay on video|do not disconnect|keep camera on|WhatsApp video)\b/gi,
    tactic: 'secrecy',
    weight: 28,
    category: 'Isolation Tactic',
    why: 'Keeping you on a continuous call stops you from checking with family or calling the real helpline.',
  },
  {
    regex:
      /\b(?:don't tell anyone|do not tell anyone|keep this confidential|secret investigation)\b/gi,
    tactic: 'secrecy',
    weight: 34,
    category: 'Secrecy Pressure',
    why: 'Real officials never tell you to hide a matter from your family. Scammers use secrecy so nobody can warn you.',
  },
  {
    regex: /\b(?:local police will arrest|illegal drugs|seized by Customs)\b/gi,
    tactic: 'fear',
    weight: 32,
    category: 'Fear & Threat',
    why: 'Threats of sudden arrest or seized parcels are meant to make you panic before you can verify the story.',
  },

  // KYC & Account Block
  {
    regex:
      /\b(?:KYC expire[sd]?|KYC update|KYC pending|re-?KYC|Update PAN and Aadhaar)\b/gi,
    tactic: 'data_request',
    weight: 32,
    category: 'Fake KYC Alert',
    why: 'Banks do not threaten sudden account closure over a link. Real KYC updates happen inside your official bank app or branch.',
  },
  {
    regex:
      /\b(?:account will be blocked|account blocked|account suspended|permanent freeze|SIM blocked|number disconnected|power disconnected)\b/gi,
    tactic: 'fear',
    weight: 30,
    category: 'Fake Account Block',
    why: 'Creating panic about your bank account, SIM, or electricity getting cut off pushes you to click unsafe links.',
  },

  // Courier held
  {
    regex:
      /\b(?:courier parcel is held|courier held|parcel is held|parcel seized|unpaid duty|customs clearance)\b/gi,
    tactic: 'fear',
    weight: 34,
    category: 'Courier Customs Scam',
    why: 'Delivery companies do not ask for surprise customs fees through random links or personal UPI IDs.',
  },

  // Job / Task / Investment scams
  {
    regex:
      /\b(?:work from home earn per day|earn per day|part-time job|liking YouTube videos|rating hotels|prepaid task|VIP tasks|registration fee)\b/gi,
    tactic: 'too_good',
    weight: 36,
    category: 'Fake Job / Task Scam',
    why: 'Easy daily pay for liking videos or paying a fee to unlock tasks is a classic trap that grows into bigger losses.',
  },
  {
    regex:
      /\b(?:guaranteed returns|double your money|risk-free profit|insider tip|100% profit)\b/gi,
    tactic: 'too_good',
    weight: 36,
    category: 'Investment Scam',
    why: 'No legitimate investment can promise guaranteed or doubled returns.',
  },

  // Money requests & urgency
  {
    regex:
      /\b(?:refundable.{0,20}(?:deposit|fee)|verification deposit|transfer Rs|pay Rs\s*\d+)\b/gi,
    tactic: 'money_request',
    weight: 32,
    category: 'Money Demand',
    why: 'Officials and real employers never ask you to transfer a "verification" or "refundable" deposit.',
  },
  {
    regex:
      /\b(?:immediately|within \d+ hours?|today itself|right now|do not ignore)\b/gi,
    tactic: 'urgency',
    weight: 16,
    category: 'Artificial Urgency',
    why: 'Rushing you with a tight countdown is meant to stop you from pausing to double-check.',
  },
];

const SAFE_INDICATORS: RegExp[] = [
  /\bif not done by you\b/i,
  /\bnever share (?:your )?(?:OTP|PIN|CVV|password)\b/i,
  /\bdo not share (?:your )?(?:OTP|PIN|CVV|password)\b/i,
  /\bvisit your nearest branch\b/i,
  /\bofficial helpline 1800\b/i,
  /\bavl bal\b/i,
];

export function scoreToVerdict(score: number): Verdict {
  if (score >= 65) return 'likely_scam';
  if (score >= 30) return 'be_careful';
  return 'likely_safe';
}

export function isGenuineBankAlertWithoutOtpOrLink(rawText: string): boolean {
  const text = rawText.trim();
  if (!text) return false;

  const hasBankTransactionCue =
    /\b(?:debited|credited|a\/c|acct|avl\s*bal|available\s*balance|bank|neft|imps|rtgs)\b/i.test(
      text,
    );
  const hasOfficialSafetyCue =
    /\b(?:if not done by you|never share (?:your )?(?:otp|pin|cvv|password)|do not share (?:your )?(?:otp|pin|cvv|password)|official helpline|nearest branch|1800[- ]?\d+)\b/i.test(
      text,
    );

  if (!hasBankTransactionCue || !hasOfficialSafetyCue) return false;

  const hasAnyLink =
    /(?:https?:\/\/|www\.|upi:\/\/|\b(?:bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|is\.gd|shorturl\.at|tiny\.cc|ow\.ly|goo\.gl)\b|[a-z0-9-]+\.(?:com|in|xyz|top|click|buzz|loan|tk|ml|ga|cf|info|club|online|site|website|live|vip)\/)/i.test(
      text,
    );
  if (hasAnyLink) return false;

  const hasOtpOrCredentialRequest =
    /\b(?:share|send|enter|tell|confirm|provide|verify|update|shared|gave)\s+(?:my\s+|your\s+)?(?:\d{4,6}-digit\s+)?(?:OTP|UPI PIN|ATM PIN|MPIN|PIN|CVV|password|passcode|netbanking|PAN|Aadhaar)\b/i.test(
      text,
    );
  const hasDirectRequest =
    hasOtpOrCredentialRequest &&
    !/\b(?:never|do not|don't)\s+(?:share|send|enter|tell|confirm|provide)\s+(?:your\s+)?(?:OTP|UPI PIN|ATM PIN|MPIN|PIN|CVV|password|passcode)\b/i.test(
      text,
    );
  if (hasDirectRequest) return false;

  const hasScamTrap =
    /\b(?:digital arrest|arrest warrant|CBI|Customs|KYC expire|account will be blocked|account blocked|collect request|AnyDesk|TeamViewer|QuickSupport|RustDesk|verification deposit|refundable deposit)\b/i.test(
      text,
    );
  if (hasScamTrap) return false;

  return true;
}

export function detectInputKind(text: string, channel?: Channel): InputKind {
  const t = text.trim();
  if (!t) {
    if (channel === 'website') return 'website_screenshot';
    if (channel === 'call') return 'call_transcript';
    if (channel === 'email') return 'email';
    if (channel === 'sms') return 'sms';
    return 'whatsapp_chat';
  }

  if (/^https?:\/\/\S+$/i.test(t) || /^(?:bit\.ly|tinyurl\.com)\/\S+$/i.test(t)) {
    return 'link_only';
  }
  if (
    /\b(?:opened a website|website at|login form|refund form|cashback form|browser|webpage)\b/i.test(
      t,
    ) ||
    channel === 'website'
  ) {
    return 'website_screenshot';
  }
  if (
    /\b(?:UPI collect|collect request|approve the UPI|enter your UPI PIN to receive|upi:\/\/pay)\b/i.test(
      t,
    )
  ) {
    return 'upi_request';
  }
  if (
    /\b(?:work from home|part-time job|earn per day|liking YouTube videos|VIP tasks|registration fee|recruiter)\b/i.test(
      t,
    )
  ) {
    return 'job_offer';
  }
  if (
    /\b(?:digital arrest|stay on the line|stay on video|called pretending|on the call|this is Inspector|WhatsApp video)\b/i.test(
      t,
    ) ||
    channel === 'call'
  ) {
    return 'call_transcript';
  }
  if (channel === 'email' || /\b(?:Dear Customer,|Subject:|Regards,)\b/i.test(t)) {
    return 'email';
  }
  if (channel === 'sms' || /\b(?:A\/c \*+|Avl Bal:|YONO|Dear SBI Customer)\b/i.test(t)) {
    return 'sms';
  }
  if (/\b(?:Instagram|Facebook|sponsored ad|reel)\b/i.test(t)) {
    return 'social_ad';
  }
  return channel === 'whatsapp' ? 'whatsapp_chat' : 'other';
}

export function detectAlreadyActedInText(text: string): boolean {
  return /\b(?:i\s+(?:already\s+)?(?:shared|gave|sent|paid|clicked|entered|transferred|installed|downloaded|approved)|got debited after|money (?:was |got )?(?:deducted|debited|taken)|shared my (?:\d+-digit )?(?:OTP|PIN|CVV|password))\b/i.test(
    text,
  );
}

export function resolveSituation(params: {
  requestedSituation?: Situation;
  text: string;
  inputKind: InputKind;
}): { situation: Situation; mismatchNote?: string } {
  const req = params.requestedSituation ?? 'not_sure';
  const text = params.text.trim();

  if (detectAlreadyActedInText(text)) {
    if (req !== 'already_acted' && req !== 'not_sure') {
      return {
        situation: 'already_acted',
        mismatchNote:
          'You mentioned another step, though it sounds like you already shared details or sent money—so we switched to an urgent recovery plan.',
      };
    }
    return { situation: 'already_acted' };
  }

  if (req === 'already_acted') {
    return { situation: 'already_acted' };
  }

  if (req === 'on_call') {
    if (
      params.inputKind === 'website_screenshot' ||
      params.inputKind === 'link_only'
    ) {
      return {
        situation: 'opened_link',
        mismatchNote:
          'You chose "I\'m on a call right now", though this looks like a link or website—so here is what to do about this website.',
      };
    }
    if (
      (params.inputKind === 'sms' ||
        params.inputKind === 'email' ||
        params.inputKind === 'whatsapp_chat' ||
        params.inputKind === 'job_offer' ||
        params.inputKind === 'upi_request') &&
      !/\b(?:call|stay on the line|WhatsApp video|Inspector|speaking)\b/i.test(text)
    ) {
      return {
        situation: 'got_message',
        mismatchNote:
          'You chose "I\'m on a call right now", though this looks like a written message—so here is what to do with this message.',
      };
    }
    return { situation: 'on_call' };
  }

  if (req === 'opened_link') {
    if (params.inputKind === 'call_transcript') {
      return {
        situation: 'on_call',
        mismatchNote:
          'You chose "I opened a link or website", though this reads like a phone or video call—so here is what to do on this call.',
      };
    }
    return { situation: 'opened_link' };
  }

  if (req === 'got_message') {
    if (
      params.inputKind === 'website_screenshot' ||
      params.inputKind === 'link_only'
    ) {
      return {
        situation: 'opened_link',
        mismatchNote:
          'You chose "I got a message", though it looks like you opened a website or link—so here is what to do about this website.',
      };
    }
    if (
      params.inputKind === 'call_transcript' &&
      /\b(?:stay on the line|stay on video|this is Inspector|WhatsApp video)\b/i.test(
        text,
      )
    ) {
      return {
        situation: 'on_call',
        mismatchNote:
          'You chose "I got a message", though this reads like a live call script—so here is what to do if someone is on the line.',
      };
    }
    return { situation: 'got_message' };
  }

  // Default: not_sure -> infer from inputKind
  if (
    params.inputKind === 'website_screenshot' ||
    params.inputKind === 'link_only'
  ) {
    return { situation: 'opened_link' };
  }
  if (params.inputKind === 'call_transcript') {
    return { situation: 'on_call' };
  }
  return { situation: 'got_message' };
}

function extractSpecifics(text: string): {
  domain?: string;
  sender?: string;
  amount?: string;
} {
  const domainMatch = text.match(
    /(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+\/?[^\s,;)]*)/i,
  );
  const senderMatch = text.match(
    /\b(SBI|HDFC Bank|HDFC|ICICI|Axis|Paytm|PhonePe|Google Pay|India Post|FedEx|Blue Dart|CBI|Mumbai Cyber Crime|Customs|TRAI|Telegram)\b/i,
  );
  const amountMatch = text.match(/\bRs\.?\s*[\d,]+(?:\.\d{1,2})?/i);

  return {
    domain: domainMatch?.[1],
    sender: senderMatch?.[1],
    amount: amountMatch?.[0],
  };
}

export function buildSituationAdvice(params: {
  text: string;
  verdict: Verdict;
  inputKind: InputKind;
  situation: Situation;
  mismatchNote?: string;
}): {
  advice: SituationAdvice;
  sayThis: string | null;
  familyAlert: string | null;
} {
  const { text, verdict, inputKind, situation, mismatchNote } = params;
  const spec = extractSpecifics(text);
  const senderLabel = spec.sender ? `"${spec.sender}"` : 'the sender';
  const domainLabel = spec.domain ? ` (${spec.domain})` : '';
  const amountLabel = spec.amount ? ` (${spec.amount})` : '';

  if (situation === 'already_acted') {
    return {
      advice: {
        headline: 'Act now to limit the damage',
        doNow: [
          'Call 1930 immediately—reporting in the first hour gives the best chance to freeze stolen money.',
          `Call your bank's official number on the back of your card right now to block your card, UPI, and netbanking${amountLabel}.`,
          'Change your banking and email passwords from a clean device, and uninstall any screen-sharing apps like AnyDesk or TeamViewer.',
          'Take screenshots of the chat, caller number, and transaction SMS, then file a complaint at cybercrime.gov.in.',
        ],
        neverDo: [
          'Never pay a "refund fee" or share another OTP with anyone claiming they can reverse the debit.',
          'Never delete the chat messages, call logs, or SMS alerts—keep them as proof.',
          'Never click any follow-up recovery links sent by strangers.',
        ],
        extra: mismatchNote,
      },
      sayThis: null,
      familyAlert:
        'Family alert: Someone tricked me into sharing an OTP or clicking an unsafe link, and I am calling 1930 and my bank now.\nPlease do not share any OTP, PIN, or click unfamiliar links today.\nAlways check with each other by phone before sending money.',
    };
  }

  if (verdict === 'likely_safe') {
    return {
      advice: {
        headline:
          situation === 'opened_link'
            ? 'This site looks safe — how to double-check'
            : 'No scam signs found — how to double-check',
        doNow: [
          `This message${spec.sender ? ` from ${spec.sender}` : ''} looks ordinary and does not ask for your OTP, PIN, or urgent money.`,
          'To double-check, open your official bank or service app directly instead of tapping anything inside a message.',
          spec.amount
            ? `If you did not make the ${spec.amount} payment, call the official number printed on the back of your bank card.`
            : 'Keep your OTP, UPI PIN, and passwords private at all times.',
        ],
        neverDo: [
          'Never share an OTP, ATM PIN, or UPI PIN even if a message looks genuine.',
          'Never call unknown mobile numbers pasted inside random messages.',
          'Never approve a UPI collect request unless you started the payment yourself.',
        ],
        extra: mismatchNote,
      },
      sayThis: null,
      familyAlert: null,
    };
  }

  if (situation === 'on_call' || inputKind === 'call_transcript') {
    return {
      advice: {
        headline: 'What to do on this call',
        doNow: [
          `Hang up right now—real police, CBI, Customs, or banks never conduct a "digital arrest" or demand money${amountLabel} on a call.`,
          `If you want to verify ${senderLabel}, look up the official number on your bank card or a trusted government website yourself and call them back.`,
          'Call a trusted family member immediately and tell them what the caller claimed.',
        ],
        neverDo: [
          'Never stay on a forced WhatsApp or Skype video call because the caller tells you not to hang up.',
          `Never transfer ${spec.amount || 'a "verification deposit"'} or share your OTP, Aadhaar, or bank details on a call.`,
          'Never install AnyDesk, TeamViewer, or QuickSupport when asked by a caller.',
        ],
        extra: mismatchNote,
      },
      sayThis:
        'I am hanging up now. I do not verify details or transfer money on calls, and I will check with my family and bank directly.',
      familyAlert:
        `Family alert: Scammers are calling pretending to be ${spec.sender || 'police or bank officers'} and threatening arrest or account trouble.\nReal officers never ask for money or keep you on video calls.\nHang up right away and call each other before taking any step.`,
    };
  }

  if (situation === 'opened_link' || inputKind === 'website_screenshot' || inputKind === 'link_only') {
    const hasLoginFields = /\b(?:password|pin|cvv|otp|login|netbanking|aadhaar|pan)\b/i.test(
      text,
    );
    const loginExtra = hasLoginFields
      ? 'This page asks for private login or card details—never enter your netbanking password, ATM/UPI PIN, CVV, or OTP on an unverified site.'
      : undefined;
    const extraCombined = [mismatchNote, loginExtra].filter(Boolean).join(' ');

    return {
      advice: {
        headline: 'What to do about this website',
        doNow: [
          `Close the browser tab${domainLabel} right away without tapping anything else on the page.`,
          'Check the exact website address—official Indian banks and payment apps do not use lookalike or shortened domains.',
          'Make sure nothing downloaded or installed on your phone, and clear this page from your browser history.',
          'If you already typed a password, PIN, or OTP on that page, call 1930 and alert your bank immediately.',
        ],
        neverDo: [
          'Never type your netbanking password, UPI PIN, card CVV, or OTP into a page opened from a message.',
          'Never download an APK file or screen-sharing app from a website link.',
          'Never scan a QR code or approve a payment request on a refund page.',
        ],
        extra: extraCombined || undefined,
      },
      sayThis: null,
      familyAlert:
        `Family alert: Watch out for fake websites${domainLabel} pretending to offer refunds or KYC updates.\nClose the page without typing passwords, PINs, or OTPs.\nAlways open the official app directly instead of using links.`,
    };
  }

  if (inputKind === 'upi_request') {
    return {
      advice: {
        headline: 'What to do with this UPI request',
        doNow: [
          `Tap "Decline" or ignore the UPI collect request${amountLabel}—you never enter your UPI PIN to receive money.`,
          'Remember: your UPI PIN is ONLY for sending money out of your account.',
          `Block ${senderLabel} inside your UPI app and do not reply to their chat.`,
        ],
        neverDo: [
          `Never approve a UPI collect request or scan a QR code to "receive" a refund${amountLabel}.`,
          'Never enter your UPI PIN when someone claims they sent money by mistake.',
          'Never stay on the line while a stranger guides you through your payment app.',
        ],
        extra: mismatchNote,
      },
      sayThis: null,
      familyAlert:
        'Family alert: Be careful of "I sent money by mistake" UPI collect requests.\nYou NEVER enter your UPI PIN to receive money—entering your PIN sends money out.\nAlways decline unexpected collect requests.',
    };
  }

  if (inputKind === 'job_offer') {
    return {
      advice: {
        headline: 'What to do with this job offer',
        doNow: [
          `Do not pay any registration, VIP task, or training fee${amountLabel}—genuine employers never charge you to work.`,
          'Look up the company’s official website and careers page yourself instead of trusting Telegram or WhatsApp groups.',
          'Verify any recruiter independently before sharing your Aadhaar, PAN, or bank details.',
        ],
        neverDo: [
          `Never transfer ${spec.amount || 'a refundable fee'} to unlock higher-paying tasks or salary.`,
          'Never trust promises of guaranteed daily pay for liking videos or rating hotels.',
          'Never share bank account logins or KYC documents in random Telegram groups.',
        ],
        extra: mismatchNote,
      },
      sayThis: null,
      familyAlert:
        'Family alert: Fake work-from-home offers on WhatsApp and Telegram are promising easy daily pay for liking videos.\nThey ask for small "registration" or "VIP task" deposits and then trap your money.\nReal jobs never ask you to pay first.',
    };
  }

  // Default: Received a message (SMS / WhatsApp / Email)
  return {
    advice: {
      headline: 'What to do with this message',
      doNow: [
        `Do not reply to ${senderLabel} and do not click any link${domainLabel} inside the message.`,
        'Do not call any phone numbers written inside the message itself.',
        `Open your official ${spec.sender ? `${spec.sender} ` : ''}app directly, or call the official number printed on the back of your bank card to check.`,
        `Report and block ${senderLabel} in your SMS, WhatsApp, or email app.`,
      ],
      neverDo: [
        `Never share your OTP, PIN, PAN, or Aadhaar details through a link${domainLabel}.`,
        `Never rush to pay${amountLabel} just because a message warns your account or parcel will be blocked today.`,
        'Never install apps or forward SMS messages requested by an unknown sender.',
      ],
      extra: mismatchNote,
    },
    sayThis: null,
    familyAlert:
      `Family alert: Be careful of urgent messages pretending to be from ${spec.sender || 'banks or couriers'}${domainLabel}.\nDo not click links or reply—always check inside the official app yourself.\nPause and check with family before taking any action.`,
  };
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeRulesPressure(params: {
  text: string;
  highlights: ScamHighlight[];
  verdict: Verdict;
  situation: Situation;
}): PressureScores {
  const { text, highlights, verdict, situation } = params;
  if (verdict === 'likely_safe' && situation !== 'already_acted') {
    return {
      urgency: 0,
      fear: 0,
      authority: 0,
      secrecy: 0,
      greed: 0,
    };
  }

  let urgency = 0;
  let fear = 0;
  let authority = 0;
  let secrecy = 0;
  let greed = 0;

  for (const h of highlights) {
    switch (h.tactic) {
      case 'urgency':
        urgency += 40;
        break;
      case 'fear':
        fear += 42;
        break;
      case 'authority':
        authority += 44;
        break;
      case 'secrecy':
        secrecy += 46;
        break;
      case 'too_good':
        greed += 48;
        break;
      case 'money_request':
        fear += 18;
        urgency += 15;
        greed += /\b(?:refund|cashback|bonus|prize|reward|lottery|profit)\b/i.test(text)
          ? 36
          : 14;
        break;
      case 'data_request':
        urgency += 24;
        authority += 16;
        break;
    }
  }

  if (/\b(?:urgent|immediately|today|within \d+|right now|expire|last chance)\b/i.test(text)) {
    urgency = Math.max(urgency, 58);
  }
  if (/\b(?:arrest|police|warrant|blocked|freeze|suspended|seized|legal action|jail)\b/i.test(text)) {
    fear = Math.max(fear, 68);
  }
  if (/\b(?:CBI|RBI|TRAI|Customs|Cyber Crime|SBI|HDFC|ICICI|FedEx|Inspector|officer|department|court)\b/i.test(text)) {
    authority = Math.max(authority, 64);
  }
  if (/\b(?:don't tell|do not tell|confidential|secret|stay on the line|stay on video|do not disconnect)\b/i.test(text)) {
    secrecy = Math.max(secrecy, 72);
  }
  if (/\b(?:earn|guaranteed|profit|cashback|prize|lottery|bonus|free|discount|work from home|task)\b/i.test(text)) {
    greed = Math.max(greed, 62);
  }

  return {
    urgency: clampScore(urgency),
    fear: clampScore(fear),
    authority: clampScore(authority),
    secrecy: clampScore(secrecy),
    greed: clampScore(greed),
  };
}

export function buildWhatHappensNext(params: {
  text: string;
  verdict: Verdict;
  inputKind: InputKind;
  situation: Situation;
  topCategory?: string;
}): string[] {
  const { text, verdict, inputKind, situation, topCategory } = params;

  if (verdict === 'likely_safe' && situation !== 'already_acted') {
    return [];
  }

  if (situation === 'already_acted') {
    return [
      'Scammers would likely try extra transfers using the details or app access already shared.',
      'They would likely call again pretending to refund your money for another OTP.',
      'Calling 1930 and blocking your bank card now stops most further losses.',
    ];
  }

  if (
    situation === 'on_call' ||
    inputKind === 'call_transcript' ||
    /\b(?:digital arrest|arrest warrant|CBI|stay on the line)\b/i.test(text)
  ) {
    return [
      'The caller would likely keep you on video so you cannot call family.',
      'They would likely demand a fake verification deposit or Aadhaar and bank details.',
      'Once paid, they would likely invent new charges and demand even more money.',
    ];
  }

  if (
    inputKind === 'job_offer' ||
    topCategory === 'Fake Job / Task Scam' ||
    topCategory === 'Investment Scam'
  ) {
    return [
      'They would likely send a tiny starter payout first to win quick trust.',
      'Next, they would likely ask you to deposit money for higher-paying VIP tasks.',
      'Your deposit would likely freeze while they demand extra fees to release it.',
    ];
  }

  if (inputKind === 'upi_request' || topCategory === 'UPI Collect Scam') {
    return [
      'Entering your UPI PIN would likely send money out of your account immediately.',
      'They would likely claim a glitch happened and push a second collect request.',
      'Once the money leaves your bank, they would likely block your number.',
    ];
  }

  if (
    situation === 'opened_link' ||
    inputKind === 'website_screenshot' ||
    inputKind === 'link_only' ||
    topCategory === 'Fake KYC Alert' ||
    topCategory === 'Lookalike Website'
  ) {
    return [
      'The fake page would likely capture your password, PIN, or card details silently.',
      'Next, it would likely ask for an OTP to finish an unauthorized debit.',
      'Scammers would likely drain funds or take over your account within minutes.',
    ];
  }

  if (topCategory === 'Courier Customs Scam') {
    return [
      'They would likely claim illegal goods were found and demand urgent customs fees.',
      'Paying one fee would likely bring threats of arrest unless more money follows.',
      'They would likely pass you to a fake officer to pressure bigger transfers.',
    ];
  }

  return [
    'Replying would likely mark your number as active for heavier follow-up pressure.',
    'They would likely steer you toward a fake link, OTP share, or transfer.',
    'Sharing small details now would likely lead to bigger demands or account misuse.',
  ];
}

export function buildReadAloudSummary(params: {
  verdict: Verdict;
  scoreReason: string;
  firstDoNow?: string;
  situation: Situation;
}): string {
  const { verdict, scoreReason, firstDoNow, situation } = params;

  const opener =
    situation === 'already_acted'
      ? 'This looks like a likely scam situation where you should act right away to protect your account.'
      : verdict === 'likely_scam'
        ? 'Please pause—this looks like a likely scam.'
        : verdict === 'be_careful'
          ? 'Please be careful with this message.'
          : 'This looks likely safe based on what we checked.';

  const reasonSentence = scoreReason
    ? scoreReason.replace(/\.+$/, '') + '.'
    : 'Always verify unexpected requests through an official app or trusted number.';

  const actionSentence =
    verdict === 'likely_safe' && situation !== 'already_acted'
      ? 'To double-check, open your official app directly and never share your OTP or PIN with anyone.'
      : firstDoNow
        ? `First step: ${firstDoNow.charAt(0).toLowerCase()}${firstDoNow.slice(1).replace(/\.+$/, '')}.`
        : 'Never share your OTP, PIN, or passwords with anyone.';

  return `${opener} ${reasonSentence} ${actionSentence}`;
}

export function runRulesEngine(
  rawText: string,
  channel?: Channel,
  requestedSituation?: Situation,
): AnalyzeResponse {
  const text = rawText.trim();
  const highlights: ScamHighlight[] = [];
  const seenPhrases = new Set<string>();
  const categories = new Map<string, number>();
  let totalWeight = 0;

  for (const rule of RULE_PATTERNS) {
    rule.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(text)) !== null) {
      const phrase = match[0];
      if (!phrase || !text.includes(phrase)) continue;

      if (rule.ignoreIfPrecededBy) {
        const before = text.slice(Math.max(0, match.index - 28), match.index);
        if (rule.ignoreIfPrecededBy.test(before)) {
          continue;
        }
      }

      const key = phrase.toLowerCase();
      if (!seenPhrases.has(key)) {
        seenPhrases.add(key);
        highlights.push({
          phrase,
          tactic: rule.tactic,
          why: rule.why,
        });
        totalWeight += rule.weight;
        categories.set(
          rule.category,
          (categories.get(rule.category) ?? 0) + rule.weight,
        );
      }

      if (highlights.length >= 10) break;
    }
    if (highlights.length >= 10) break;
  }

  let safeMatches = 0;
  for (const safeRegex of SAFE_INDICATORS) {
    if (safeRegex.test(text)) safeMatches += 1;
  }

  if (safeMatches >= 2 && totalWeight <= 20) {
    totalWeight = Math.max(4, totalWeight - 12);
  } else if (safeMatches >= 1 && totalWeight === 0) {
    totalWeight = 6;
  }

  if (!text) {
    totalWeight = 35;
  } else if (totalWeight === 0 && safeMatches === 0) {
    totalWeight = channel === 'call' ? 22 : 14;
  }

  let riskScore = Math.max(4, Math.min(98, Math.round(totalWeight)));
  if (isGenuineBankAlertWithoutOtpOrLink(text)) {
    riskScore = Math.min(riskScore, 35);
  }

  const inputKind = detectInputKind(text, channel);
  const { situation, mismatchNote } = resolveSituation({
    requestedSituation,
    text,
    inputKind,
  });

  if (situation === 'already_acted' && riskScore < 70 && text) {
    // User already shared OTP / lost money; ensure urgency reflects the incident
    riskScore = Math.max(riskScore, 75);
  }

  const verdict = scoreToVerdict(riskScore);
  const sortedCategories = [...categories.entries()].sort(
    (a, b) => b[1] - a[1],
  );
  const topCategory = sortedCategories[0]?.[0];

  const { advice, sayThis, familyAlert } = buildSituationAdvice({
    text,
    verdict,
    inputKind,
    situation,
    mismatchNote,
  });

  const pressure = computeRulesPressure({
    text,
    highlights,
    verdict,
    situation,
  });
  const whatHappensNext = buildWhatHappensNext({
    text,
    verdict,
    inputKind,
    situation,
    topCategory,
  });

  if (verdict === 'likely_scam') {
    const scamType =
      situation === 'already_acted'
        ? 'Urgent Recovery Needed'
        : topCategory || 'Likely Financial or Impersonation Scam';
    const scoreReason = `Detected ${highlights.length} high-risk scam phrase${highlights.length === 1 ? '' : 's'} involving pressure, authority threats, or unsafe requests.`;
    return {
      verdict,
      riskScore,
      scoreReason,
      scamType,
      summary:
        situation === 'already_acted'
          ? 'It sounds like details or money may already have been shared on a likely scam. Stay calm and follow the recovery steps right away.'
          : 'This looks like a likely scam using pressure, fear, or unsafe requests. Please pause and do not click, reply, share details, or pay.',
      inputKind,
      situation,
      highlights,
      advice,
      sayThis,
      familyAlert,
      pressure,
      whatHappensNext,
      readAloud: buildReadAloudSummary({
        verdict,
        scoreReason,
        firstDoNow: advice.doNow[0],
        situation,
      }),
    };
  }

  if (verdict === 'be_careful') {
    const scamType =
      topCategory ||
      (text ? 'Unclear Message — Needs Verification' : 'Screenshot Review Needed');
    const scoreReason = text
      ? 'Found warning cues or urgent wording that should be verified directly through an official app.'
      : 'No text was extracted to verify automatically, so stay cautious and verify the sender directly.';
    return {
      verdict,
      riskScore,
      scoreReason,
      scamType,
      summary: text
        ? 'This has some warning signs or unclear requests. It is safer to verify through an official app or trusted number before taking any action.'
        : 'Only an image was provided without text rules matching. Please verify the sender carefully before taking any action.',
      inputKind,
      situation,
      highlights,
      advice,
      sayThis,
      familyAlert,
      pressure,
      whatHappensNext,
      readAloud: buildReadAloudSummary({
        verdict,
        scoreReason,
        firstDoNow: advice.doNow[0],
        situation,
      }),
    };
  }

  const safeScoreReason =
    safeMatches >= 1
      ? 'Looks like a standard bank alert with no links or requests for your OTP, PIN, or money.'
      : 'No common Indian scam phrases, suspicious links, or credential requests were found.';

  return {
    verdict: 'likely_safe',
    riskScore,
    scoreReason: safeScoreReason,
    scamType:
      safeMatches >= 1 ? 'Likely Genuine Alert' : 'No Common Scam Signs Found',
    summary:
      'This looks likely safe and does not show common Indian scam pressure tactics. Still, stay cautious if anything feels unexpected.',
    inputKind,
    situation,
    highlights,
    advice,
    sayThis,
    familyAlert,
    pressure,
    whatHappensNext,
    readAloud: buildReadAloudSummary({
      verdict: 'likely_safe',
      scoreReason: safeScoreReason,
      firstDoNow: advice.doNow[0],
      situation,
    }),
  };
}
