import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Eye, PhoneCall } from 'lucide-react';
import type {
  AnalyzeResponse,
  Channel,
  SampleMessage,
  Situation,
} from '../shared/types.ts';
import {
  LiquidGlassButton,
  LiquidGlassLink,
  LiquidGlassSvgFilter,
} from './components/LiquidGlass.tsx';
import {
  type HeroMood,
  IridescentShaderHero,
} from './components/IridescentShaderHero.tsx';
import { DeepNavyBackground } from './components/DeepNavyBackground.tsx';
import { ScamChecker } from './components/ScamChecker.tsx';
import { ResultView } from './components/ResultView.tsx';
import { LearnSection } from './components/LearnSection.tsx';
import { ScrollReveal } from './components/ScrollReveal.tsx';
import { HeroShield3D } from './components/HeroShield3D.tsx';
import { useMotionConfig } from './hooks/useMotionConfig.ts';

export default function App() {
  const [samples, setSamples] = useState<SampleMessage[]>([]);
  const [text, setText] = useState('');
  const [channel, setChannel] = useState<Channel>('whatsapp');
  const [situation, setSituation] = useState<Situation>('not_sure');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<
    'image/png' | 'image/jpeg' | 'image/webp' | null
  >(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [analyzedText, setAnalyzedText] = useState('');
  const [heroMood, setHeroMood] = useState<HeroMood>('default');
  const [parentMode, setParentMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('pause_parent_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [dropdownOpenSignal, setDropdownOpenSignal] = useState(0);

  const { allowSpatialMotion } = useMotionConfig();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resultAnchorRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroHeadingRef = useRef<HTMLDivElement>(null);
  const heroSubRef = useRef<HTMLDivElement>(null);
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const heroShaderLayerRef = useRef<HTMLDivElement>(null);

  const heroParallaxRef = useRef({
    cx: 0,
    cy: 0,
    tx: 0,
    ty: 0,
    rafId: 0,
  });

  useEffect(() => {
    const state = heroParallaxRef.current;
    const layers = [
      heroHeadingRef.current,
      heroSubRef.current,
      heroCtaRef.current,
      heroShaderLayerRef.current,
    ];

    if (!allowSpatialMotion || parentMode) {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
      state.cx = 0;
      state.cy = 0;
      state.tx = 0;
      state.ty = 0;
      for (const el of layers) {
        if (el) el.style.transform = '';
      }
      return;
    }

    // Set initial resting 3D depth layers
    if (heroHeadingRef.current) {
      heroHeadingRef.current.style.transform = 'translate3d(0px, 0px, 42px)';
    }
    if (heroSubRef.current) {
      heroSubRef.current.style.transform = 'translate3d(0px, 0px, 24px)';
    }
    if (heroCtaRef.current) {
      heroCtaRef.current.style.transform = 'translate3d(0px, 0px, 36px)';
    }
    if (heroShaderLayerRef.current) {
      heroShaderLayerRef.current.style.transform = 'translate3d(0px, 0px, 30px)';
    }

    return () => {
      if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    };
  }, [allowSpatialMotion, parentMode]);

  const scheduleHeroParallax = useCallback(() => {
    const state = heroParallaxRef.current;
    if (state.rafId) return;

    const tick = () => {
      state.cx += (state.tx - state.cx) * 0.12;
      state.cy += (state.ty - state.cy) * 0.12;

      const settled =
        Math.abs(state.tx - state.cx) < 0.002 &&
        Math.abs(state.ty - state.cy) < 0.002;
      if (settled) {
        state.cx = state.tx;
        state.cy = state.ty;
      }

      if (heroHeadingRef.current) {
        heroHeadingRef.current.style.transform = `translate3d(${(-8 * state.cx).toFixed(2)}px, ${(-6 * state.cy).toFixed(2)}px, 42px)`;
      }
      if (heroSubRef.current) {
        heroSubRef.current.style.transform = `translate3d(${(-4.5 * state.cx).toFixed(2)}px, ${(-3.5 * state.cy).toFixed(2)}px, 24px)`;
      }
      if (heroCtaRef.current) {
        heroCtaRef.current.style.transform = `translate3d(${(-6.5 * state.cx).toFixed(2)}px, ${(-5 * state.cy).toFixed(2)}px, 36px)`;
      }
      if (heroShaderLayerRef.current) {
        heroShaderLayerRef.current.style.transform = `translate3d(${(9 * state.cx).toFixed(2)}px, ${(7 * state.cy).toFixed(2)}px, 30px)`;
      }

      if (!settled) {
        state.rafId = requestAnimationFrame(tick);
      } else {
        state.rafId = 0;
      }
    };

    state.rafId = requestAnimationFrame(tick);
  }, []);

  const handleHeroPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!allowSpatialMotion || e.pointerType === 'touch') return;
      const el = heroSectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      heroParallaxRef.current.tx = Math.max(-1, Math.min(1, nx));
      heroParallaxRef.current.ty = Math.max(-1, Math.min(1, ny));
      scheduleHeroParallax();
    },
    [allowSpatialMotion, scheduleHeroParallax],
  );

  const handleHeroPointerLeave = useCallback(() => {
    if (!allowSpatialMotion) return;
    heroParallaxRef.current.tx = 0;
    heroParallaxRef.current.ty = 0;
    scheduleHeroParallax();
  }, [allowSpatialMotion, scheduleHeroParallax]);

  useEffect(() => {
    document.documentElement.classList.toggle('parent-mode', parentMode);
    try {
      window.localStorage.setItem('pause_parent_mode', String(parentMode));
    } catch {
      // Ignore storage failures in private browsing
    }
  }, [parentMode]);

  useEffect(() => {
    let active = true;
    fetch('/api/samples')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { samples?: SampleMessage[] } | null) => {
        if (active && data?.samples && Array.isArray(data.samples)) {
          setSamples(data.samples);
        }
      })
      .catch(() => {
        // Ignore silent prefetch failure; retryable via UI
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToChecker = useCallback((openExamples = false) => {
    setHeroMood('default');
    const checkerEl = document.getElementById('checker');
    checkerEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (openExamples) {
      setDropdownOpenSignal((n) => n + 1);
    } else {
      setTimeout(() => {
        textareaRef.current?.focus({ preventScroll: true });
      }, 320);
    }
  }, []);

  const handleCheckAnother = useCallback(() => {
    setResult(null);
    setAnalyzedText('');
    setText('');
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreview(null);
    setErrorMessage(null);
    setSituation('not_sure');
    setHeroMood('default');
    const checkerEl = document.getElementById('checker');
    checkerEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true });
    }, 320);
  }, []);

  const handleAnalyze = useCallback(
    async (override?: {
      text: string;
      channel: Channel;
      situation: Situation;
    }) => {
      const targetText = (override ? override.text : text).trim();
      const targetChannel = override ? override.channel : channel;
      const targetSituation = override ? override.situation : situation;
      const targetImage = override || parentMode ? null : imageBase64;
      const targetMime = override || parentMode ? null : imageMimeType;

      if (!targetText && !targetImage) {
        setErrorMessage(
          'Please paste a message or upload a screenshot before checking.',
        );
        return;
      }

      setHeroMood('default');
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: targetText || undefined,
            imageBase64: targetImage || undefined,
            mimeType: targetMime || undefined,
            channel: targetChannel,
            situation: targetSituation,
          }),
        });

        const payload = (await response.json().catch(() => null)) as
          | (AnalyzeResponse & { error?: string })
          | null;

        if (!response.ok || !payload || typeof payload.riskScore !== 'number') {
          setErrorMessage(
            payload?.error ||
              'We could not complete the check just now. Please tap Retry in a moment.',
          );
          return;
        }

        setResult(payload);
        setHeroMood(payload.verdict);
        setAnalyzedText(
          [targetText, payload.extractedText].filter(Boolean).join('\n'),
        );

        setTimeout(() => {
          resultAnchorRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 120);
      } catch {
        setErrorMessage(
          'Could not reach the safety checker. Please check your internet connection and tap Retry.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [text, channel, situation, imageBase64, imageMimeType, parentMode],
  );

  return (
    <div className="relative min-h-screen pb-20 text-white">
      <DeepNavyBackground mood={heroMood} />
      <LiquidGlassSvgFilter />

      {/* Simple Top Navigation: Pause, Check, Learn, Parent Mode toggle, Call 1930 */}
      <header className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:gap-6 sm:px-6 sm:py-5">
        <a
          href="#"
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-lg font-bold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:gap-2.5 sm:text-xl"
        >
          <span
            aria-hidden="true"
            className="iridescent-orb inline-block h-7 w-7 shrink-0 rounded-full border border-white/30 sm:h-8 sm:w-8"
          />
          <span>Pause</span>
        </a>

        {!parentMode && (
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-5 text-[16px] font-medium text-zinc-300 sm:gap-7"
          >
            <a
              href="#checker"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Check
            </a>
            <a
              href="#learn"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Learn
            </a>
          </nav>
        )}

        <div className="flex flex-wrap shrink-0 items-center gap-3 sm:gap-4">
          <LiquidGlassButton
            variant={parentMode ? 'active' : 'default'}
            aria-pressed={parentMode}
            onClick={() => setParentMode((prev) => !prev)}
            className="px-3.5 text-[14px] sm:px-5 sm:text-[16px]"
          >
            <Eye className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
            <span>Parent Mode</span>
          </LiquidGlassButton>

          <a
            href="tel:1930"
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 px-1.5 text-[15px] font-semibold text-zinc-100 transition-colors hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:px-2 sm:text-[16px]"
          >
            <PhoneCall className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span>Call 1930</span>
          </a>
        </div>
      </header>

      <main>
        {/* Two-Column Hero (hidden in Parent Mode) */}
        {!parentMode && (
          <section
            ref={heroSectionRef}
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={handleHeroPointerLeave}
            style={{
              perspective: allowSpatialMotion ? '1200px' : undefined,
            }}
            className="mx-auto w-full max-w-[1160px] px-4 pt-6 pb-12 sm:px-6 lg:pt-10 lg:pb-16"
          >
            <div
              className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12"
              style={{
                transformStyle: allowSpatialMotion ? 'preserve-3d' : undefined,
              }}
            >
              {/* Left Column with layered 3D depth + 3D Glass/Metal Shield behind heading */}
              <div
                className="relative flex flex-col items-start justify-center lg:col-span-6 lg:py-6"
                style={{
                  transformStyle: allowSpatialMotion ? 'preserve-3d' : undefined,
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{
                    transform: allowSpatialMotion
                      ? 'translate3d(0px, 0px, -16px)'
                      : undefined,
                  }}
                >
                  <HeroShield3D mood={heroMood} />
                </div>

                <div
                  ref={heroHeadingRef}
                  className="relative z-10"
                  style={{
                    willChange: allowSpatialMotion ? 'transform' : undefined,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="iridescent-orb h-12 w-12 rounded-full border border-white/35"
                  />

                  <h1 className="mt-7 max-w-[14ch] text-5xl font-bold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(2,4,12,0.85)] [text-wrap:balance] sm:text-6xl lg:text-[62px] lg:leading-[1.06]">
                    Not sure? Pause and check.
                  </h1>
                </div>

                <div
                  ref={heroSubRef}
                  className="relative z-10"
                  style={{
                    willChange: allowSpatialMotion ? 'transform' : undefined,
                  }}
                >
                  <p className="mt-5 text-[19px] font-medium text-zinc-200 drop-shadow-[0_2px_12px_rgba(2,4,12,0.85)]">
                    A free scam checker and safety guide for adults, students and
                    families.
                  </p>

                  <p className="mt-4 max-w-xl text-[18px] leading-relaxed text-zinc-300 drop-shadow-[0_2px_12px_rgba(2,4,12,0.85)]">
                    Got a strange call, link, or message? Check it calmly in
                    seconds before you click, reply, share details, or pay.
                  </p>
                </div>

                <div
                  ref={heroCtaRef}
                  className="relative z-10 mt-8"
                  style={{
                    willChange: allowSpatialMotion ? 'transform' : undefined,
                  }}
                >
                  <LiquidGlassButton
                    variant="blue"
                    onClick={() => scrollToChecker(false)}
                    className="px-8 text-[18px]"
                  >
                    Check a message
                  </LiquidGlassButton>
                </div>
              </div>

              {/* Right Column: WebGL Mood Shader Hero Card */}
              <div
                ref={heroShaderLayerRef}
                className="lg:col-span-6"
                style={{
                  willChange: allowSpatialMotion ? 'transform' : undefined,
                }}
              >
                <IridescentShaderHero
                  mood={heroMood}
                  riskLevel={result ? result.riskScore : null}
                  onTryExample={() => scrollToChecker(true)}
                />
              </div>
            </div>
          </section>
        )}

        {/* Directly under the hero: Simple Checker */}
        <ScrollReveal delayMs={80}>
          <ScamChecker
            samples={samples}
            text={text}
            setText={setText}
            channel={channel}
            setChannel={setChannel}
            situation={situation}
            setSituation={setSituation}
            imagePreview={imagePreview}
            imageMimeType={imageMimeType}
            onImageSelected={(base64, mime, previewUrl) => {
              setHeroMood('default');
              setImageBase64(base64);
              setImageMimeType(mime);
              setImagePreview(previewUrl);
            }}
            onClearImage={() => {
              setHeroMood('default');
              setImageBase64(null);
              setImageMimeType(null);
              setImagePreview(null);
            }}
            onCheck={handleAnalyze}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onClearError={() => setErrorMessage(null)}
            onStartNewCheck={() => setHeroMood('default')}
            textareaRef={textareaRef}
            dropdownOpenSignal={dropdownOpenSignal}
            parentMode={parentMode}
          />
        </ScrollReveal>

        {/* Result Screen */}
        <div ref={resultAnchorRef}>
          {result && (
            <ResultView
              result={result}
              analyzedText={analyzedText}
              onCheckAnother={handleCheckAnother}
              parentMode={parentMode}
            />
          )}
        </div>

        {/* Learn Section (Scam Dojo placeholder + 5 Top scams cards) */}
        {!parentMode && (
          <ScrollReveal delayMs={80}>
            <LearnSection />
          </ScrollReveal>
        )}
      </main>

      {/* Footer (hidden in Parent Mode) */}
      {!parentMode && (
        <footer className="mx-auto flex w-full max-w-[1160px] flex-col items-start justify-between gap-4 border-t border-white/15 px-4 py-8 text-[17px] text-zinc-400 sm:flex-row sm:items-center sm:px-6">
          <p className="font-medium text-zinc-200">
            Not sure? Pause and check. Nothing you paste is saved.
          </p>
          <div className="flex flex-wrap items-center gap-6 text-[16px]">
            <a href="#checker" className="hover:text-white">
              Check
            </a>
            <a href="#learn" className="hover:text-white">
              Learn
            </a>
            <a href="tel:1930" className="hover:text-white">
              Call 1930
            </a>
          </div>
        </footer>
      )}

      {/* 6. Sticky bottom glass strip */}
      <div
        role="region"
        aria-label="Emergency cyber crime helpline"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/22 bg-[#03081C]/75 px-4 py-2.5 shadow-[0_-8px_32px_rgba(2,6,23,0.65)] backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-3 text-[15px] sm:text-[17px]">
          <a
            href="tel:1930"
            className="inline-flex items-center gap-2 font-semibold text-white whitespace-nowrap hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <PhoneCall
              className="h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>Lost money? Call 1930</span>
          </a>

          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-blue-300 whitespace-nowrap hover:text-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <span>cybercrime.gov.in</span>
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
