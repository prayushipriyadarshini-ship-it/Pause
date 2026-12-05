import { useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlass.tsx';
import { ScamDojo } from './ScamDojo.tsx';
import { TiltCard } from './TiltCard.tsx';
import { ScrollReveal } from './ScrollReveal.tsx';

interface CompactScamCard {
  id: string;
  title: string;
  howItWorks: string;
  howToSpotIt: string;
  extraTip?: string;
}

const TOP_SCAMS: CompactScamCard[] = [
  {
    id: 'digital-arrest',
    title: '1. Digital arrest',
    howItWorks:
      'Fake CBI, police, or customs officers keep you on a video call and demand a deposit to clear your name.',
    howToSpotIt:
      'Real Indian police and courts never conduct arrests on video calls or ask for money to prove innocence.',
  },
  {
    id: 'fake-kyc',
    title: '2. Fake KYC',
    howItWorks:
      'Urgent SMS or WhatsApp alerts claim your bank account or SIM will close today unless you tap a link.',
    howToSpotIt:
      'Real banks never use shortened links or ask for your OTP, PIN, or PAN inside a message.',
  },
  {
    id: 'courier',
    title: '3. Courier parcel trap',
    howItWorks:
      'Messages pretend a parcel in your name is held at customs and ask for a small fee or video verification.',
    howToSpotIt:
      'Official couriers never demand surprise customs fees through random links or personal UPI IDs.',
  },
  {
    id: 'job-investment',
    title: '4. Job or investment offers',
    howItWorks:
      'Offers promise high daily pay for liking videos or guaranteed profits, then freeze your deposit for extra fees.',
    howToSpotIt:
      'Real jobs never charge registration or task fees, and no genuine investment guarantees daily returns.',
  },
  {
    id: 'cloned-voice',
    title: '5. Cloned voice of a relative',
    howItWorks:
      'A panicked caller mimics a loved one’s voice claiming an accident or arrest and begs for urgent UPI cash.',
    howToSpotIt:
      'Hang up right away and call your relative directly on their saved phone number to check.',
    extraTip:
      'Family safe-word tip: Agree on a private family safe-word offline today so anyone asking for urgent help can prove who they are.',
  },
];

export function LearnSection() {
  const [dojoOpen, setDojoOpen] = useState(false);

  return (
    <section
      id="learn"
      aria-labelledby="learn-heading"
      className="mx-auto w-full max-w-[1160px] border-t border-white/15 px-4 py-14 sm:px-6"
    >
      <div className="mb-8">
        <h2
          id="learn-heading"
          className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
        >
          Learn
        </h2>
        <p className="mt-2 max-w-2xl text-[18px] leading-relaxed text-zinc-300">
          Know how common Indian scams work so you can pause before clicking,
          replying, sharing details, or paying.
        </p>
      </div>

      {/* Part 1: Scam Dojo Placeholder / Interactive Training */}
      <div className="mb-10">
        {!dojoOpen ? (
          <ScrollReveal delayMs={0}>
            <TiltCard className="glass-panel rounded-[28px] p-6 sm:p-8">
              <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-[15px] font-semibold text-cyan-300">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Practice mode</span>
                  </div>
                  <h3 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                    Scam Dojo: practise against a safe AI scammer
                  </h3>
                  <p className="mt-2 text-[18px] leading-relaxed text-zinc-300">
                    Practise saying no to common tricks in a safe practice chat
                    before someone tries them on you or your family.
                  </p>
                </div>

                <LiquidGlassButton
                  variant="blue"
                  onClick={() => setDojoOpen(true)}
                  className="shrink-0 px-7"
                >
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>Start training</span>
                </LiquidGlassButton>
              </div>
            </TiltCard>
          </ScrollReveal>
        ) : (
          <ScamDojo onClose={() => setDojoOpen(false)} />
        )}
      </div>

      {/* Part 2: Top scams (5 compact glass cards) */}
      <div>
        <h3 className="mb-5 text-2xl font-bold text-white">Top scams</h3>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {TOP_SCAMS.map((item, idx) => (
            <ScrollReveal
              key={item.id}
              delayMs={idx * 80}
              className={
                item.id === 'cloned-voice' ? 'md:col-span-2 lg:col-span-2' : ''
              }
            >
              <TiltCard
                as="article"
                className="glass-panel flex h-full flex-col justify-between rounded-[24px] p-6"
              >
                <div>
                  <h4 className="text-xl font-bold text-white">{item.title}</h4>
                  <p className="mt-3 text-[16px] leading-relaxed text-zinc-200">
                    <span className="font-semibold text-amber-300">
                      How it works:{' '}
                    </span>
                    {item.howItWorks}
                  </p>
                  <p className="mt-2.5 text-[16px] leading-relaxed text-zinc-200">
                    <span className="font-semibold text-emerald-300">
                      How to spot it:{' '}
                    </span>
                    {item.howToSpotIt}
                  </p>
                </div>

                {item.extraTip && (
                  <p className="mt-4 rounded-2xl border border-blue-400/30 bg-blue-950/25 px-4 py-3 text-[16px] font-medium leading-relaxed text-blue-100">
                    {item.extraTip}
                  </p>
                )}
              </TiltCard>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
