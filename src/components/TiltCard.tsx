import React, { useEffect, useRef } from 'react';
import { useMotionConfig } from '../hooks/useMotionConfig.ts';

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'article';
  maxTilt?: number;
}

export function TiltCard({
  children,
  className = '',
  as = 'div',
  maxTilt = 8,
  onPointerMove,
  onPointerLeave,
  ...props
}: TiltCardProps) {
  const { allowSpatialMotion, allowRichMotion, isTouchOrNarrow } =
    useMotionConfig();
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);
  const shadowRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number>(0);
  const targetRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  useEffect(() => {
    const el = cardRef.current;
    if (!allowSpatialMotion && el) {
      el.style.transform = '';
      if (glowRef.current) glowRef.current.style.opacity = '0';
      if (shadowRef.current) shadowRef.current.style.opacity = '0';
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [allowSpatialMotion]);

  const scheduleUpdate = () => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = cardRef.current;
      if (!el) return;
      const { rx, ry, gx, gy, active } = targetRef.current;

      if (!active) {
        el.style.transform =
          'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
        if (glowRef.current) glowRef.current.style.opacity = '0';
        if (shadowRef.current) shadowRef.current.style.opacity = '0';
        return;
      }

      el.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -3px, 6px)`;
      if (glowRef.current) {
        glowRef.current.style.opacity = '1';
        glowRef.current.style.background = `radial-gradient(280px circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255, 255, 255, 0.14), rgba(147, 197, 253, 0.05) 45%, transparent 72%)`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.opacity = '1';
      }
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(e);
    if (!allowSpatialMotion || e.pointerType === 'touch') return;

    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    // Tilt toward the pointer up to maxTilt deg
    const ry = (px - 0.5) * 2 * maxTilt;
    const rx = (0.5 - py) * 2 * maxTilt;

    targetRef.current = {
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    };
    scheduleUpdate();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(e);
    if (!allowSpatialMotion) return;
    targetRef.current = {
      ...targetRef.current,
      rx: 0,
      ry: 0,
      active: false,
    };
    scheduleUpdate();
  };

  const Component = as;
  const touchPressClass =
    isTouchOrNarrow && allowRichMotion
      ? 'active:scale-[0.985] transition-transform duration-150 ease-out'
      : '';

  return (
    <Component
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transition: allowSpatialMotion
          ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
          : undefined,
        willChange: allowSpatialMotion ? 'transform' : undefined,
      }}
      className={`relative ${touchPressClass} ${className}`}
      {...props}
    >
      {/* Lifted shadow opacity layer (GPU composited, pointer-events: none) */}
      <span
        ref={shadowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px -z-10 rounded-[inherit] opacity-0 transition-opacity duration-200 shadow-[0_24px_56px_rgba(2,6,23,0.72),0_0_32px_rgba(59,130,246,0.16)]"
      />

      {/* Moving radial specular highlight */}
      <span
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-0 transition-opacity duration-200"
      />

      {children}
    </Component>
  );
}
