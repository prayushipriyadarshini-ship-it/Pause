import React, { useEffect, useRef, useState } from 'react';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

export function ScrollReveal({
  children,
  delayMs = 0,
  className = '',
}: ScrollRevealProps) {
  const { allowRichMotion } = useMotionConfig();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const transformStyle = !allowRichMotion
    ? 'none'
    : visible
      ? 'perspective(1000px) translate3d(0, 0, 0) rotateX(0deg)'
      : 'perspective(1000px) translate3d(0, 22px, 0) rotateX(6deg)';

  return (
    <div
      ref={ref}
      style={{
        opacity: visible ? 1 : 0,
        transform: transformStyle,
        transition: allowRichMotion
          ? `opacity 540ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, transform 580ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`
          : `opacity 320ms ease ${delayMs}ms`,
        willChange: visible ? 'auto' : 'transform, opacity',
      }}
      className={className}
    >
      {children}
    </div>
  );
}
