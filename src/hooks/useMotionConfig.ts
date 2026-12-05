import { useEffect, useState } from 'react';

export interface MotionConfig {
  reducedMotion: boolean;
  isTouchOrNarrow: boolean;
  parentMode: boolean;
  /** Desktop fine-pointer >= 768px, not reduced motion, not parent mode */
  allowSpatialMotion: boolean;
  /** Entrance 3D flips, sweeps, overshoot; disabled in reduced motion or parent mode */
  allowRichMotion: boolean;
  /** True when fade-in / count-up should run (reduced motion disables count-up, keeps simple fade) */
  allowCountUp: boolean;
}

export function useMotionConfig(): MotionConfig {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isTouchOrNarrow, setIsTouchOrNarrow] = useState(false);
  const [parentMode, setParentMode] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(pointer: fine)');

    const syncFlags = () => {
      setReducedMotion(motionQuery.matches);
      setIsTouchOrNarrow(!pointerQuery.matches || window.innerWidth < 768);
      setParentMode(document.documentElement.classList.contains('parent-mode'));
    };

    const syncVisibility = () => {
      document.documentElement.classList.toggle('motion-paused', document.hidden);
    };

    syncFlags();
    syncVisibility();

    motionQuery.addEventListener('change', syncFlags);
    pointerQuery.addEventListener('change', syncFlags);
    window.addEventListener('resize', syncFlags, { passive: true });
    document.addEventListener('visibilitychange', syncVisibility);

    // Observe parent-mode class changes on <html>
    const observer = new MutationObserver(syncFlags);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      motionQuery.removeEventListener('change', syncFlags);
      pointerQuery.removeEventListener('change', syncFlags);
      window.removeEventListener('resize', syncFlags);
      document.removeEventListener('visibilitychange', syncVisibility);
      observer.disconnect();
    };
  }, []);

  return {
    reducedMotion,
    isTouchOrNarrow,
    parentMode,
    allowSpatialMotion: !reducedMotion && !isTouchOrNarrow && !parentMode,
    allowRichMotion: !reducedMotion && !parentMode,
    allowCountUp: !reducedMotion && !parentMode,
  };
}
