import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { Channel, SampleMessage, Situation } from '../../shared/types.ts';
import { LiquidGlassButton } from './LiquidGlass.tsx';
import { TiltCard } from './TiltCard.tsx';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface ScamCheckerProps {
  samples: SampleMessage[];
  text: string;
  setText: (value: string) => void;
  channel: Channel;
  setChannel: (channel: Channel) => void;
  situation: Situation;
  setSituation: (situation: Situation) => void;
  imagePreview: string | null;
  imageMimeType: 'image/png' | 'image/jpeg' | 'image/webp' | null;
  onImageSelected: (
    base64: string,
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
    previewUrl: string,
  ) => void;
  onClearImage: () => void;
  onCheck: (override?: {
    text: string;
    channel: Channel;
    situation: Situation;
  }) => void;
  isLoading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onStartNewCheck?: () => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  dropdownOpenSignal: number;
  parentMode?: boolean;
}

const SITUATIONS: Array<{ id: Situation; label: string }> = [
  { id: 'not_sure', label: 'Not sure' },
  { id: 'got_message', label: 'I got a message' },
  { id: 'on_call', label: "I'm on a call right now" },
  { id: 'opened_link', label: 'I opened a link or website' },
  {
    id: 'already_acted',
    label: 'I already clicked, shared details, or paid',
  },
];

const CHANNELS: Array<{ id: Channel; label: string }> = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'sms', label: 'SMS' },
  { id: 'call', label: 'Phone Call' },
  { id: 'email', label: 'Email' },
  { id: 'website', label: 'Website' },
];

const MAX_CHARS = 4000;
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function ScamChecker({
  samples,
  text,
  setText,
  channel,
  setChannel,
  situation,
  setSituation,
  imagePreview,
  onImageSelected,
  onClearImage,
  onCheck,
  isLoading,
  errorMessage,
  onClearError,
  onStartNewCheck,
  textareaRef,
  dropdownOpenSignal,
  parentMode = false,
}: ScamCheckerProps) {
  const { allowRichMotion } = useMotionConfig();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dropdownOpenSignal > 0) {
      setDropdownOpen(true);
    }
  }, [dropdownOpenSignal]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const processFile = (file: File) => {
    setFileError(null);
    onClearError();
    if (!ALLOWED_TYPES.has(file.type)) {
      setFileError('Please choose a PNG, JPEG, or WebP screenshot.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError(
        'That image is larger than 4 MB. Please pick a smaller screenshot.',
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] || '';
      if (!base64) {
        setFileError('Could not read that image. Please try another file.');
        return;
      }
      onImageSelected(
        base64,
        file.type as 'image/png' | 'image/jpeg' | 'image/webp',
        result,
      );
    };
    reader.onerror = () => {
      setFileError('Could not read that image. Please try another file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectSample = (sample: SampleMessage) => {
    setDropdownOpen(false);
    setFileError(null);
    onClearError();
    onClearImage();
    setText(sample.text);
    setChannel(sample.channel);
    setSituation(sample.situation);
    onCheck({
      text: sample.text,
      channel: sample.channel,
      situation: sample.situation,
    });
  };

  return (
    <section
      id="checker"
      aria-labelledby="checker-heading"
      className="mx-auto w-full max-w-[1160px] border-t border-white/15 px-4 py-12 sm:px-6 lg:py-14"
    >
      {!parentMode && (
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="checker-heading"
              className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Check a message or screenshot
            </h2>
            <p className="mt-2 max-w-2xl text-[18px] leading-relaxed text-zinc-300">
              Paste any message, link, or upload a screenshot before you click,
              reply, share details, or pay. Nothing you enter is saved.
            </p>
          </div>

          {/* Try an example dropdown */}
          <div ref={dropdownRef} className="relative shrink-0">
            <LiquidGlassButton
              variant="default"
              aria-expanded={dropdownOpen}
              aria-haspopup="listbox"
              onClick={() => setDropdownOpen((prev) => !prev)}
            >
              <span>Try an example</span>
              <ChevronDown
                className={`h-5 w-5 transition-transform duration-200 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </LiquidGlassButton>

            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="Sample scam and genuine messages"
                className="glass-panel absolute right-0 z-30 mt-3 w-[min(92vw,360px)] rounded-3xl p-2 shadow-2xl"
                style={{ backgroundColor: 'rgba(6, 16, 48, 0.94)' }}
              >
                {samples.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    role="option"
                    aria-selected={text === sample.text}
                    onClick={() => handleSelectSample(sample)}
                    className="flex w-full cursor-pointer flex-col items-start rounded-2xl px-4 py-3 text-left transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <span className="text-[17px] font-semibold text-white">
                      {sample.title}
                    </span>
                    <span className="mt-0.5 text-[15px] text-zinc-400">
                      {sample.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {parentMode && (
        <div className="mb-6">
          <h2 id="checker-heading" className="text-3xl font-bold text-white">
            Paste any message to check if it is safe
          </h2>
        </div>
      )}

      <TiltCard className="glass-panel rounded-[28px] p-5 sm:p-8" maxTilt={4}>
        {/* One Large Glass Textarea */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-4">
            <label
              htmlFor="scam-message-input"
              className="text-[17px] font-medium text-zinc-200"
            >
              {parentMode
                ? 'Message or call details'
                : 'Paste the message, link, or what the caller said'}
            </label>
            {!parentMode && (
              <span
                className="text-[15px] tabular-nums text-zinc-400"
                aria-live="off"
              >
                {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
            )}
          </div>

          <div className="relative overflow-hidden rounded-2xl">
            <textarea
              ref={textareaRef}
              id="scam-message-input"
              value={text}
              onChange={(e) => {
                if (e.target.value.length <= MAX_CHARS) {
                  setText(e.target.value);
                  if (errorMessage) onClearError();
                  onStartNewCheck?.();
                }
              }}
              rows={parentMode ? 6 : 5}
              maxLength={MAX_CHARS}
              placeholder="Example: Dear customer, your bank KYC has expired today. Click bit.ly/... to avoid account block."
              className="block w-full rounded-2xl border border-white/22 bg-[#040B24]/70 p-4 text-[18px] leading-relaxed text-white placeholder:text-zinc-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/60"
            />

            {/* 3D Scanning Beam while analyzing pasted text */}
            {isLoading && (text.trim() || parentMode || !imagePreview) && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl border border-cyan-300/35 bg-[#061538]/40"
              >
                {allowRichMotion && (
                  <div className="scan-beam-track absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-cyan-300/30 to-cyan-200/10 border-b border-cyan-300/75 shadow-[0_8px_24px_rgba(34,211,238,0.35)]" />
                )}
                <div className="absolute right-3 bottom-3 rounded-xl border border-cyan-300/40 bg-[#030A22]/90 px-3.5 py-1.5 text-[15px] font-semibold text-cyan-100 shadow-lg">
                  Reading it carefully...
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Screenshot Upload (normal mode) */}
        {!parentMode && (
          <div className="mt-5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              id="screenshot-upload"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) processFile(file);
                e.target.value = '';
              }}
            />

            {!imagePreview ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) processFile(file);
                }}
                className={`flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed p-4 transition-colors sm:flex-row sm:items-center sm:p-5 ${
                  isDragging
                    ? 'border-blue-400 bg-blue-500/10'
                    : 'border-white/22 bg-white/[0.03]'
                }`}
              >
                <div>
                  <p className="text-[18px] font-medium text-white">
                    Or upload a screenshot
                  </p>
                  <p className="mt-0.5 text-[15px] text-zinc-400">
                    PNG, JPEG, or WebP up to 4 MB
                  </p>
                </div>
                <LiquidGlassButton
                  variant="default"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                  <span>Choose screenshot</span>
                </LiquidGlassButton>
              </div>
            ) : (
              <div className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-white/20 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/20">
                    <img
                      src={imagePreview}
                      alt="Uploaded message screenshot preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    {isLoading && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 overflow-hidden bg-cyan-950/35"
                      >
                        {allowRichMotion && (
                          <div className="scan-beam-track absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-cyan-300/45 to-cyan-200/20 border-b border-cyan-300/80" />
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-[18px] font-medium text-white">
                      {isLoading
                        ? 'Reading it carefully...'
                        : 'Screenshot ready to check'}
                    </p>
                    <p className="text-[15px] text-zinc-400">
                      Analyzed privately and never saved
                    </p>
                  </div>
                </div>
                <LiquidGlassButton
                  variant="dark"
                  disabled={isLoading}
                  onClick={() => {
                    setFileError(null);
                    onClearImage();
                  }}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span>Remove image</span>
                </LiquidGlassButton>
              </div>
            )}

            {fileError && (
              <p
                role="alert"
                className="mt-3 text-[16px] font-medium text-rose-300"
              >
                {fileError}
              </p>
            )}
          </div>
        )}

        {/* Primary Action Row + Collapsed "More options" Toggle */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <LiquidGlassButton
              variant="blue"
              glowSweep={!isLoading && allowRichMotion}
              disabled={isLoading || (!text.trim() && (parentMode || !imagePreview))}
              onClick={() => onCheck()}
              className="px-9 text-[19px]"
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <span>{isLoading ? 'Reading it carefully...' : 'Check now'}</span>
            </LiquidGlassButton>

            {(text.trim() || (!parentMode && imagePreview)) && !isLoading && (
              <LiquidGlassButton
                variant="dark"
                onClick={() => {
                  setText('');
                  onClearImage();
                  setFileError(null);
                  onClearError();
                  onStartNewCheck?.();
                }}
              >
                <span>Clear</span>
              </LiquidGlassButton>
            )}
          </div>

          {!parentMode && (
            <LiquidGlassButton
              variant={moreOptionsOpen ? 'active' : 'default'}
              aria-expanded={moreOptionsOpen}
              onClick={() => setMoreOptionsOpen((prev) => !prev)}
              className="px-5 text-[16px]"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>More options</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  moreOptionsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </LiquidGlassButton>
          )}
        </div>

        {/* Collapsed "More options": situation & channel pills */}
        {!parentMode && moreOptionsOpen && (
          <div className="mt-6 space-y-6 rounded-2xl border border-white/22 bg-[#040B24]/55 p-5">
            <div>
              <p className="mb-3 text-[17px] font-medium text-zinc-200">
                What’s happening?{' '}
                <span className="text-zinc-400">(optional)</span>
              </p>
              <div
                role="radiogroup"
                aria-label="What is happening"
                className="flex flex-wrap gap-3"
              >
                {SITUATIONS.map((item) => {
                  const selected = situation === item.id;
                  return (
                    <LiquidGlassButton
                      key={item.id}
                      role="radio"
                      aria-checked={selected}
                      variant={selected ? 'active' : 'default'}
                      onClick={() => setSituation(item.id)}
                      className="px-5 text-[16px]"
                    >
                      {item.label}
                    </LiquidGlassButton>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-3 text-[17px] font-medium text-zinc-200">
                Where did you get this?
              </p>
              <div
                role="radiogroup"
                aria-label="Message channel"
                className="flex flex-wrap gap-3"
              >
                {CHANNELS.map((item) => {
                  const selected = channel === item.id;
                  return (
                    <LiquidGlassButton
                      key={item.id}
                      role="radio"
                      aria-checked={selected}
                      variant={selected ? 'active' : 'default'}
                      onClick={() => setChannel(item.id)}
                      className="px-5 text-[16px]"
                    >
                      {item.label}
                    </LiquidGlassButton>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Kind Error State with Retry */}
        {errorMessage && (
          <div
            role="alert"
            className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-400/35 bg-rose-950/35 p-5 sm:flex-row sm:items-center"
          >
            <p className="text-[18px] leading-relaxed text-rose-100">
              {errorMessage}
            </p>
            <LiquidGlassButton
              variant="default"
              onClick={() => onCheck()}
              disabled={isLoading}
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>Retry</span>
            </LiquidGlassButton>
          </div>
        )}
      </TiltCard>
    </section>
  );
}
