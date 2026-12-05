import { useEffect, useRef, useState } from 'react';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';
import type { HeroMood } from './IridescentShaderHero.tsx';

interface DeepNavyBackgroundProps {
  mood: HeroMood;
}

export function DeepNavyBackground({ mood }: DeepNavyBackgroundProps) {
  const [isPaused, setIsPaused] = useState(false);
  const { allowSpatialMotion } = useMotionConfig();

  const orb1WrapRef = useRef<HTMLDivElement>(null);
  const orb2WrapRef = useRef<HTMLDivElement>(null);
  const orb3WrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPaused(document.hidden);
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!allowSpatialMotion) {
      if (orb1WrapRef.current) orb1WrapRef.current.style.transform = '';
      if (orb2WrapRef.current) orb2WrapRef.current.style.transform = '';
      if (orb3WrapRef.current) orb3WrapRef.current.style.transform = '';
      return;
    }

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;
    let latestScroll = Math.min(1400, window.scrollY || 0);
    let hasPendingFrame = false;

    const applyParallax = () => {
      hasPendingFrame = false;
      const scrollShift1 = latestScroll * -0.05;
      const scrollShift2 = latestScroll * -0.11;
      const scrollShift3 = latestScroll * -0.17;

      if (orb1WrapRef.current) {
        orb1WrapRef.current.style.transform = `translate3d(${(latestX * -14).toFixed(1)}px, ${(latestY * -12 + scrollShift1).toFixed(1)}px, 0)`;
      }
      if (orb2WrapRef.current) {
        orb2WrapRef.current.style.transform = `translate3d(${(latestX * 18).toFixed(1)}px, ${(latestY * 14 + scrollShift2).toFixed(1)}px, 0)`;
      }
      if (orb3WrapRef.current) {
        orb3WrapRef.current.style.transform = `translate3d(${(latestX * -10).toFixed(1)}px, ${(latestY * 16 + scrollShift3).toFixed(1)}px, 0)`;
      }
    };

    const scheduleFrame = () => {
      if (!hasPendingFrame && !document.hidden) {
        hasPendingFrame = true;
        rafId = requestAnimationFrame(applyParallax);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      latestX = (e.clientX / w - 0.5) * 2;
      latestY = (e.clientY / h - 0.5) * 2;
      scheduleFrame();
    };

    const handleScroll = () => {
      latestScroll = Math.min(1400, window.scrollY || 0);
      scheduleFrame();
    };

    scheduleFrame();
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [allowSpatialMotion]);

  return (
    <div
      aria-hidden="true"
      className={`navy-bg-base pointer-events-none fixed inset-0 -z-10 overflow-hidden ${
        isPaused ? 'navy-bg-paused' : ''
      }`}
    >
      {/* 1. Soft radial glow behind the hero + smooth 1.5s verdict tints */}
      <div
        className={`absolute -top-[18vh] left-[8vw] h-[75vh] w-[84vw] rounded-full blur-[110px] transition-opacity duration-[1500ms] ease-out motion-reduce:transition-none ${
          mood === 'default' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(22, 80, 255, 0.25) 0%, rgba(22, 80, 255, 0.08) 45%, transparent 72%)',
        }}
      />
      <div
        className={`absolute -top-[18vh] left-[8vw] h-[75vh] w-[84vw] rounded-full blur-[110px] transition-opacity duration-[1500ms] ease-out motion-reduce:transition-none ${
          mood === 'likely_safe' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(14, 165, 233, 0.26) 0%, rgba(22, 80, 255, 0.14) 45%, transparent 72%)',
        }}
      />
      <div
        className={`absolute -top-[18vh] left-[8vw] h-[75vh] w-[84vw] rounded-full blur-[110px] transition-opacity duration-[1500ms] ease-out motion-reduce:transition-none ${
          mood === 'be_careful' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(245, 158, 11, 0.22) 0%, rgba(22, 80, 255, 0.10) 48%, transparent 72%)',
        }}
      />
      <div
        className={`absolute -top-[18vh] left-[8vw] h-[75vh] w-[84vw] rounded-full blur-[110px] transition-opacity duration-[1500ms] ease-out motion-reduce:transition-none ${
          mood === 'likely_scam' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(225, 29, 72, 0.24) 0%, rgba(249, 115, 22, 0.10) 46%, transparent 72%)',
        }}
      />

      {/* 2. Large slowly drifting blurred orbs (1 orb on <768px, 3 orbs on >=768px) */}
      <div
        ref={orb1WrapRef}
        className="absolute -top-[12%] -right-[8%] h-[58vw] max-h-[680px] w-[58vw] max-w-[680px] min-h-[300px] min-w-[300px]"
        style={{ willChange: 'transform' }}
      >
        <div
          className="navy-orb-drift-1 h-full w-full rounded-full blur-[95px]"
          style={{
            background:
              'radial-gradient(circle, rgba(37, 99, 235, 0.23) 0%, rgba(22, 80, 255, 0.08) 55%, transparent 75%)',
          }}
        />
      </div>

      <div
        ref={orb2WrapRef}
        className="hidden md:block absolute top-[32%] -left-[12%] h-[48vw] max-h-[600px] w-[48vw] max-w-[600px]"
        style={{ willChange: 'transform' }}
      >
        <div
          className="navy-orb-drift-2 h-full w-full rounded-full blur-[105px]"
          style={{
            background:
              'radial-gradient(circle, rgba(79, 70, 229, 0.20) 0%, rgba(55, 48, 163, 0.08) 55%, transparent 75%)',
          }}
        />
      </div>

      <div
        ref={orb3WrapRef}
        className="hidden md:block absolute -bottom-[14%] right-[16%] h-[42vw] max-h-[520px] w-[42vw] max-w-[520px]"
        style={{ willChange: 'transform' }}
      >
        <div
          className="navy-orb-drift-3 h-full w-full rounded-full blur-[95px]"
          style={{
            background:
              'radial-gradient(circle, rgba(6, 182, 212, 0.17) 0%, rgba(37, 99, 235, 0.07) 55%, transparent 75%)',
          }}
        />
      </div>

      {/* 3. Subtle perspective grid floor at the bottom (hidden on <768px) */}
      <div className="navy-perspective-grid hidden md:block absolute -bottom-[12%] -left-[18%] -right-[18%] h-[52vh]" />

      {/* 4. Faint film-grain noise overlay (~4% opacity) to avoid gradient banding */}
      <svg
        className="fixed inset-0 h-full w-full opacity-[0.04]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="navy-film-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.75"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#navy-film-grain)" />
      </svg>
    </div>
  );
}
