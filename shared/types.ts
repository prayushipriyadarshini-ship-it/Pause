export type Channel = 'sms' | 'whatsapp' | 'call' | 'email' | 'website';

export type Situation =
  | 'not_sure'
  | 'got_message'
  | 'on_call'
  | 'opened_link'
  | 'already_acted';

export type InputKind =
  | 'sms'
  | 'whatsapp_chat'
  | 'email'
  | 'call_transcript'
  | 'website_screenshot'
  | 'link_only'
  | 'upi_request'
  | 'job_offer'
  | 'social_ad'
  | 'other';

export type Tactic =
  | 'urgency'
  | 'authority'
  | 'secrecy'
  | 'fear'
  | 'money_request'
  | 'data_request'
  | 'too_good';

export type Verdict = 'likely_scam' | 'be_careful' | 'likely_safe';

export interface ScamHighlight {
  phrase: string;
  tactic: Tactic;
  why: string;
}

export interface SituationAdvice {
  headline: string;
  doNow: string[];
  neverDo: string[];
  extra?: string;
}

export interface AnalyzeRequest {
  text?: string;
  imageBase64?: string;
  mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
  channel?: Channel;
  situation?: Situation;
}

export interface PressureScores {
  urgency: number;
  fear: number;
  authority: number;
  secrecy: number;
  greed: number;
}

export interface AnalyzeResponse {
  verdict: Verdict;
  riskScore: number;
  scoreReason: string;
  scamType: string;
  summary: string;
  inputKind: InputKind;
  situation: Situation;
  highlights: ScamHighlight[];
  advice: SituationAdvice;
  sayThis: string | null;
  familyAlert: string | null;
  pressure: PressureScores;
  whatHappensNext: string[];
  readAloud: string;
  extractedText?: string;
  limited?: boolean;
}

export interface SampleMessage {
  id: string;
  title: string;
  subtitle: string;
  channel: Channel;
  inputKind: InputKind;
  situation: Situation;
  text: string;
}

export type DojoScenarioId =
  | 'digital_arrest'
  | 'fake_kyc'
  | 'courier_parcel'
  | 'relative_trouble';

export type DojoTactic =
  | 'urgency'
  | 'authority'
  | 'secrecy'
  | 'fear'
  | 'greed'
  | 'isolation';

export type DojoOutcome = 'safe' | 'fooled' | 'ongoing';

export interface DojoHistoryItem {
  role: 'scammer' | 'user';
  text: string;
}

export interface DojoTurnRequest {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  userMessage: string;
  currentSafetyScore?: number;
}

export interface DojoTurnResponse {
  scammerMessage: string;
  tacticUsed: DojoTactic;
  safetyScore: number;
  ended: boolean;
  outcome: DojoOutcome;
}

export interface DojoDebriefRequest {
  scenario: DojoScenarioId;
  history: DojoHistoryItem[];
  finalScore?: number;
  outcome?: 'safe' | 'fooled';
}

export interface DojoDebriefResponse {
  finalScore: number;
  outcome: 'safe' | 'fooled';
  dangerMoment: string;
  whatScammerDid: string[];
  saferResponse: string;
  keyLesson: string;
}

