import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HeartHandshake,
  Info,
  PhoneCall,
  RotateCcw,
  Share2,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  AnalyzeResponse,
  ScamHighlight,
  Tactic,
  Verdict,
} from '../../shared/types.ts';
import { LiquidGlassButton, LiquidGlassLink } from './LiquidGlass.tsx';
import { PressureRadar } from './PressureRadar.tsx';
import { TiltCard } from './TiltCard.tsx';
import { ScrollReveal } from './ScrollReveal.tsx';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface ResultViewProps {
  result: AnalyzeResponse;
  analyzedText: string;
  onCheckAnother: () => void;
  parentMode?: boolean;
}

const TACTIC_META: Record<Tactic, { label: string; colorClass: string }> = {
  urgency: {
    label: 'Urgency',
    colorClass: 'text-amber-200',
  },
  authority: {
    label: 'Fake Authority',
    colorClass: 'text-orange-200',
  },
  secrecy: {
    label: 'Secrecy',
    colorClass: 'text-purple-200',
  },
  fear: {
    label: 'Fear & Threat',
    colorClass: 'text-rose-200',
  },
  money_request: {
    label: 'Money Request',
    colorClass: 'text-rose-200',
  },
  data_request: {
    label: 'OTP / Link Trap',
    colorClass: 'text-sky-200',
  },
  too_good: {
    label: 'Too Good To Be True',
    colorClass: 'text-amber-200',
  },
};

const VERDICT_CONFIG: Record<
  Verdict,
  {
    title: string;
    stroke: string;
    textColor: string;
    borderColor: string;
    surfaceBg: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  likely_scam: {
    title: 'Likely Scam',
    stroke: '#FB7185',
    textColor: 'text-rose-300',
    borderColor: 'border-rose-400/35',
    surfaceBg: 'bg-rose-950/25',
    icon: ShieldAlert,
  },
  be_careful: {
    title: 'Be Careful',
    stroke: '#FBBF24',
    textColor: 'text-amber-300',
    borderColor: 'border-amber-400/35',
    surfaceBg: 'bg-amber-950/20',
    icon: AlertTriangle,
  },
  likely_safe: {
    title: 'Looks Safe',
    stroke: '#34D399',
    textColor: 'text-emerald-300',
    borderColor: 'border-emerald-400/35',
    surfaceBg: 'bg-emerald-950/20',
    icon: CheckCircle2,
  },
};

interface TextSegment {
  text: string;
  highlight?: ScamHighlight;
  highlightIndex?: number;
}

function segmentTextWithHighlights(
  source: string,
  highlights: ScamHighlight[],
): TextSegment[] {
  if (!source || highlights.length === 0) {
    return source ? [{ text: source }] : [];
  }

  const matches: Array<{
    start: number;
    end: number;
    highlight: ScamHighlight;
    index: number;
  }> = [];

  highlights.forEach((h, index) => {
    if (!h.phrase) return;
    const pos = source.indexOf(h.phrase);
    if (pos !== -1) {
      matches.push({
        start: pos,
        end: pos + h.phrase.length,
        highlight: h,
        index,
      });
    }
  });

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: typeof matches = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start >= cursor) {
      nonOverlapping.push(m);
      cursor = m.end;
    }
  }

  const segments: TextSegment[] = [];
  let pos = 0;
  for (const m of nonOverlapping) {
    if (m.start > pos) {
      segments.push({ text: source.slice(pos, m.start) });
    }
    segments.push({
      text: source.slice(m.start, m.end),
      highlight: m.highlight,
      highlightIndex: m.index,
    });
    pos = m.end;
  }
  if (pos < source.length) {
    segments.push({ text: source.slice(pos) });
  }
  return segments;
}

export function ResultView({
  result,
  analyzedText,
  onCheckAnother,
  parentMode = false,
}: ResultViewProps) {
  const { allowRichMotion, allowCountUp } = useMotionConfig();
  const [selectedHighlightIdx, setSelectedHighlightIdx] = useState<number>(0);
  const [copiedSayThis, setCopiedSayThis] = useState(false);
  const [copiedFamily, setCopiedFamily] = useState(false);
  const [animatedScore, setAnimatedScore] = useState(0);
  const [displayRisk, setDisplayRisk] = useState(result.riskScore);
  const [displaySafety, setDisplaySafety] = useState(100 - result.riskScore);
  const [resultMountKey, setResultMountKey] = useState(0);
  const [timelineReady, setTimelineReady] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const speakSummary = useCallback(() => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;
    synth.cancel();

    const spokenText =
      result.readAloud ||
      `${result.scamType}. ${result.summary} ${result.advice.doNow[0] ?? ''}`;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = 'en-IN';
    utterance.rate = 0.9;

    const voices = synth.getVoices();
    const enInVoice =
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (enInVoice) {
      utterance.voice = enInVoice;
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    synth.speak(utterance);
  }, [result, speechSupported]);

  useEffect(() => {
    setSelectedHighlightIdx(0);
    setCopiedSayThis(false);
    setCopiedFamily(false);
    setResultMountKey((k) => k + 1);
    setTimelineReady(false);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);

    if (parentMode && speechSupported) {
      speakSummary();
    }

    const targetRisk = Math.max(0, Math.min(100, result.riskScore));
    const targetSafety = 100 - targetRisk;

    if (!allowCountUp && !allowRichMotion) {
      setAnimatedScore(targetRisk);
      setDisplayRisk(targetRisk);
      setDisplaySafety(targetSafety);
      setTimelineReady(true);
      return;
    }

    let frame = 0;
    let countRaf = 0;
    let timelineTimer = 0;

    if (allowRichMotion) {
      setAnimatedScore(0);
      frame = requestAnimationFrame(() => {
        setAnimatedScore(targetRisk);
      });
      timelineTimer = window.setTimeout(() => {
        setTimelineReady(true);
      }, 60);
    } else {
      setAnimatedScore(targetRisk);
      setTimelineReady(true);
    }

    if (allowCountUp) {
      setDisplayRisk(0);
      setDisplaySafety(0);
      const duration = 1000;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayRisk(Math.round(targetRisk * eased));
        setDisplaySafety(Math.round(targetSafety * eased));
        if (t < 1) {
          countRaf = requestAnimationFrame(tick);
        }
      };
      countRaf = requestAnimationFrame(tick);
    } else {
      setDisplayRisk(targetRisk);
      setDisplaySafety(targetSafety);
    }

    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (countRaf) cancelAnimationFrame(countRaf);
      if (timelineTimer) window.clearTimeout(timelineTimer);
    };
  }, [
    result,
    parentMode,
    speechSupported,
    speakSummary,
    allowCountUp,
    allowRichMotion,
  ]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleReadAloud = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    speakSummary();
  };

  const verdictStyle = VERDICT_CONFIG[result.verdict];
  const VerdictIcon = verdictStyle.icon;

  // Semi-circle arc geometry & needle angle (-90deg to +90deg)
  const radius = 64;
  const circumference = Math.PI * radius;
  const clampedAnimated = Math.max(0, Math.min(100, animatedScore));
  const dashOffset = circumference - (circumference * clampedAnimated) / 100;
  const needleAngle = -90 + (clampedAnimated / 100) * 180;

  const segments = useMemo(
    () => segmentTextWithHighlights(analyzedText, result.highlights),
    [analyzedText, result.highlights],
  );

  const activeHighlight =
    result.highlights[selectedHighlightIdx] ?? result.highlights[0] ?? null;

  const handleCopy = async (
    value: string,
    setFlag: React.Dispatch<React.SetStateAction<boolean>>,
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setFlag(true);
      setTimeout(() => setFlag(false), 2400);
    } catch {
      // Fallback noop if clipboard blocked
    }
  };

  const isUrgentRecovery = result.situation === 'already_acted';
  const whatsappShareUrl = result.familyAlert
    ? `https://wa.me/?text=${encodeURIComponent(result.familyAlert)}`
    : '';

  // Parent Mode: only verdict, 3 key actions, Read it to me, and Call 1930
  if (parentMode) {
    const threeActions = result.advice.doNow.slice(0, 3);
    return (
      <section
        aria-live="polite"
        aria-label="Simple safety result"
        className="mx-auto w-full max-w-[1160px] px-4 pb-20 sm:px-6"
      >
        <TiltCard
          key={`parent-verdict-${resultMountKey}`}
          className={`glass-panel animate-simple-fade rounded-[28px] border p-6 sm:p-8 ${verdictStyle.borderColor} ${verdictStyle.surfaceBg}`}
        >
          <div className="inline-flex items-center gap-3">
            <VerdictIcon
              className={`h-9 w-9 shrink-0 ${verdictStyle.textColor}`}
              aria-hidden="true"
            />
            <h3
              className={`text-3xl font-bold tracking-tight sm:text-4xl ${verdictStyle.textColor}`}
            >
              {verdictStyle.title}
            </h3>
          </div>

          <p className="mt-2 text-2xl font-semibold text-white">
            {result.scamType}
          </p>

          <div className="mt-4 flex flex-wrap gap-5 text-xl font-bold tabular-nums">
            <span className={verdictStyle.textColor}>
              Scam risk: {result.riskScore}%
            </span>
            <span className="text-zinc-200">
              Safety: {100 - result.riskScore}%
            </span>
          </div>

          <p className="mt-4 text-[18px] leading-relaxed text-zinc-100">
            {result.summary}
          </p>

          {result.scoreReason && (
            <p className="mt-2 text-[17px] leading-relaxed text-zinc-300">
              {result.scoreReason}
            </p>
          )}
        </TiltCard>

        {/* 3 Key Actions */}
        {threeActions.length > 0 && (
          <TiltCard className="glass-panel animate-simple-fade mt-6 rounded-[28px] p-6 sm:p-8">
            <h4
              className={`text-2xl font-bold ${
                isUrgentRecovery ? 'text-rose-200' : 'text-emerald-300'
              }`}
            >
              3 things to do now
            </h4>
            <ul className="mt-5 space-y-4">
              {threeActions.map((step, i) => (
                <li
                  key={`parent-do-${i}`}
                  className="flex items-start gap-3 text-[18px] leading-relaxed text-white"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[16px] font-bold tabular-nums ${
                      isUrgentRecovery
                        ? 'border-rose-400/45 bg-rose-500/20 text-rose-200'
                        : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </TiltCard>
        )}

        {/* Read it to me + Call 1930 */}
        <div className="mt-6 flex flex-wrap gap-4">
          {speechSupported && (
            <LiquidGlassButton
              variant={isSpeaking ? 'active' : 'default'}
              onClick={handleToggleReadAloud}
              aria-pressed={isSpeaking}
              className="px-7"
            >
              {isSpeaking ? (
                <>
                  <Square className="h-5 w-5 text-rose-300" aria-hidden="true" />
                  <span>Stop reading</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-5 w-5 text-blue-300" aria-hidden="true" />
                  <span>Read it to me</span>
                </>
              )}
            </LiquidGlassButton>
          )}

          <LiquidGlassLink variant="blue" href="tel:1930" className="px-7">
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>Call 1930</span>
          </LiquidGlassLink>
        </div>
      </section>
    );
  }

  const verdictCard = (
    <TiltCard
      key={`verdict-${resultMountKey}`}
      className={`glass-panel rounded-[28px] border p-6 sm:p-8 ${verdictStyle.borderColor} ${verdictStyle.surfaceBg} ${
        allowRichMotion ? 'animate-verdict-swing' : 'animate-simple-fade'
      }`}
    >
      <div className="flex flex-col items-start gap-8 md:flex-row md:items-center md:justify-between">
        <div className="flex-1">
          <div className="inline-flex items-center gap-3">
            <VerdictIcon
              className={`h-8 w-8 shrink-0 ${verdictStyle.textColor}`}
              aria-hidden="true"
            />
            <h3
              className={`text-3xl font-bold tracking-tight sm:text-4xl ${verdictStyle.textColor}`}
            >
              {verdictStyle.title}
            </h3>
          </div>

          <p className="mt-2 text-[19px] font-semibold text-white">
            {result.scamType}
          </p>
          <p className="mt-3 max-w-2xl text-[18px] leading-relaxed text-zinc-200">
            {result.summary}
          </p>
        </div>

        {/* Animated Risk Gauge (springy overshoot needle + 1s count-up) */}
        <div className="flex w-full max-w-[280px] shrink-0 flex-col items-center self-center rounded-3xl border border-white/22 bg-[#030A22]/65 px-6 py-5">
          <svg
            width="164"
            height="96"
            viewBox="0 0 164 96"
            aria-label={`Scam risk ${result.riskScore} percent, Safety ${100 - result.riskScore} percent`}
          >
            <path
              d="M 18 82 A 64 64 0 0 1 146 82"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 18 82 A 64 64 0 0 1 146 82"
              fill="none"
              stroke={verdictStyle.stroke}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: allowRichMotion
                  ? 'stroke-dashoffset 950ms cubic-bezier(0.34, 1.56, 0.64, 1)'
                  : 'none',
              }}
            />
            {/* Gauge needle pivoting from arc center (82, 82) with springy overshoot */}
            <g
              style={{
                transform: `rotate(${needleAngle}deg)`,
                transformOrigin: '82px 82px',
                transition: allowRichMotion
                  ? 'transform 950ms cubic-bezier(0.34, 1.56, 0.64, 1)'
                  : 'none',
              }}
            >
              <polygon
                points="82,25 78.5,37 85.5,37"
                fill="#FFFFFF"
                opacity="0.95"
              />
            </g>
            <text
              x="82"
              y="74"
              textAnchor="middle"
              className="fill-white text-3xl font-bold"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {displayRisk}%
            </text>
          </svg>

          <div className="mt-2 flex w-full items-center justify-between gap-3 border-t border-white/12 pt-3 text-[16px] font-semibold tabular-nums">
            <span className={verdictStyle.textColor}>
              Scam risk: {displayRisk}%
            </span>
            <span className="text-zinc-200">Safety: {displaySafety}%</span>
          </div>

          {result.scoreReason && (
            <p className="mt-3 text-center text-[15px] leading-snug text-zinc-200">
              {result.scoreReason}
            </p>
          )}

          <p className="mt-2 text-center text-[14px] text-zinc-400">
            This is an estimate, not a guarantee.
          </p>
        </div>
      </div>
    </TiltCard>
  );

  const adviceCard = (
    <div className="mt-6">
      {result.advice.extra && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-400/30 bg-blue-950/25 px-5 py-4 text-[17px] leading-relaxed text-blue-100">
          <Info className="mt-1 h-5 w-5 shrink-0 text-blue-300" aria-hidden="true" />
          <p>{result.advice.extra}</p>
        </div>
      )}

      {(result.advice.doNow.length > 0 || result.advice.neverDo.length > 0) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {result.advice.doNow.length > 0 && (
            <ScrollReveal delayMs={0} className="h-full">
              <TiltCard
                className={`glass-panel h-full rounded-[28px] p-6 sm:p-8 ${
                  isUrgentRecovery ? 'border-rose-400/40 bg-rose-950/25' : ''
                }`}
              >
                <h4
                  className={`text-2xl font-bold ${
                    isUrgentRecovery ? 'text-rose-200' : 'text-emerald-300'
                  }`}
                >
                  {result.advice.headline}
                </h4>
                <ul className="mt-4 space-y-4">
                  {result.advice.doNow.map((step, i) => (
                    <li
                      key={`do-${i}`}
                      className="flex items-start gap-3 text-[18px] leading-relaxed text-zinc-100"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[15px] font-semibold tabular-nums ${
                          isUrgentRecovery
                            ? 'border-rose-400/45 bg-rose-500/20 text-rose-200'
                            : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>

                {isUrgentRecovery && (
                  <div className="mt-6 flex flex-wrap gap-3">
                    <LiquidGlassLink variant="blue" href="tel:1930">
                      <PhoneCall className="h-5 w-5" aria-hidden="true" />
                      <span>Call 1930 now</span>
                    </LiquidGlassLink>
                    <LiquidGlassLink
                      variant="default"
                      href="https://cybercrime.gov.in"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>cybercrime.gov.in</span>
                      <ExternalLink className="h-5 w-5" aria-hidden="true" />
                    </LiquidGlassLink>
                  </div>
                )}
              </TiltCard>
            </ScrollReveal>
          )}

          {result.advice.neverDo.length > 0 && (
            <ScrollReveal delayMs={80} className="h-full">
              <TiltCard className="glass-panel h-full rounded-[28px] p-6 sm:p-8">
                <h4 className="text-2xl font-bold text-rose-300">
                  Never do this
                </h4>
                <ul className="mt-4 space-y-4">
                  {result.advice.neverDo.map((rule, i) => (
                    <li
                      key={`never-${i}`}
                      className="flex items-start gap-3 text-[18px] leading-relaxed text-zinc-100"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20 text-[15px] font-semibold text-rose-200 tabular-nums"
                      >
                        {i + 1}
                      </span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </TiltCard>
            </ScrollReveal>
          )}
        </div>
      )}
    </div>
  );

  return (
    <section
      aria-live="polite"
      aria-label="Message safety check result"
      className="mx-auto w-full max-w-[1160px] px-4 pb-16 sm:px-6"
    >
      {result.limited && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-950/25 px-5 py-4 text-[17px] text-amber-100">
          <Info className="mt-1 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
          <p>
            Checked with built-in Indian scam rules because deeper AI review was
            unavailable or took too long. When unsure, always pause and verify.
          </p>
        </div>
      )}

      {/* Urgent recovery card goes FIRST when someone already clicked, shared details, or paid */}
      {isUrgentRecovery && <div className="mb-6">{adviceCard}</div>}

      {/* 1. Verdict Card with risk %, safety %, gauge, scam type, summary, scoreReason */}
      {verdictCard}

      {/* 2. Advice Card for the real situation (when not already shown at top) */}
      {!isUrgentRecovery && adviceCard}

      {/* Highlighted-phrase view of the original text */}
      {analyzedText && result.highlights.length > 0 && (
        <ScrollReveal delayMs={80}>
          <TiltCard className="glass-panel mt-6 rounded-[28px] p-6 sm:p-8">
            <h4 className="text-2xl font-bold text-white">
              Warning phrases spotted in this message
            </h4>
            <p className="mt-1 text-[17px] text-zinc-300">
              Tap any highlighted phrase or tactic button below to see why it is
              risky.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              {result.highlights.map((item, idx) => {
                const meta = TACTIC_META[item.tactic];
                const isActive = idx === selectedHighlightIdx;
                return (
                  <LiquidGlassButton
                    key={`${item.phrase}-${idx}`}
                    variant={isActive ? 'active' : 'default'}
                    onClick={() => setSelectedHighlightIdx(idx)}
                    aria-pressed={isActive}
                    className="px-5 text-[16px]"
                  >
                    <span className={meta.colorClass}>{meta.label}:</span>
                    <span className="max-w-[200px] truncate text-white">
                      “{item.phrase}”
                    </span>
                  </LiquidGlassButton>
                );
              })}
            </div>

            <div className="mt-6 rounded-2xl border border-white/22 bg-[#030A22]/70 p-5 text-[18px] leading-[1.75] text-zinc-100">
              {segments.map((seg, i) =>
                seg.highlight && seg.highlightIndex !== undefined ? (
                  <button
                    key={`${seg.text}-${i}`}
                    type="button"
                    onClick={() =>
                      setSelectedHighlightIdx(seg.highlightIndex as number)
                    }
                    className={`mx-0.5 inline cursor-pointer rounded-lg px-1.5 py-0.5 text-left underline decoration-2 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                      seg.highlightIndex === selectedHighlightIdx
                        ? 'bg-rose-500/35 text-white decoration-rose-300'
                        : 'bg-amber-400/20 text-amber-100 decoration-amber-300 hover:bg-amber-400/30'
                    }`}
                  >
                    {seg.text}
                  </button>
                ) : (
                  <span key={`plain-${i}`}>{seg.text}</span>
                ),
              )}
            </div>

            {activeHighlight && (
              <div className="mt-4 rounded-2xl border border-white/15 bg-white/[0.05] p-5">
                <p className="text-[16px] font-semibold text-zinc-300">
                  {TACTIC_META[activeHighlight.tactic].label} · “
                  {activeHighlight.phrase}”
                </p>
                <p className="mt-1.5 text-[18px] leading-relaxed text-white">
                  {activeHighlight.why}
                </p>
              </div>
            )}
          </TiltCard>
        </ScrollReveal>
      )}

      {/* Optional call script for live calls */}
      {result.sayThis && (
        <ScrollReveal delayMs={80}>
          <TiltCard className="glass-panel mt-6 rounded-[28px] p-6 sm:p-8">
            <h4 className="text-2xl font-bold text-white">
              Say this to the caller
            </h4>
            <p className="mt-4 rounded-2xl border border-white/22 bg-[#030A22]/65 p-4 text-[18px] leading-relaxed text-zinc-100">
              “{result.sayThis}”
            </p>
            <div className="mt-5">
              <LiquidGlassButton
                variant="default"
                onClick={() => handleCopy(result.sayThis!, setCopiedSayThis)}
              >
                {copiedSayThis ? (
                  <>
                    <Check className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5" aria-hidden="true" />
                    <span>Copy script</span>
                  </>
                )}
              </LiquidGlassButton>
            </div>
          </TiltCard>
        </ScrollReveal>
      )}

      {/* 3. "How they pressure you": animated SVG radar chart */}
      <ScrollReveal delayMs={160} className="mt-6">
        <PressureRadar pressure={result.pressure} verdict={result.verdict} />
      </ScrollReveal>

      {/* 4. "If you had replied...": 3-step timeline (hidden for safe messages) */}
      {result.whatHappensNext.length > 0 && (
        <ScrollReveal delayMs={160}>
          <TiltCard className="glass-panel mt-6 rounded-[28px] p-6 sm:p-8">
            <h4 className="text-2xl font-bold text-white">
              If you had replied...
            </h4>
            <p className="mt-1 text-[16px] text-zinc-400">
              How this exact scam would likely unfold if you went along with it
            </p>

            <ol className="mt-6 space-y-0">
              {result.whatHappensNext.map((step, idx) => {
                const isLast = idx === result.whatHappensNext.length - 1;
                const badgeStyle =
                  idx === 0
                    ? 'border-amber-400/55 bg-amber-500/20 text-amber-200'
                    : idx === 1
                      ? 'border-orange-400/55 bg-orange-500/20 text-orange-200'
                      : 'border-rose-400/60 bg-rose-500/25 text-rose-200';
                const lineStyle =
                  idx === 0
                    ? 'from-amber-400/60 to-orange-400/60'
                    : 'from-orange-400/60 to-rose-400/60';

                const stepVisible = !allowRichMotion || timelineReady;

                return (
                  <li
                    key={`next-${resultMountKey}-${idx}`}
                    className="relative flex gap-4"
                    style={{
                      opacity: stepVisible ? 1 : 0,
                      transform: allowRichMotion
                        ? stepVisible
                          ? 'translate3d(0, 0, 0)'
                          : 'translate3d(0, -14px, 0)'
                        : 'none',
                      transition: allowRichMotion
                        ? `opacity 460ms ease ${idx * 160}ms, transform 520ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 160}ms`
                        : 'none',
                    }}
                  >
                    <div className="flex flex-col items-center">
                      <span
                        aria-hidden="true"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[15px] font-bold tabular-nums ${badgeStyle}`}
                      >
                        {idx + 1}
                      </span>
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className={`my-1.5 w-0.5 flex-1 rounded-full bg-gradient-to-b ${lineStyle}`}
                          style={{
                            transformOrigin: 'top',
                            transform: allowRichMotion
                              ? stepVisible
                                ? 'scaleY(1)'
                                : 'scaleY(0)'
                              : 'none',
                            transition: allowRichMotion
                              ? `transform 420ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 160 + 130}ms`
                              : 'none',
                          }}
                        />
                      )}
                    </div>
                    <p
                      className={`text-[18px] leading-relaxed text-zinc-100 ${
                        isLast ? 'pt-0.5' : 'pt-0.5 pb-6'
                      }`}
                    >
                      {step}
                    </p>
                  </li>
                );
              })}
            </ol>
          </TiltCard>
        </ScrollReveal>
      )}

      {/* 5. Buttons row: "Read it to me", "Warn your family" (copy + wa.me), "Check another" */}
      <ScrollReveal delayMs={80}>
        <TiltCard className="glass-panel mt-6 rounded-[28px] p-6 sm:p-8">
          {result.familyAlert && (
            <div className="mb-6">
              <div className="flex items-center gap-2.5">
                <HeartHandshake
                  className="h-6 w-6 text-blue-300"
                  aria-hidden="true"
                />
                <h4 className="text-xl font-bold text-white">
                  Warn your family
                </h4>
              </div>
              <p className="mt-3 whitespace-pre-line rounded-2xl border border-white/22 bg-[#030A22]/65 p-4 text-[17px] leading-relaxed text-zinc-100">
                {result.familyAlert}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {speechSupported && (
              <LiquidGlassButton
                variant={isSpeaking ? 'active' : 'default'}
                onClick={handleToggleReadAloud}
                aria-pressed={isSpeaking}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-4 w-4 text-rose-300" aria-hidden="true" />
                    <span>Stop reading</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5 text-blue-300" aria-hidden="true" />
                    <span>Read it to me</span>
                  </>
                )}
              </LiquidGlassButton>
            )}

            {result.familyAlert && (
              <>
                <LiquidGlassButton
                  variant="default"
                  onClick={() => handleCopy(result.familyAlert!, setCopiedFamily)}
                >
                  {copiedFamily ? (
                    <>
                      <Check
                        className="h-5 w-5 text-emerald-300"
                        aria-hidden="true"
                      />
                      <span>Copied warning</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-5 w-5" aria-hidden="true" />
                      <span>Warn your family (Copy)</span>
                    </>
                  )}
                </LiquidGlassButton>

                <LiquidGlassLink
                  variant="blue"
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Share2 className="h-5 w-5" aria-hidden="true" />
                  <span>Share on WhatsApp</span>
                </LiquidGlassLink>
              </>
            )}

            <LiquidGlassButton variant="dark" onClick={onCheckAnother}>
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span>Check another</span>
            </LiquidGlassButton>
          </div>
        </TiltCard>
      </ScrollReveal>
    </section>
  );
}
