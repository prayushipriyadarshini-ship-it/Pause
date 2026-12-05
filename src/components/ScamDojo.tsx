import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  PhoneOff,
  RotateCcw,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  DojoDebriefResponse,
  DojoHistoryItem,
  DojoScenarioId,
  DojoTactic,
  DojoTurnResponse,
} from '../../shared/types.ts';
import { LiquidGlassButton } from './LiquidGlass.tsx';
import { TiltCard } from './TiltCard.tsx';
import { ScrollReveal } from './ScrollReveal.tsx';

interface ScamDojoProps {
  onClose?: () => void;
}

interface ScenarioCardMeta {
  id: DojoScenarioId;
  title: string;
  emoji: string;
}

const DOJO_SCENARIOS: ScenarioCardMeta[] = [
  { id: 'digital_arrest', title: 'Digital arrest call', emoji: '🚨' },
  { id: 'fake_kyc', title: 'Fake KYC message', emoji: '🏦' },
  { id: 'courier_parcel', title: 'Courier parcel', emoji: '📦' },
  { id: 'relative_trouble', title: 'Relative in trouble', emoji: '👨‍👩‍👧' },
];

const DOJO_TACTIC_LABELS: Record<DojoTactic, string> = {
  urgency: 'Urgency',
  authority: 'Fake authority',
  secrecy: 'Secrecy',
  fear: 'Fear',
  greed: 'Too good / bait',
  isolation: 'Isolation',
};

const MAX_DOJO_CHARS = 300;

interface ChatBubble extends DojoHistoryItem {
  tactic?: DojoTactic;
}

export function ScamDojo({ onClose }: ScamDojoProps) {
  const [selectedScenario, setSelectedScenario] =
    useState<ScenarioCardMeta | null>(null);
  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [safetyScore, setSafetyScore] = useState<number>(100);
  const [userInput, setUserInput] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [isDebriefing, setIsDebriefing] = useState<boolean>(false);
  const [debrief, setDebrief] = useState<DojoDebriefResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedScore, setCopiedScore] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isTyping]);

  const fetchDebrief = async (
    scenarioId: DojoScenarioId,
    fullHistory: ChatBubble[],
    finalScore: number,
    outcome: 'safe' | 'fooled',
  ) => {
    setIsDebriefing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/dojo/debrief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: scenarioId,
          history: fullHistory.map(({ role, text }) => ({ role, text })),
          finalScore,
          outcome,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (DojoDebriefResponse & { error?: string })
        | null;
      if (!res.ok || !data || typeof data.finalScore !== 'number') {
        setErrorMsg(
          data?.error || 'Could not load your summary. Please try again.',
        );
        return;
      }
      setDebrief(data);
    } catch {
      setErrorMsg('Connection lost while loading your practice summary.');
    } finally {
      setIsDebriefing(false);
    }
  };

  const handleStartScenario = async (scenario: ScenarioCardMeta) => {
    setSelectedScenario(scenario);
    setMessages([]);
    setSafetyScore(100);
    setUserInput('');
    setDebrief(null);
    setErrorMsg(null);
    setCopiedScore(false);
    setIsTyping(true);

    try {
      const res = await fetch('/api/dojo/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: scenario.id,
          history: [],
          userMessage: '',
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (DojoTurnResponse & { error?: string })
        | null;

      if (!res.ok || !data || !data.scammerMessage) {
        setErrorMsg(
          data?.error || 'Could not start the practice chat right now.',
        );
        return;
      }

      setSafetyScore(data.safetyScore);
      setMessages([
        {
          role: 'scammer',
          text: data.scammerMessage,
          tactic: data.tacticUsed,
        },
      ]);
      setTimeout(() => inputRef.current?.focus(), 100);
    } catch {
      setErrorMsg('Could not reach the practice chat. Please try again.');
    } finally {
      setIsTyping(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScenario || isTyping || isDebriefing || debrief) return;

    const clean = userInput.trim();
    if (!clean) return;

    setErrorMsg(null);
    const updatedHistory: ChatBubble[] = [
      ...messages,
      { role: 'user', text: clean },
    ];
    setMessages(updatedHistory);
    setUserInput('');
    setIsTyping(true);

    try {
      const res = await fetch('/api/dojo/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: selectedScenario.id,
          history: messages.map(({ role, text }) => ({ role, text })),
          userMessage: clean,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (DojoTurnResponse & { error?: string })
        | null;

      if (!res.ok || !data || !data.scammerMessage) {
        setErrorMsg(
          data?.error || 'Could not send your reply. Please try again.',
        );
        return;
      }

      setSafetyScore(data.safetyScore);
      const nextHistory: ChatBubble[] = [
        ...updatedHistory,
        {
          role: 'scammer',
          text: data.scammerMessage,
          tactic: data.tacticUsed,
        },
      ];
      setMessages(nextHistory);

      if (data.ended) {
        const finalOutcome: 'safe' | 'fooled' =
          data.outcome === 'fooled' ? 'fooled' : 'safe';
        await fetchDebrief(
          selectedScenario.id,
          nextHistory,
          data.safetyScore,
          finalOutcome,
        );
      }
    } catch {
      setErrorMsg('Could not send your reply. Please check your connection.');
    } finally {
      setIsTyping(false);
    }
  };

  const handleHangUp = async () => {
    if (!selectedScenario || isDebriefing || debrief) return;
    await fetchDebrief(selectedScenario.id, messages, safetyScore, 'safe');
  };

  const handleResetToScenarios = () => {
    setSelectedScenario(null);
    setMessages([]);
    setSafetyScore(100);
    setUserInput('');
    setDebrief(null);
    setErrorMsg(null);
    setCopiedScore(false);
  };

  const handleShareScore = async () => {
    if (!debrief) return;
    const shareText = `I scored ${debrief.finalScore} in the Pause Scam Dojo. Can you beat me?`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedScore(true);
      setTimeout(() => setCopiedScore(false), 2400);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const meterColor =
    safetyScore >= 75
      ? 'bg-emerald-400'
      : safetyScore >= 45
        ? 'bg-amber-400'
        : 'bg-rose-400';

  return (
    <TiltCard className="glass-panel rounded-[28px] p-5 sm:p-8" maxTilt={4}>
      {/* Header bar inside Scam Dojo */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
        <div>
          <h3 className="text-2xl font-bold text-white sm:text-3xl">
            Scam Dojo
          </h3>
          <p className="mt-1 text-[16px] text-zinc-300">
            Practise spotting and refusing a scammer safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedScenario && (
            <LiquidGlassButton
              variant="dark"
              onClick={handleResetToScenarios}
              className="px-4 text-[15px]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Scenarios</span>
            </LiquidGlassButton>
          )}
          {onClose && (
            <LiquidGlassButton
              variant="default"
              onClick={onClose}
              className="px-4 text-[15px]"
            >
              <span>Close Dojo</span>
            </LiquidGlassButton>
          )}
        </div>
      </div>

      {/* View 1: 4 Scenario Picker Cards */}
      {!selectedScenario && (
        <div>
          <p className="mb-4 text-[18px] font-medium text-zinc-200">
            Choose one scenario to practise:
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOJO_SCENARIOS.map((sc, idx) => (
              <ScrollReveal key={sc.id} delayMs={idx * 80} className="h-full">
                <TiltCard className="h-full rounded-[24px]">
                  <LiquidGlassButton
                    variant="default"
                    onClick={() => handleStartScenario(sc)}
                    className="!h-full w-full !min-h-[124px] !rounded-[24px] !px-5 !py-6 flex-col items-start justify-center text-left"
                  >
                    <span className="text-3xl leading-none" aria-hidden="true">
                      {sc.emoji}
                    </span>
                    <span className="mt-3 text-[18px] font-bold leading-snug text-white">
                      {sc.title}
                    </span>
                  </LiquidGlassButton>
                </TiltCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      )}

      {/* View 2: Active Phone-Style Simulation Chat */}
      {selectedScenario && !debrief && (
        <div className="mx-auto max-w-2xl">
          {/* Simulation Safety Banner */}
          <div
            role="note"
            className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-950/30 px-4 py-3 text-[15px] font-medium leading-snug text-amber-100"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
              aria-hidden="true"
            />
            <span>
              SIMULATION: nobody is really contacting you. Never type real
              details here.
            </span>
          </div>

          {/* Phone-style Glass Frame */}
          <div className="rounded-[28px] border border-white/22 bg-[#030A22]/75 p-4 shadow-2xl sm:p-6">
            {/* Top Contact + Live Safety Meter */}
            <div className="border-b border-white/15 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl" aria-hidden="true">
                    {selectedScenario.emoji}
                  </span>
                  <span className="text-[18px] font-bold text-white">
                    {selectedScenario.title}
                  </span>
                </div>

                <span
                  className="text-[16px] font-bold tabular-nums text-zinc-100"
                  aria-live="polite"
                >
                  Safety: {safetyScore}%
                </span>
              </div>

              {/* Smooth non-flashing live safety meter */}
              <div
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/15"
                role="progressbar"
                aria-label="Simulation safety score"
                aria-valuenow={safetyScore}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`h-full rounded-full ${meterColor} transition-[width,background-color] duration-700 ease-out motion-reduce:transition-none`}
                  style={{ width: `${Math.max(4, safetyScore)}%` }}
                />
              </div>
            </div>

            {/* Chat Messages */}
            <div
              aria-live="polite"
              aria-label="Practice conversation"
              className="my-4 max-h-[360px] min-h-[220px] space-y-3 overflow-y-auto pr-1"
            >
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={`dojo-msg-${idx}`}
                    className={`flex flex-col ${
                      isUser ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-[17px] leading-relaxed ${
                        isUser
                          ? 'border border-blue-400/45 bg-blue-600/35 text-white'
                          : 'border border-white/18 bg-white/[0.08] text-zinc-100'
                      }`}
                    >
                      {!isUser && msg.tactic && (
                        <p className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-amber-300">
                          {DOJO_TACTIC_LABELS[msg.tactic]}
                        </p>
                      )}
                      <p>{msg.text}</p>
                    </div>
                  </div>
                );
              })}

              {(isTyping || isDebriefing) && (
                <div className="flex items-start">
                  <div className="rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-[15px] text-zinc-300">
                    {isDebriefing
                      ? 'Preparing your safety review...'
                      : 'Scammer is typing...'}
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="mb-3 rounded-xl border border-rose-400/35 bg-rose-950/35 px-4 py-2.5 text-[15px] text-rose-100"
              >
                {errorMsg}
              </p>
            )}

            {/* Input Form + Prominent Hang Up Glass Button */}
            <form onSubmit={handleSendMessage} className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  value={userInput}
                  maxLength={MAX_DOJO_CHARS}
                  disabled={isTyping || isDebriefing}
                  onChange={(e) => {
                    if (e.target.value.length <= MAX_DOJO_CHARS) {
                      setUserInput(e.target.value);
                    }
                  }}
                  placeholder="Type how you would reply..."
                  aria-label="Your practice reply"
                  className="min-h-[56px] flex-1 rounded-2xl border border-white/22 bg-[#040C2A]/75 px-4 text-[17px] text-white placeholder:text-zinc-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/60"
                />

                <LiquidGlassButton
                  type="submit"
                  variant="blue"
                  disabled={!userInput.trim() || isTyping || isDebriefing}
                  className="px-6 shrink-0"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Send</span>
                </LiquidGlassButton>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[14px] tabular-nums text-zinc-400">
                  {userInput.length} / {MAX_DOJO_CHARS}
                </span>

                <LiquidGlassButton
                  variant="dark"
                  disabled={isTyping || isDebriefing}
                  onClick={handleHangUp}
                  className="border-rose-400/45 text-rose-100 hover:border-rose-300/70"
                >
                  <PhoneOff
                    className="h-5 w-5 text-rose-300"
                    aria-hidden="true"
                  />
                  <span>Hang up</span>
                </LiquidGlassButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View 3: Debrief End Screen */}
      {selectedScenario && debrief && (
        <div
          aria-live="polite"
          className="mx-auto max-w-3xl space-y-6 rounded-[26px] border border-white/22 bg-[#030A22]/70 p-5 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-5">
            <div className="flex items-center gap-3">
              {debrief.outcome === 'safe' ? (
                <CheckCircle2
                  className="h-9 w-9 shrink-0 text-emerald-300"
                  aria-hidden="true"
                />
              ) : (
                <ShieldAlert
                  className="h-9 w-9 shrink-0 text-rose-300"
                  aria-hidden="true"
                />
              )}
              <div>
                <h4
                  className={`text-3xl font-bold tracking-tight ${
                    debrief.outcome === 'safe'
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {debrief.outcome === 'safe'
                    ? 'You stayed safe'
                    : 'You were fooled'}
                </h4>
                <p className="mt-0.5 text-[16px] text-zinc-300">
                  {selectedScenario.emoji} {selectedScenario.title}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/20 bg-white/[0.06] px-5 py-3 text-center">
              <p className="text-[14px] text-zinc-400">Final score</p>
              <p className="text-3xl font-bold tabular-nums text-white">
                {debrief.finalScore} / 100
              </p>
            </div>
          </div>

          {/* Danger Moment */}
          <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-5">
            <p className="text-[15px] font-semibold uppercase tracking-wide text-amber-300">
              Danger moment
            </p>
            <p className="mt-2 text-[18px] leading-relaxed text-zinc-100">
              {debrief.dangerMoment === 'none'
                ? 'None — you did not give in to pressure.'
                : `“${debrief.dangerMoment}”`}
            </p>
          </div>

          {/* 3 Tactics Used */}
          <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-5">
            <p className="text-[15px] font-semibold uppercase tracking-wide text-rose-300">
              3 tactics used
            </p>
            <ul className="mt-3 space-y-3">
              {debrief.whatScammerDid.slice(0, 3).map((item, idx) => (
                <li
                  key={`tactic-${idx}`}
                  className="flex items-start gap-3 text-[17px] leading-relaxed text-zinc-100"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20 text-[14px] font-bold text-rose-200 tabular-nums"
                  >
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Safer Response + Key Lesson */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 p-5">
              <p className="text-[15px] font-semibold uppercase tracking-wide text-emerald-300">
                A safer response
              </p>
              <p className="mt-2 text-[17px] leading-relaxed text-white">
                {debrief.saferResponse}
              </p>
            </div>

            <div className="rounded-2xl border border-blue-400/30 bg-blue-950/20 p-5">
              <div className="flex items-center gap-2 text-[15px] font-semibold uppercase tracking-wide text-blue-300">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Key lesson</span>
              </div>
              <p className="mt-2 text-[17px] leading-relaxed text-white">
                {debrief.keyLesson}
              </p>
            </div>
          </div>

          {/* End Screen Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <LiquidGlassButton variant="blue" onClick={handleResetToScenarios}>
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span>Try another scenario</span>
            </LiquidGlassButton>

            <LiquidGlassButton variant="default" onClick={handleShareScore}>
              {copiedScore ? (
                <>
                  <Check
                    className="h-5 w-5 text-emerald-300"
                    aria-hidden="true"
                  />
                  <span>Copied score!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-5 w-5" aria-hidden="true" />
                  <span>Share my score</span>
                </>
              )}
            </LiquidGlassButton>
          </div>
        </div>
      )}
    </TiltCard>
  );
}
